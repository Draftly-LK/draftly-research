// T17 research dataset preparation and import (FR-044, FR-045, FR-025, NFR-04, NFR-14).
// Uses the real frozen dataset (qa/data) through the unchanged legacy build, and the Firestore
// and Auth emulators. Artifacts are written to the OS temporary directory, never into Git.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  memoryLocalCache,
  query,
  setLogLevel,
  where,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assignmentId,
  datasetPaths,
  datasetVersionId,
  legacyActFrom,
  mergeToLegacyQuestion,
  type PreparedDataset,
} from "@draftly-portal/contract";
import { DEMO_ACCOUNTS, seedDemo } from "../src/accounts.ts";
import { ARTIFACT_FILES, readArtifact, writeArtifact, type Artifact } from "../src/dataset/artifact.ts";
import { importDataset, verifyDataset } from "../src/dataset/import.ts";
import { prepareDataset, runLegacyBuild, type LegacyBuild } from "../src/dataset/prepare.ts";
import { DEMO_PLAN, seedDemoData } from "../src/demo.ts";
import { adminDb } from "../src/lib/firestore.ts";

setLogLevel("silent");
const PROJECT = "demo-draftly-portal";
const V = "sqa1-46b358e129bd-f119236b806f-g1";
const work = mkdtempSync(join(tmpdir(), "draftly-t17-"));
const dir = (name: string) => join(work, name);
let art: Artifact;
let legacy: LegacyBuild;
let n = 0;

async function clearFirestore(): Promise<void> {
  const res = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  if (!res.ok) throw new Error(`could not clear the emulator: ${res.status}`);
}

/** Copy an artifact with a changed dataset, rehashed so only the intended defect remains. */
function rewritten(name: string, mutate: (d: PreparedDataset) => void): string {
  const d = structuredClone(art.dataset);
  mutate(d);
  writeArtifact(dir(name), d, { sourceCommit: art.manifest.sourceCommit, inputs: art.manifest.inputs });
  return dir(name);
}

function copyArtifact(name: string): string {
  cpSync(dir("a"), dir(name), { recursive: true });
  return dir(name);
}

