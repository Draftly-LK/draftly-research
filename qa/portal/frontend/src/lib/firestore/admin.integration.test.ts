// F-I4: administration against the real emulators, the real rules and the imported dataset
// (Phase 08; FR-040, FR-041, FR-046; NFR-11). Signs in as the synthetic demo admin and drives the
// same adapter the admin pages use. Counts are reconciled with the demo plan (scripts/src/demo.ts):
//   reviewer one: 10 active + 1 revoked, 3 submitted, 2 drafts
//   reviewer two: 6 active, 0 submitted, 1 draft
//   suspended reviewer: 3 active, nothing reviewed
//   applicant: pending, no pseudonym
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { deleteDoc, doc, getDoc, setDoc, setLogLevel, Timestamp, updateDoc, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assignmentId } from "@draftly-portal/contract";
import { DuplicateReviewerIdError, StaleAccountError } from "@/lib/admin/backend";
import type { AdminUser, DatasetSummary, QuestionSummary } from "@/lib/admin/model";
import { firebaseAuth, resetFirestore } from "@/lib/firebase";
import { firebaseAdminBackend as admin } from "./admin-repo";
import { readMeter, writeMeter } from "./read-meter";

setLogLevel("silent");
const PORTAL = fileURLToPath(new URL("../../../../", import.meta.url));
const RULES = readFileSync(`${PORTAL}firebase/firestore.rules`, "utf8");
const V = "sqa1-46b358e129bd-f119236b806f-g1";
const ADMIN = "demo-admin";
let env: RulesTestEnvironment;
let users: AdminUser[];
let dataset: DatasetSummary;
let questions: QuestionSummary[];

async function stored(path: string) {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (ctx) => {
    data = (await getDoc(doc(ctx.firestore() as unknown as Firestore, path))).data();
  });
  return data;
}

async function asOperator(fn: (db: Firestore) => Promise<unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fn(ctx.firestore() as unknown as Firestore);
  });
}

beforeAll(async () => {
  execFileSync(process.execPath, ["scripts/src/cli.ts", "demo-seed", "--project", "demo-draftly-portal"], {
    cwd: PORTAL,
    env: process.env,
    stdio: "pipe",
  });
  env = await initializeTestEnvironment({
    projectId: "demo-draftly-portal",
    firestore: { rules: RULES, host: "127.0.0.1", port: 8080 },
  });
  await firebaseAuth().signOut();
  await resetFirestore();
  await signInWithCredential(
    firebaseAuth(),
    GoogleAuthProvider.credential(
      JSON.stringify({ sub: `google-${ADMIN}`, email: "admin@example.test", email_verified: true }),
    ),
  );
  users = await admin.listUsers();
  const datasets = await admin.listDatasets();
  dataset = datasets.find((d) => d.datasetVersion === V) as DatasetSummary;
  const all: QuestionSummary[] = [];
  let cursor: unknown = null;
  do {
    const page = await admin.questionPage(V, cursor);
    all.push(...page.items);
    cursor = page.next;
  } while (cursor);
  questions = all;
}, 180_000);

afterAll(async () => {
  await firebaseAuth().signOut();
  await resetFirestore();
  await env.cleanup();
});

const byEmail = (email: string) => users.find((u) => u.email === email) as AdminUser;

