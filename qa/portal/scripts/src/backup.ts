// Encrypted, verifiable backup and restore without paid Firebase services
// (managed export, scheduled backups and PITR all need billing). NFR-10.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { loadKey, open, seal } from './lib/crypto.ts';
import type { Timestamp } from 'firebase-admin/firestore';
import { adminDb, backupReadTime, listAllDocuments } from './lib/firestore.ts';
import { assertOutsideGit, OperatorError } from './lib/guard.ts';
import { relationshipProblems } from './lib/relationships.ts';
import { canonicalJson, collectionGroupOf, decode, docHash, encode, sha256, type DocEntry, type Encoded } from './lib/serialize.ts';

export const FORMAT = 'draftly-portal-backup';
export const FORMAT_VERSION = 1;
/** Version of the portal data model (DATABASE_DESIGN.md). Bump on schema changes. */
export const DATA_MODEL = 'portal-data-1';

export interface BackupManifest {
  format: string;
  formatVersion: number;
  dataModel: string;
  backupId: string;
  projectId: string;
  createdAt: string;
  /** The single point in time every document was read at (ISO), when the backup used one. */
  readTime?: string;
  counts: Record<string, number>;
  total: number;
  setSha256: string;
  relationshipProblems: string[];
}

export interface BackupPayload {
  manifest: BackupManifest;
  documents: DocEntry[];
}

export const setHash = (docs: readonly DocEntry[]): string =>
  sha256(docs.map((d) => `${d.path}\t${d.sha256}`).sort().join('\n'));