beforeAll(async () => {
  prepareDataset({ outDir: dir("a") });
  art = readArtifact(dir("a"));
  legacy = runLegacyBuild(process.env.DRAFTLY_PYTHON ?? "python3", dir("legacy"));
  await clearFirestore();
}, 120_000);

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("[T17] dataset preparation from the legacy build", () => {
  it("[FR-044][NFR-14] preparation is deterministic: two runs are byte-identical", () => {
    prepareDataset({ outDir: dir("b") });
    for (const f of ["manifest.json", ...Object.values(ARTIFACT_FILES)]) {
      expect(readFileSync(join(dir("b"), f)).equals(readFileSync(join(dir("a"), f))), f).toBe(true);
    }
  });

  it("[FR-044] keeps the identifiers, versions and counts of the frozen dataset", () => {
    const m = art.manifest;
    expect(m.datasetVersion).toBe(V);
    expect(m.datasetVersion).toBe(datasetVersionId(m.draftVersion, m.corpusFingerprint, m.guidelineVersion));
    expect(m.corpusFingerprint).toBe(legacy.bundle.fingerprint);
    expect(m.draftVersion).toBe(legacy.bundle.draftVersion);
    expect(m.guidelineVersion).toBe("1");
    expect(m.status).toBe("unverified");
    expect(m.counts).toEqual({
      questions: 144, matters: 92, instruments: 112, sections: 4557, citations: 1587,
      distinctCitationIds: 1328, claims: 1734, facts: 314, questionsWithBlocker: 95,
    });
    expect(Object.keys(m.inputs)).toContain("qa/data/qa/proposed-gold.jsonl");
    expect(Object.keys(m.inputs)).toContain("qa/application/build.py");
  });

  it("[FR-012][FR-013][FR-020][FR-044] all 144 questions rebuild the legacy records byte for byte", () => {
    const notes = new Map(art.dataset.agentNotes.map((x) => [x.questionId, x]));
    expect(art.dataset.questions).toHaveLength(144);
    art.dataset.questions.forEach((q, i) => {
      const original = legacy.bundle.questions[i];
      expect(q.order).toBe(i);
      expect(JSON.stringify(mergeToLegacyQuestion(q, notes.get(q.id)!)), q.id).toBe(JSON.stringify(original));
    });
  });

  it("[FR-021][FR-023] all 112 instruments and 4,557 sections rebuild the legacy act files", () => {
    const sections = new Map(art.dataset.sections.map((s) => [s.id, s]));
    const legacyActs = new Map(legacy.acts.map((a) => [a.id, a]));
    expect(art.dataset.instruments).toHaveLength(112);
    for (const i of art.dataset.instruments) {
      expect(JSON.stringify(legacyActFrom(i, sections)), i.id).toBe(JSON.stringify(legacyActs.get(i.id)));
    }
  });

  it("[FR-020] every citation, claim link, amendment target and linked section resolves", () => {
    const sections = new Set(art.dataset.sections.map((s) => s.id));
    for (const q of art.dataset.questions) {
      for (const c of q.citations) expect(sections.has(c.sectionId), `${q.id} ${c.id}`).toBe(true);
      for (const claim of q.claims) for (const c of claim.citations) expect(q.citationIds).toContain(c);
    }
    for (const s of art.dataset.sections) {
      for (const e of s.events) if (e.target) expect(sections.has(e.target)).toBe(true);
      for (const l of s.linked) expect(sections.has(l)).toBe(true);
    }
  });

  it("[FR-025] restricted agent assessments are only in agent notes, never in reviewer documents", () => {
    const visible = readFileSync(join(dir("a"), ARTIFACT_FILES.questions), "utf8");
    for (const key of ["agentBlocker", "agentLabel", '"reason"', '"verifier"', "researchStatus", "verifiedPass", "research_status", "block_reason"]) {
      expect(visible.includes(key), key).toBe(false);
    }
    // No blocker or verifier note text appears anywhere in reviewer-visible documents.
    const restricted = art.dataset.agentNotes.flatMap((x) => [x.blocker, ...Object.values(x.citations).map((c) => c.verifier)]);
    const texts = restricted.filter((t): t is string => typeof t === "string" && t.length > 40);
    expect(texts.length).toBeGreaterThan(400);
    for (const t of texts) expect(visible.includes(JSON.stringify(t).slice(1, -1))).toBe(false);
    expect(art.dataset.agentNotes.filter((x) => x.blocker !== null)).toHaveLength(95);
  });
});

describe("[T17] artifact rejection", () => {
  const rejects = (path: string, message: RegExp) => expect(() => readArtifact(path)).toThrow(message);

  it("[FR-044] a corrupted or edited file is rejected", () => {
    const d = copyArtifact("corrupt");
    const file = join(d, ARTIFACT_FILES.questions);
    writeFileSync(file, readFileSync(file, "utf8").replace("Homagama", "Homagamа"));
    rejects(d, /does not match its manifest hash/);
  });

  it("[FR-044] duplicate identifiers are rejected", () => {
    rejects(rewritten("dup", (d) => { d.questions[1] = { ...d.questions[1]!, id: d.questions[0]!.id }; }), /duplicate question ID M001-Q01/);
    rejects(rewritten("dup-cite", (d) => {
      const q = d.questions[0]!;
      q.citations.push(q.citations[0]!);
      q.citationIds.push(q.citationIds[0]!);
    }), /duplicate M001-Q01 citation ID/);
  });

  it("[FR-044] unresolved references are rejected", () => {
    rejects(rewritten("claim", (d) => { d.questions[0]!.claims[0]!.citations.push("PROV-M001-999"); }), /unresolved citation PROV-M001-999/);
    rejects(rewritten("fact", (d) => { d.questions[0]!.claims[0]!.facts.push("FACT-M001-Q01-99"); }), /unresolved fact FACT-M001-Q01-99/);
    rejects(rewritten("section", (d) => { d.questions[0]!.citations[0]!.sectionId = "1-1844/s999"; }), /unresolved section 1-1844\/s999/);
    rejects(rewritten("orphan", (d) => { d.sections.pop(); }), /contents lists unknown section/);
    rejects(rewritten("notes", (d) => { d.agentNotes.pop(); }), /no agent notes/);
  });

  it("[FR-045] incompatible versions are rejected", () => {
    const d = copyArtifact("format");
    const m = JSON.parse(readFileSync(join(d, "manifest.json"), "utf8"));
    writeFileSync(join(d, "manifest.json"), JSON.stringify({ ...m, formatVersion: 2 }));
    rejects(d, /format version 2 is not supported/);
    rejects(rewritten("guide", (x) => { x.guidelineVersion = "2"; x.datasetVersion = datasetVersionId(x.draftVersion, x.corpusFingerprint, "2"); }), /guideline version 2 is not supported/);
    rejects(rewritten("version", (x) => { x.datasetVersion = "sqa1-forged"; }), /does not match its draft, fingerprint and guideline versions/);
  });

  it("[NFR-02][NFR-03] artifacts are never written inside a Git work tree; imports refuse live targets", async () => {
    expect(() => prepareDataset({ outDir: join(process.cwd(), "tmp-dataset") })).toThrow(expect.objectContaining({ code: "INSIDE_GIT" }));
    await expect(importDataset({ projectId: "draftly-production", inDir: dir("a") })).rejects.toMatchObject({ code: "NOT_DEMO_PROJECT" });
    const saved = process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    try {
      await expect(importDataset({ projectId: PROJECT, inDir: dir("a") })).rejects.toMatchObject({ code: "NOT_EMULATOR" });
    } finally {
      process.env.FIRESTORE_EMULATOR_HOST = saved;
    }
  });
});

