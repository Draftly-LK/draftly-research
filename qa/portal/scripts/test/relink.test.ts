// T20 operator `relink` (ARCHITECTURE.md §14.2, Phase 09): a reviewer continues under a new Google
// account with the same pseudonym. Auth and Firestore emulators; synthetic accounts and data.
import { FieldValue } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminAuth } from "../src/accounts.ts";
import { snapshotDocuments } from "../src/backup.ts";
import { adminDb, listAllDocuments } from "../src/lib/firestore.ts";
import { relationshipProblems } from "../src/lib/relationships.ts";
import { encode } from "../src/lib/serialize.ts";
import { relinkAuditId, relinkReviewer } from "../src/relink.ts";

const PROJECT = "demo-draftly-portal";
const V = "rl-ds-v1";
let n = 0;
const db = () => adminDb(PROJECT);

interface Case {
  old: string;
  fresh: string;
  rid: string;
  aid: (q: string, uid: string) => string;
}

/** One isolated reviewer: suspended old account with four assignments, a pending new account. */
async function setup(opts: { oldStatus?: string; newStatus?: string; registryUid?: "old" | "other" } = {}): Promise<Case> {
  const k = `${Date.now().toString(36)}${n++}`;
  const c: Case = {
    old: `rl-old-${k}`,
    fresh: `rl-new-${k}`,
    rid: `RL${k.toUpperCase()}`.slice(0, 16),
    aid: (q, uid) => `${V}__${q}__${uid}`,
  };
  const auth = adminAuth(PROJECT);
  await auth.createUser({ uid: c.old, email: `${c.old}@example.test` });
  await auth.createUser({ uid: c.fresh, email: `${c.fresh}@example.test` });
  const b = db().batch();
  const now = FieldValue.serverTimestamp();
  b.set(db().doc(`users/${c.old}`), { email: `${c.old}@example.test`, status: opts.oldStatus ?? "suspended", statusRevision: 2, reviewerId: c.rid, createdAt: now });
  b.set(db().doc(`users/${c.fresh}`), { email: `${c.fresh}@example.test`, status: opts.newStatus ?? "pending", statusRevision: 0, createdAt: now });
  b.set(db().doc(`reviewerIds/${c.rid}`), { uid: opts.registryUid === "other" ? "someone-else" : c.old });
  const assignment = (q: string, active: boolean) => ({
    uid: c.old, datasetVersion: V, questionId: q, guidelineVersion: "1", citationIds: ["A/s1"], active, assignedBy: "admin-x", assignedAt: now,
  });
  b.set(db().doc(`assignments/${c.aid("Q1", c.old)}`), assignment("Q1", true)); // no review yet
  b.set(db().doc(`assignments/${c.aid("Q2", c.old)}`), assignment("Q2", true)); // draft
  b.set(db().doc(`assignments/${c.aid("Q3", c.old)}`), assignment("Q3", true)); // submitted
  b.set(db().doc(`assignments/${c.aid("Q4", c.old)}`), assignment("Q4", false)); // revoked earlier
  const review = (q: string, state: string) => ({
    uid: c.old, datasetVersion: V, questionId: q, guidelineVersion: "1", state, revision: 3, verdict: "Unsure", statutesOnly: "",
    note: `note ${q}`, labels: {}, suggestions: {}, blankSuggestions: {}, missingOrder: [], missingReasons: {}, missingCitations: {},
    createdAt: now, updatedAt: now, submittedAt: state === "submitted" ? now : null,
  });
  b.set(db().doc(`reviews/${c.aid("Q2", c.old)}`), review("Q2", "draft"));
  b.set(db().doc(`reviews/${c.aid("Q3", c.old)}`), review("Q3", "submitted"));
  b.set(db().doc(`audit/submit__${c.aid("Q3", c.old)}`), { actor: c.old, action: "submit", target: c.aid("Q3", c.old), at: now });
  await b.commit();
  return c;
}

const get = async (path: string) => (await db().doc(path).get()).data();
const run = (c: Case) => relinkReviewer({ projectId: PROJECT, from: { uid: c.old }, to: { email: `${c.fresh}@example.test` } });

beforeAll(() => {
  adminAuth(PROJECT);
});
afterAll(async () => {
  // Leave no relink fixtures behind for later suites sharing this emulator.
  const docs = await listAllDocuments(db());
  const mine = docs.filter((d) => /rl-(old|new)-|RL[0-9A-Z]|rl-ds-v1/.test(d.path) || JSON.stringify(d.data, (_k, v: unknown) => (typeof v === "bigint" ? String(v) : v)).includes("rl-old-"));
  for (let i = 0; i < mine.length; i += 400) {
    const b = db().batch();
    for (const d of mine.slice(i, i + 400)) b.delete(db().doc(d.path));
    await b.commit();
  }
});

