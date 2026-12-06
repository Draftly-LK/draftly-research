// `dataset import` and `dataset verify` (DATABASE_DESIGN.md section 6 step 4; FR-044, FR-045).
// Admin SDK: bypasses Security Rules, so emulator only (assertEmulatorTarget) until Phase 10.
//
// Import protocol:
//   1. Verify the whole artifact (readArtifact): hashes, schemas, references, version support.
//   2. Create `datasets/{v}` as `staged` with the artifact's content hash.
//      An `active` dataset is never written again; a different content hash is refused.
//   3. Write documents in batches. A rerun of a staged import reads what is there and writes
//      only missing or different documents (resumable, idempotent).
//   4. Read every document back and compare hashes; refuse extra documents.
//   5. Activate in a transaction (one way) together with an audit event.
import { FieldValue, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { datasetPaths } from "@draftly-portal/contract";
import { adminDb } from "../lib/firestore.ts";
import { assertEmulatorTarget, OperatorError } from "../lib/guard.ts";
import { documentHash, readArtifact, type Artifact } from "./artifact.ts";

export interface ImportOptions {
  projectId: string;
  inDir: string;
  /** Documents per batch (Firestore allows 500 writes per batch). */
  batchSize?: number;
  /** Test hook: stop with INTERRUPTED after this many committed batches. */
  stopAfterBatches?: number;
}

export interface ImportReport {
  datasetVersion: string;
  outcome: "imported" | "resumed" | "already-active";
  documents: number;
  /** Document writes made by this run, including the dataset document and audit event. */
  writes: number;
  /** Document reads made by this run (resume check and read-back verification). */
  reads: number;
  contentHash: string;
}

export interface VerifyReport {
  datasetVersion: string;
  state: string | null;
  documents: number;
  mismatched: string[];
  missing: string[];
  extra: string[];
  reads: number;
  ok: boolean;
}

const READ_CHUNK = 300;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function readHashes(db: Firestore, paths: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const part of chunks(paths, READ_CHUNK)) {
    const snaps = await db.getAll(...part.map((p) => db.doc(p)));
    for (const s of snaps) if (s.exists) out.set(s.ref.path, documentHash(s.ref.path, s.data()));
  }
  return out;
}

/** Every document stored under `datasets/{v}` (questions, agent notes, instruments, sections). */
async function listStored(db: Firestore, v: string): Promise<{ paths: string[]; reads: number }> {
  const paths: string[] = [];
  let reads = 0;
  const base = db.doc(datasetPaths.dataset(v));
  for (const col of await base.listCollections()) {
    const refs: DocumentReference[] = await col.listDocuments();
    reads += refs.length;
    for (const ref of refs) {
      paths.push(ref.path);
      for (const sub of await ref.listCollections()) {
        const subRefs = await sub.listDocuments();
        reads += subRefs.length;
        paths.push(...subRefs.map((r) => r.path));
      }
    }
  }
  return { paths, reads };
}

async function compare(db: Firestore, art: Artifact): Promise<Omit<VerifyReport, "state" | "ok">> {
  const expected = new Map(art.documents.map((d) => [d.path, d.hash]));
  const stored = await readHashes(db, [...expected.keys()]);
  const listed = await listStored(db, art.manifest.datasetVersion);
  const mismatched: string[] = [];
  const missing: string[] = [];
  for (const [path, hash] of expected) {
    const got = stored.get(path);
    if (got === undefined) missing.push(path);
    else if (got !== hash) mismatched.push(path);
  }
  // listDocuments also returns empty parents of subcollections; only real documents count as extra.
  const extraCandidates = listed.paths.filter((p) => !expected.has(p));
  const extraHashes = await readHashes(db, extraCandidates);
  const extra = extraCandidates.filter((p) => extraHashes.has(p));
  return {
    datasetVersion: art.manifest.datasetVersion,
    documents: expected.size,
    mismatched,
    missing,
    extra,
    reads: expected.size + listed.reads + extraCandidates.length,
  };
}

function datasetFields(art: Artifact) {
  const m = art.manifest;
  return {
    format: m.format,
    formatVersion: m.formatVersion,
    status: m.status,
    datasetVersion: m.datasetVersion,
    corpusFingerprint: m.corpusFingerprint,
    draftVersion: m.draftVersion,
    guidelineVersion: m.guidelineVersion,
    sourceCommit: m.sourceCommit,
    counts: m.counts,
    documentCount: m.documentCount,
    contentHash: m.contentHash,
    corpusSource: "firestore",
  };
}