describe("[F-I4][FR-041][P12-1][P12-2] progress reconciles with the fixture", () => {
  it("lists accounts and the imported dataset", () => {
    expect(byEmail("applicant@example.test")).toMatchObject({ status: "pending", reviewerId: null, statusRevision: 0 });
    expect(byEmail("admin@example.test")).toMatchObject({ reviewerId: "A01", adminRole: true });
    expect(dataset).toMatchObject({
      state: "active",
      status: "unverified",
      guidelineVersion: "1",
      corpusSource: "firestore",
    });
    expect(dataset.counts.questions).toBe(144);
    expect(questions).toHaveLength(144);
    expect(questions.map((q) => q.order)).toEqual(Array.from({ length: 144 }, (_, i) => i));
  });

  it("totals and per-reviewer counts come from count() and match the demo plan; reads are measured", async () => {
    readMeter.reset();
    const report = await admin.progress(V, users);
    const reads = readMeter.snapshot();
    const pendingNow = (await admin.listUsers()).filter((u) => u.status === "pending").length;
    expect(report.totals).toEqual({
      assignments: 20,
      activeAssignments: 19,
      submitted: 3,
      drafts: 3,
      // count() over every pending account: the demo applicant plus any left by other suites
      // sharing this emulator, so compare with the listed accounts rather than a fixed number.
      pendingApprovals: pendingNow,
    });
    expect(users.some((u) => u.uid === "demo-applicant" && u.status === "pending")).toBe(true);
    const row = (rid: string) => report.reviewers.find((r) => r.reviewerId === rid);
    expect(row("R01")).toMatchObject({ activeAssignments: 10, submitted: 3, drafts: 2 });
    expect(row("R01")?.lastActivityMs).not.toBeNull();
    expect(row("R02")).toMatchObject({ activeAssignments: 6, submitted: 0, drafts: 1 });
    expect(row("R03")).toMatchObject({ status: "suspended", activeAssignments: 3, submitted: 0, drafts: 0 });
    // Admin accounts are not reviewers (they cannot be assigned), so the table leaves them out.
    expect(row("A01")).toBeUndefined();
    // 5 totals + 4 per reviewer (3 counts and the last-activity query) for 4 reviewers.
    expect(reads.total).toBe(5 + 4 * report.reviewers.length);
    console.log(`[F-I4] overview refresh: ${reads.total} reads for ${report.reviewers.length} reviewers`, reads.byKind);
  });

  it("question coverage: one page of 50, counts per question", async () => {
    readMeter.reset();
    const page = await admin.coverage(V, null);
    expect(page.items).toHaveLength(50);
    expect(page.next).not.toBeNull();
    // Question 0 is held actively by reviewer one only (reviewer two holds 5, 12, ...).
    expect(page.items[0]).toMatchObject({ order: 0, activeAssignments: 1, submitted: 1 });
    expect(page.items[5]).toMatchObject({ order: 5, activeAssignments: 2, submitted: 0 });
    expect(readMeter.snapshot().total).toBe(50 + 100);
  });

  it("a reviewer's assignments with their review states", async () => {
    const rows = await admin.assignmentsOf(V, byEmail("reviewer.one@example.test").uid);
    expect(rows).toHaveLength(11);
    expect(rows.filter((r) => !r.active)).toHaveLength(1);
    expect(rows.filter((r) => r.reviewState === "submitted")).toHaveLength(3);
    expect(rows.filter((r) => r.reviewState === "draft")).toHaveLength(2);
  });
});