describe("[T20][FR-004] relink moves a pseudonym to a reviewer's new account", () => {
  it("moves the registry, open assignments and drafts; keeps submitted work and revoked history; audits every step", async () => {
    const c = await setup();
    const r = await run(c);
    expect(r).toMatchObject({ reviewerId: c.rid, fromUid: c.old, toUid: c.fresh, linked: true, draftsMoved: 1, skipped: [] });
    expect(r.moved).toEqual([`${V}/Q1`, `${V}/Q2`]);
    expect(r.keptSubmitted).toEqual([`${V}/Q3`]);

    expect(await get(`reviewerIds/${c.rid}`)).toEqual({ uid: c.fresh });
    expect(await get(`users/${c.fresh}`)).toMatchObject({ status: "pending", reviewerId: c.rid });
    expect(await get(`users/${c.old}`)).toMatchObject({ status: "suspended", reviewerId: c.rid, relinkedTo: c.fresh });
    expect(await get(`audit/${relinkAuditId(c.old, c.fresh)}`)).toMatchObject({
      actor: "operator", action: "relink", target: c.fresh, detail: { from: c.old, to: c.fresh },
    });
    for (const q of ["Q1", "Q2"]) {
      expect(await get(`assignments/${c.aid(q, c.fresh)}`)).toMatchObject({ uid: c.fresh, active: true, assignedBy: "operator", citationIds: ["A/s1"] });
      expect(await get(`assignments/${c.aid(q, c.old)}`)).toMatchObject({ active: false });
      expect(await get(`audit/assign__${c.aid(q, c.fresh)}`)).toMatchObject({ action: "assign", actor: "operator" });
      expect(await get(`audit/revoke__${c.aid(q, c.old)}`)).toMatchObject({ action: "revoke", actor: "operator" });
    }
    // The draft moved unchanged apart from its owner; the old draft is gone (no duplicate in exports).
    expect(await get(`reviews/${c.aid("Q2", c.fresh)}`)).toMatchObject({ uid: c.fresh, state: "draft", revision: 3n, note: "note Q2" });
    expect(await get(`reviews/${c.aid("Q2", c.old)}`)).toBeUndefined();
    // Submitted work stays exactly where it was.
    expect(await get(`reviews/${c.aid("Q3", c.old)}`)).toMatchObject({ uid: c.old, state: "submitted", note: "note Q3" });
    expect(await get(`assignments/${c.aid("Q3", c.old)}`)).toMatchObject({ active: true });
    expect(await get(`assignments/${c.aid("Q3", c.fresh)}`)).toBeUndefined();
    expect(await get(`assignments/${c.aid("Q4", c.fresh)}`)).toBeUndefined();
  });

  it("is idempotent: a second run changes nothing and reports nothing new", async () => {
    const c = await setup();
    await run(c);
    const before = new Map((await snapshotDocuments(db())).map((d) => [d.path, d.sha256]));
    const again = await run(c);
    expect(again).toMatchObject({ linked: false, moved: [], draftsMoved: 0, keptSubmitted: [`${V}/Q3`] });
    const after = new Map((await snapshotDocuments(db())).map((d) => [d.path, d.sha256]));
    expect(after).toEqual(before);
  });

  it("resumes after an interruption between the link and the moves", async () => {
    const c = await setup();
    // State left by a run that stopped after step 1 (the transaction that moves the registry).
    const b = db().batch();
    b.set(db().doc(`reviewerIds/${c.rid}`), { uid: c.fresh });
    b.update(db().doc(`users/${c.fresh}`), { reviewerId: c.rid });
    b.update(db().doc(`users/${c.old}`), { relinkedTo: c.fresh });
    await b.commit();
    const r = await run(c);
    expect(r).toMatchObject({ linked: false, moved: [`${V}/Q1`, `${V}/Q2`], draftsMoved: 1 });
  });

  it("the result passes the backup relationship checks (registry, relinked account, audit targets)", async () => {
    const c = await setup();
    await run(c);
    const docs = new Map(
      (await listAllDocuments(db()))
        .filter((d) => d.path.includes(c.old) || d.path.includes(c.fresh) || d.path.includes(c.rid))
        .map((d) => [d.path, encode(d.data)]),
    );
    expect(relationshipProblems(docs).filter((p) => !p.includes("datasets/"))).toEqual([]);
    // And the check catches a second account claiming the pseudonym without a relink.
    docs.set("users/intruder", encode({ email: "x@example.test", status: "active", statusRevision: 1, reviewerId: c.rid }));
    expect(relationshipProblems(docs).some((p) => p.startsWith("users/intruder:"))).toBe(true);
  });

  it.each([
    ["the old account is still active", { oldStatus: "active" }, "NOT_SUSPENDED"],
    ["the new account is already approved", { newStatus: "active" }, "NOT_PENDING"],
    ["the registry names another account", { registryUid: "other" as const }, "REGISTRY_MISMATCH"],
  ])("refuses, changing nothing, when %s", async (_name, opts, code) => {
    const c = await setup(opts);
    const before = new Map((await snapshotDocuments(db())).map((d) => [d.path, d.sha256]));
    await expect(run(c)).rejects.toMatchObject({ code });
    expect(new Map((await snapshotDocuments(db())).map((d) => [d.path, d.sha256]))).toEqual(before);
  });

  it("refuses unknown accounts and relinking an account to itself", async () => {
    const c = await setup();
    await expect(relinkReviewer({ projectId: PROJECT, from: { uid: c.old }, to: { uid: "rl-nobody" } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(relinkReviewer({ projectId: PROJECT, from: { uid: c.old }, to: { uid: c.old } })).rejects.toMatchObject({ code: "USAGE" });
  });

  it("refuses to relink an old account a second time to a different account", async () => {
    const c = await setup();
    await run(c);
    const auth = adminAuth(PROJECT);
    const third = `${c.fresh}-third`;
    await auth.createUser({ uid: third, email: `${third}@example.test` });
    await db().doc(`users/${third}`).set({ email: `${third}@example.test`, status: "pending", statusRevision: 0, createdAt: FieldValue.serverTimestamp() });
    await expect(relinkReviewer({ projectId: PROJECT, from: { uid: c.old }, to: { uid: third } })).rejects.toMatchObject({ code: "ALREADY_RELINKED" });
  });
});