export async function importDataset(o: ImportOptions): Promise<ImportReport> {
  assertEmulatorTarget(o.projectId);
  const art = readArtifact(o.inDir);
  const db = adminDb(o.projectId);
  const v = art.manifest.datasetVersion;
  const dsRef = db.doc(datasetPaths.dataset(v));
  let reads = 1;
  let writes = 0;
  const snap = await dsRef.get();
  let outcome: ImportReport["outcome"] = "imported";
  let pending = art.documents;

  if (snap.exists) {
    const state = snap.get("state") as string;
    if (snap.get("contentHash") !== art.manifest.contentHash) {
      throw new OperatorError(
        state === "active"
          ? `Dataset ${v} is already active with different content. Imported versions are immutable; prepare a new version instead.`
          : `Dataset ${v} has a ${state} import with different content. Refusing to mix two artifacts.`,
        "VERSION_CONFLICT",
      );
    }
    if (state === "active") {
      const check = await compare(db, art);
      reads += check.reads;
      if (check.mismatched.length || check.missing.length || check.extra.length) {
        throw new OperatorError(`Dataset ${v} is active but differs from the artifact; run "dataset verify" for details.`, "ACTIVE_DRIFT");
      }
      return { datasetVersion: v, outcome: "already-active", documents: art.documents.length, writes, reads, contentHash: art.manifest.contentHash };
    }
    if (state !== "staged") throw new OperatorError(`Dataset ${v} is ${state}; it cannot be imported again.`, "VERSION_RETIRED");
    outcome = "resumed";
    const existing = await readHashes(db, art.documents.map((d) => d.path));
    reads += art.documents.length;
    pending = art.documents.filter((d) => existing.get(d.path) !== d.hash);
  } else {
    // create() fails if another import created the document first.
    await dsRef.create({ ...datasetFields(art), state: "staged", stagedAt: FieldValue.serverTimestamp() });
    writes++;
  }

  let batches = 0;
  for (const part of chunks(pending, o.batchSize ?? 400)) {
    const batch = db.batch();
    for (const d of part) batch.set(db.doc(d.path), d.data);
    await batch.commit();
    writes += part.length;
    batches++;
    if (o.stopAfterBatches !== undefined && batches >= o.stopAfterBatches) {
      throw new OperatorError(`Import stopped after ${batches} batch(es) (test interruption).`, "INTERRUPTED");
    }
  }

  const check = await compare(db, art);
  reads += check.reads;
  if (check.mismatched.length || check.missing.length || check.extra.length) {
    throw new OperatorError(
      `Read-back verification failed (mismatched ${check.mismatched.length}, missing ${check.missing.length}, extra ${check.extra.length}); the dataset stays staged.`,
      "VERIFY_FAILED",
    );
  }

  await db.runTransaction(async (tx) => {
    const s = await tx.get(dsRef);
    if (s.get("state") !== "staged" || s.get("contentHash") !== art.manifest.contentHash) {
      throw new OperatorError(`Dataset ${v} changed during the import; not activated.`, "VERSION_CONFLICT");
    }
    tx.update(dsRef, { state: "active", activatedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc(`audit/dataset-activate__${v}`), {
      actor: "operator",
      action: "dataset-activate",
      target: v,
      at: FieldValue.serverTimestamp(),
    });
  });
  reads += 1;
  writes += 2;
  return { datasetVersion: v, outcome, documents: art.documents.length, writes, reads, contentHash: art.manifest.contentHash };
}

/** Read-only comparison of an imported dataset with its artifact. */
export async function verifyDataset(o: { projectId: string; inDir: string }): Promise<VerifyReport> {
  assertEmulatorTarget(o.projectId);
  const art = readArtifact(o.inDir);
  const db = adminDb(o.projectId);
  const snap = await db.doc(datasetPaths.dataset(art.manifest.datasetVersion)).get();
  const check = await compare(db, art);
  const state = snap.exists ? (snap.get("state") as string) : null;
  const hashOk = snap.exists && snap.get("contentHash") === art.manifest.contentHash;
  const ok = hashOk && !check.mismatched.length && !check.missing.length && !check.extra.length;
  return { ...check, state, reads: check.reads + 1, ok };
}