describe("[F-I4][FR-004][FR-046][P13] account changes", () => {
  it("approves the applicant with a new pseudonym: account, registry claim and audit detail in one batch", async () => {
    writeMeter.reset();
    const applicant = byEmail("applicant@example.test");
    await admin.changeAccount(ADMIN, {
      uid: applicant.uid,
      from: "pending",
      expectedRevision: 0,
      to: "active",
      reviewerId: "R04",
    });
    expect(await stored(`users/${applicant.uid}`)).toMatchObject({
      status: "active",
      reviewerId: "R04",
      statusRevision: 1,
    });
    expect(await stored("reviewerIds/R04")).toEqual({ uid: applicant.uid });
    expect(await stored(`audit/user__${applicant.uid}__1`)).toMatchObject({
      actor: ADMIN,
      action: "user",
      target: applicant.uid,
      detail: { from: "pending", to: "active" },
    });
    expect(writeMeter.snapshot().total).toBe(3);
  });

  it("refuses a duplicate pseudonym and a stale revision with clear errors", async () => {
    await asOperator(async (db) => {
      // A fresh pending account (and no leftovers if this emulator ran the test before).
      for (const path of ["reviewerIds/R05", "reviewerIds/R06", "reviewerIds/R07", "audit/user__it-applicant-2__1"]) {
        await deleteDoc(doc(db, path));
      }
      await setDoc(doc(db, "users/it-applicant-2"), {
        email: "it2@example.test",
        status: "pending",
        statusRevision: 0,
        createdAt: Timestamp.now(),
      });
    });
    await expect(
      admin.changeAccount(ADMIN, {
        uid: "it-applicant-2",
        from: "pending",
        expectedRevision: 0,
        to: "active",
        reviewerId: "R04",
      }),
    ).rejects.toBeInstanceOf(DuplicateReviewerIdError);
    await expect(
      admin.changeAccount(ADMIN, {
        uid: "it-applicant-2",
        from: "pending",
        expectedRevision: 3,
        to: "active",
        reviewerId: "R05",
      }),
    ).rejects.toBeInstanceOf(StaleAccountError);
  });

  it("two admins approving the same account at once: one wins, the other is told it changed", async () => {
    const change = { uid: "it-applicant-2", from: "pending" as const, expectedRevision: 0, to: "active" as const };
    const results = await Promise.allSettled([
      admin.changeAccount(ADMIN, { ...change, reviewerId: "R06" }),
      admin.changeAccount(ADMIN, { ...change, reviewerId: "R07" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failure = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(failure.reason).toBeInstanceOf(StaleAccountError);
    const after = await stored("users/it-applicant-2");
    expect(["R06", "R07"]).toContain(after?.reviewerId);
    expect(await stored(`reviewerIds/${after?.reviewerId === "R06" ? "R07" : "R06"}`)).toBeUndefined();
  });

  it("suspends with a reason, and the rules refuse the admin's own account", async () => {
    const two = byEmail("reviewer.two@example.test");
    await admin.changeAccount(ADMIN, {
      uid: two.uid,
      from: "active",
      expectedRevision: 1,
      to: "suspended",
      reason: "Test suspension",
    });
    expect(await stored(`audit/user__${two.uid}__2`)).toMatchObject({
      detail: { from: "active", to: "suspended", reason: "Test suspension" },
    });
    await admin.changeAccount(ADMIN, { uid: two.uid, from: "suspended", expectedRevision: 2, to: "active" });
    await expect(
      admin.changeAccount(ADMIN, { uid: ADMIN, from: "active", expectedRevision: 1, to: "suspended", reason: "x" }),
    ).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("[F-I4][FR-040][FR-046][P14] assignment and revocation", () => {
  it("preview, assign, repeat, revoke, repeat: each outcome is reported, each action audited once", async () => {
    const two = byEmail("reviewer.two@example.test").uid;
    const q0 = questions[0] as QuestionSummary; // not assigned to reviewer two
    const q5 = questions[5] as QuestionSummary; // assigned to reviewer two in the demo plan
    const preview = await admin.preview(V, two, [q0.id, q5.id, "M999-Q99"]);
    expect(preview.map((p) => p.kind)).toEqual(["new", "assigned", "unknown"]);

    writeMeter.reset();
    expect(await admin.assign(ADMIN, dataset, two, q0)).toEqual({ kind: "created" });
    expect(await admin.assign(ADMIN, dataset, two, q0)).toEqual({ kind: "skipped", reason: "already assigned" });
    const aid = assignmentId(V, q0.id, two);
    expect(await stored(`assignments/${aid}`)).toMatchObject({
      active: true,
      assignedBy: ADMIN,
      citationIds: q0.citationIds,
    });
    expect(await stored(`audit/assign__${aid}`)).toMatchObject({ actor: ADMIN, action: "assign", target: aid });

    expect(await admin.revoke(ADMIN, aid)).toEqual({ kind: "created" });
    expect(await admin.revoke(ADMIN, aid)).toEqual({ kind: "skipped", reason: "already revoked" });
    expect((await admin.preview(V, two, [q0.id]))[0]?.kind).toBe("revoked");
    expect(await admin.assign(ADMIN, dataset, two, q0)).toEqual({ kind: "skipped", reason: "revoked earlier" });
    expect(writeMeter.snapshot()).toMatchObject({ total: 4, byKind: { "admin-assign": 2, "admin-revoke": 2 } });
  });

  it("an assignment for a suspended reviewer is refused and reported as failed", async () => {
    const suspended = byEmail("suspended.reviewer@example.test").uid;
    expect(await admin.assign(ADMIN, dataset, suspended, questions[0] as QuestionSummary)).toEqual({
      kind: "failed",
      code: "permission-denied",
    });
  });
});

describe("[F-I4][FR-046][P17] audit history", () => {
  it("newest first, filterable, and every event matches the audit schema", async () => {
    const page = await admin.auditPage(null, null);
    expect(page.items.length).toBeGreaterThan(0);
    const times = page.items.map((e) => e.atMs ?? 0);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    const users = await admin.auditPage("user", null);
    expect(users.items.every((e) => e.action === "user")).toBe(true);
    expect(users.items.some((e) => e.detail?.reason === "Test suspension")).toBe(true);
  });
});

describe("[F-I4][S27] immediate admin revocation", () => {
  it("clearing adminRole denies the next admin request with the same token; restoring it allows again", async () => {
    await asOperator((db) => updateDoc(doc(db, `users/${ADMIN}`), { adminRole: false }));
    await expect(admin.listUsers()).rejects.toMatchObject({ code: "permission-denied" });
    await expect(admin.progress(V, [])).rejects.toMatchObject({ code: "permission-denied" });
    await asOperator((db) => updateDoc(doc(db, `users/${ADMIN}`), { adminRole: true }));
    expect((await admin.listUsers()).length).toBeGreaterThan(0);
  });
});