function countsOf(docs: readonly DocEntry[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const d of docs) {
    const g = collectionGroupOf(d.path);
    counts[g] = (counts[g] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export async function snapshotDocuments(db: Firestore, readTime?: Timestamp): Promise<DocEntry[]> {
  return (await listAllDocuments(db, { readTime: readTime ?? (await backupReadTime(db)) })).map(({ path, data }) => {
    const encoded = encode(data);
    return { path, data: encoded, sha256: docHash(path, encoded) };
  });
}

export function buildPayload(projectId: string, documents: DocEntry[], readTime?: string): BackupPayload {
  const docMap = new Map(documents.map((d) => [d.path, d.data]));
  return {
    manifest: {
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      dataModel: DATA_MODEL,
      backupId: randomUUID(),
      projectId,
      createdAt: new Date().toISOString(),
      ...(readTime ? { readTime } : {}),
      counts: countsOf(documents),
      total: documents.length,
      setSha256: setHash(documents),
      relationshipProblems: relationshipProblems(docMap),
    },
    documents,
  };
}

export interface BackupOptions {
  projectId: string;
  keyFile: string;
  outFile: string;
}

export async function createBackup(o: BackupOptions): Promise<BackupManifest> {
  assertOutsideGit(o.outFile, 'a backup file');
  if (existsSync(o.outFile)) throw new OperatorError(`Refusing to overwrite ${o.outFile}`, 'EXISTS');
  const key = loadKey(o.keyFile);
  const db = adminDb(o.projectId);
  const readTime = await backupReadTime(db);
  const payload = buildPayload(o.projectId, await snapshotDocuments(db, readTime), readTime.toDate().toISOString());
  writeFileSync(o.outFile, seal(canonicalJson(payload), key), { mode: 0o600, flag: 'wx' });
  return payload.manifest;
}

/** Decrypt and fully validate a backup before anything is written anywhere. */
export function readBackup(file: string, keyFile: string): BackupPayload {
  const key = loadKey(keyFile);
  const text = open(readFileSync(file), key);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(text) as BackupPayload;
  } catch {
    throw new OperatorError('Backup content is not valid JSON.', 'CORRUPTED');
  }
  validatePayload(payload);
  return payload;
}

export function validatePayload(p: BackupPayload): void {
  const m = p?.manifest;
  if (!m || m.format !== FORMAT) throw new OperatorError('Not a Draftly portal backup payload.', 'BAD_FORMAT');
  if (m.formatVersion !== FORMAT_VERSION) throw new OperatorError(`Unsupported backup format version ${m.formatVersion}.`, 'INCOMPATIBLE_VERSION');
  if (m.dataModel !== DATA_MODEL) throw new OperatorError(`Backup data model ${m.dataModel} is not compatible with ${DATA_MODEL}.`, 'INCOMPATIBLE_VERSION');
  if (!Array.isArray(p.documents)) throw new OperatorError('Backup has no document list.', 'CORRUPTED');
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const d of p.documents) {
    if (typeof d?.path !== 'string' || !/^[^/]+(\/[^/]+\/[^/]+)*\/[^/]+$/.test(d.path) || d.path.split('/').length % 2 !== 0) {
      throw new OperatorError(`Invalid document path ${String(d?.path)}.`, 'CORRUPTED');
    }
    if (seen.has(d.path)) dupes.add(d.path);
    seen.add(d.path);
    if (docHash(d.path, d.data) !== d.sha256) throw new OperatorError(`Document ${d.path} does not match its hash.`, 'INTEGRITY');
  }
  if (dupes.size) throw new OperatorError(`Duplicate documents in backup: ${[...dupes].join(', ')}`, 'DUPLICATE');
  if (p.documents.length !== m.total) throw new OperatorError(`Backup is incomplete: ${p.documents.length} documents, manifest says ${m.total}.`, 'INCOMPLETE');
  if (canonicalJson(countsOf(p.documents)) !== canonicalJson(m.counts)) throw new OperatorError('Backup is incomplete: per-collection counts differ from the manifest.', 'INCOMPLETE');
  if (setHash(p.documents) !== m.setSha256) throw new OperatorError('Backup content hash differs from the manifest.', 'INTEGRITY');
}

export interface RestoreOptions {
  projectId: string;
  keyFile: string;
  inFile: string;
  batchSize?: number;
  /** Accept a backup whose manifest lists relationship problems (explicit operator decision). */
  acceptRelationshipProblems?: boolean;
  /** Test hook: throw after this many committed batches to simulate an interruption. */
  failAfterBatches?: number;
}

export interface RestoreReport {
  backupId: string;
  documents: number;
  counts: Record<string, number>;
  resumed: boolean;
  verified: true;
}

export async function restoreBackup(o: RestoreOptions): Promise<RestoreReport> {
  const payload = readBackup(o.inFile, o.keyFile);
  const m = payload.manifest;
  if (m.projectId !== o.projectId) {
    throw new OperatorError(`Backup is from project ${m.projectId}; target is ${o.projectId}. Cross-project restore changes Auth UIDs and is not supported.`, 'PROJECT_MISMATCH');
  }
  const problems = relationshipProblems(new Map(payload.documents.map((d) => [d.path, d.data])));
  if (problems.length && !o.acceptRelationshipProblems) {
    throw new OperatorError(`Backup has ${problems.length} relationship problem(s), e.g. ${problems[0]}`, 'RELATIONSHIPS');
  }

  const db = adminDb(o.projectId);
  const marker = db.doc(`_restore/${m.backupId}`);
  const markerSnap = await marker.get();
  const inProgress = await db.collection('_restore').where('state', '==', 'in-progress').get();
  const other = inProgress.docs.find((d) => d.id !== m.backupId);
  if (other) throw new OperatorError(`Another restore (${other.id}) is still in progress on this database.`, 'RESTORE_IN_PROGRESS');
  const resumed = markerSnap.exists && markerSnap.get('state') === 'in-progress';
  if (!resumed) {
    const existing = await listAllDocuments(db);
    if (existing.length) {
      throw new OperatorError(`Refusing to restore into a database that already holds ${existing.length} document(s). Restore targets must be empty.`, 'TARGET_NOT_EMPTY');
    }
    await marker.set({ backupId: m.backupId, state: 'in-progress', total: m.total, startedAt: FieldValue.serverTimestamp() });
  }

  const size = o.batchSize ?? 400;
  let committed = 0;
  for (let i = 0; i < payload.documents.length; i += size) {
    const batch = db.batch();
    for (const d of payload.documents.slice(i, i + size)) batch.set(db.doc(d.path), decode(d.data, db) as Record<string, unknown>);
    await batch.commit();
    committed++;
    if (o.failAfterBatches !== undefined && committed >= o.failAfterBatches) {
      throw new OperatorError(`Simulated interruption after ${committed} batch(es).`, 'INTERRUPTED');
    }
  }

  // Verify by reading everything back: exact set of paths and per-document hashes.
  const restored = await snapshotDocuments(db);
  const expected = new Map(payload.documents.map((d) => [d.path, d.sha256]));
  const mismatched = restored.filter((d) => expected.get(d.path) !== d.sha256).map((d) => d.path);
  const present = new Set(restored.map((d) => d.path));
  const missing = [...expected.keys()].filter((p) => !present.has(p));
  if (mismatched.length || missing.length || restored.length !== payload.documents.length) {
    await marker.set({ state: 'failed-verification' }, { merge: true });
    throw new OperatorError(`Restore verification failed: ${mismatched.length} differing, ${missing.length} missing, ${restored.length} present.`, 'VERIFY_FAILED');
  }
  await marker.set({ state: 'complete', completedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { backupId: m.backupId, documents: restored.length, counts: m.counts, resumed, verified: true };
}

export type { Encoded };