describe("[T17] import into the emulator", () => {
  it("[FR-044][NFR-04] an interrupted import stays staged, then resumes writing only what is missing", async () => {
    await clearFirestore();
    await expect(importDataset({ projectId: PROJECT, inDir: dir("a"), stopAfterBatches: 3, batchSize: 400 })).rejects.toMatchObject({ code: "INTERRUPTED" });
    const db = adminDb(PROJECT);
    expect((await db.doc(datasetPaths.dataset(V)).get()).get("state")).toBe("staged");
    // A staged document that was damaged meanwhile is rewritten on resume.
    await db.doc(datasetPaths.question(V, "M001-Q01")).update({ question: "tampered" });
    const report = await importDataset({ projectId: PROJECT, inDir: dir("a") });
    expect(report.outcome).toBe("resumed");
    expect(report.writes).toBe(4957 - 3 * 400 + 1 + 2);
    expect((await db.doc(datasetPaths.dataset(V)).get()).get("state")).toBe("active");
    expect((await verifyDataset({ projectId: PROJECT, inDir: dir("a") })).ok).toBe(true);
  });

  it("[FR-044] a repeated import writes nothing and changes nothing", async () => {
    const before = (await adminDb(PROJECT).doc(datasetPaths.dataset(V)).get()).updateTime;
    const report = await importDataset({ projectId: PROJECT, inDir: dir("a") });
    expect(report).toMatchObject({ outcome: "already-active", writes: 0, documents: 4957 });
    expect((await adminDb(PROJECT).doc(datasetPaths.dataset(V)).get()).updateTime?.isEqual(before!)).toBe(true);
  });

  it("[FR-045] an imported version is immutable: different content under the same version is refused", async () => {
    const changed = rewritten("same-version", (d) => { d.questions[0]!.answer.issue += " (edited)"; });
    await expect(importDataset({ projectId: PROJECT, inDir: changed })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await verifyDataset({ projectId: PROJECT, inDir: dir("a") })).ok).toBe(true);
  });

  it("[FR-045] importing version B leaves version A intact", async () => {
    const b = rewritten("version-b", (d) => {
      d.draftVersion = "b".repeat(64);
      d.datasetVersion = datasetVersionId(d.draftVersion, d.corpusFingerprint, d.guidelineVersion);
      d.questions[0]!.answer.issue += " (version B)";
    });
    const report = await importDataset({ projectId: PROJECT, inDir: b });
    expect(report.datasetVersion).not.toBe(V);
    expect(report.outcome).toBe("imported");
    expect((await verifyDataset({ projectId: PROJECT, inDir: dir("a") })).ok).toBe(true);
    expect((await verifyDataset({ projectId: PROJECT, inDir: b })).ok).toBe(true);
  });

  it("[FR-044][FR-046] verify detects drift in an active dataset (operator tampering)", async () => {
    const db = adminDb(PROJECT);
    const path = datasetPaths.section(V, "1-1844/s1");
    const original = (await db.doc(path).get()).data()!;
    await db.doc(path).update({ body: "tampered" });
    await db.doc(`${datasetPaths.dataset(V)}/questions/X-EXTRA`).set({ id: "X-EXTRA" });
    const report = await verifyDataset({ projectId: PROJECT, inDir: dir("a") });
    expect(report).toMatchObject({ ok: false, mismatched: [path], extra: [`${datasetPaths.dataset(V)}/questions/X-EXTRA`] });
    await expect(importDataset({ projectId: PROJECT, inDir: dir("a") })).rejects.toMatchObject({ code: "ACTIVE_DRIFT" });
    await db.doc(path).set(original);
    await db.doc(`${datasetPaths.dataset(V)}/questions/X-EXTRA`).delete();
    expect((await verifyDataset({ projectId: PROJECT, inDir: dir("a") })).ok).toBe(true);
  });
});

describe("[T17] reviewer access to the imported dataset (client SDK, rules enforced)", () => {
  const reviewer1 = DEMO_ACCOUNTS[0];
  const reviewer2 = DEMO_ACCOUNTS[1];
  const admin = DEMO_ACCOUNTS[4];
  const q = (pos: number) => art.dataset.questions[pos]!.id;

  async function signedIn(account: (typeof DEMO_ACCOUNTS)[number]): Promise<Firestore> {
    const app = initializeApp({ projectId: PROJECT, apiKey: "demo-api-key" }, `t17-${n++}`);
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
    await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${account.uid}`, email: account.email, email_verified: true })));
    const db = initializeFirestore(app, { localCache: memoryLocalCache() });
    const [host, port] = String(process.env.FIRESTORE_EMULATOR_HOST).split(":");
    connectFirestoreEmulator(db, host!, Number(port));
    return db;
  }

  beforeAll(async () => {
    await seedDemo(PROJECT);
    await seedDemoData(PROJECT, art);
  });

  it("[FR-010][FR-011] a reviewer sees exactly their own assignments and reviews", async () => {
    const db = await signedIn(reviewer1);
    const mine = await getDocs(query(collection(db, "assignments"), where("uid", "==", reviewer1.uid)));
    const plan = DEMO_PLAN["demo-reviewer-1"];
    expect(mine.size).toBe(plan.active.length + plan.revoked.length);
    expect(mine.docs.filter((d) => d.get("active") === true)).toHaveLength(plan.active.length);
    const reviews = await getDocs(query(collection(db, "reviews"), where("uid", "==", reviewer1.uid)));
    expect(reviews.size).toBe(plan.submitted.length + plan.drafts.length);
    await expect(getDocs(query(collection(db, "assignments"), where("uid", "==", reviewer2.uid)))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDocs(collection(db, "reviews"))).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("[FR-010][FR-012] a reviewer reads assigned questions only; revoked and other reviewers' questions are denied", async () => {
    const db = await signedIn(reviewer1);
    const assigned = await getDoc(doc(db, datasetPaths.question(V, q(0))));
    expect(assigned.data()).toEqual(art.dataset.questions[0]);
    await expect(getDoc(doc(db, datasetPaths.question(V, q(101))))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(db, datasetPaths.question(V, q(130))))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDocs(collection(db, `datasets/${V}/questions`))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(db, `reviews/${assignmentId(V, q(5), reviewer2.uid)}`))).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("[FR-025] nobody, including an admin, can read restricted agent notes of the real dataset", async () => {
    for (const account of [reviewer1, admin]) {
      const db = await signedIn(account);
      await expect(getDoc(doc(db, datasetPaths.agentNotes(V, q(0))))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(getDocs(collection(db, `datasets/${V}/agentNotes`))).rejects.toMatchObject({ code: "permission-denied" });
    }
  });

  it("[FR-021][FR-023] an active reviewer can open any statute section; suspended accounts cannot", async () => {
    const db = await signedIn(reviewer1);
    const section = await getDoc(doc(db, datasetPaths.section(V, "1-1844/s1")));
    expect(section.data()).toEqual(art.dataset.sections.find((s) => s.id === "1-1844/s1"));
    expect((await getDoc(doc(db, datasetPaths.instrument(V, "1-1844")))).get("contents")).toHaveLength(
      art.dataset.instruments.find((i) => i.id === "1-1844")!.contents.length,
    );
    const suspended = await signedIn(DEMO_ACCOUNTS[3]);
    await expect(getDoc(doc(suspended, datasetPaths.section(V, "1-1844/s1")))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(suspended, datasetPaths.question(V, q(2))))).rejects.toMatchObject({ code: "permission-denied" });
  });
});
