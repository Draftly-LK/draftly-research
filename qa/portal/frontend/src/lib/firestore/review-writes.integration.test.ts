// F-I3: review writes against the real emulators, the real rules and the imported dataset
// (FR-030 to FR-036, NFR-04, NFR-11). Drives the same ReviewEditor and Firestore writer the
// workspace uses; a second "tab" for the same reviewer writes through its own client.
// Measures document reads and writes for a representative annotation session.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setLogLevel,
  updateDoc,
  writeBatch,
  type Firestore as ClientFirestore,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { assignmentId, blankFields, toStored, type ReviewFields } from "@draftly-portal/contract";
import {
  realClock,
  ReviewEditor,
  type EditorMeta,
  type ReviewWriter,
  type ServerReview,
} from "@/features/annotation/model/review-editor";
import { firebaseAuth, resetFirestore } from "@/lib/firebase";
import { ListenerRegistry } from "@/lib/listener-registry";
import { ReviewerDataStore, type ReviewerDataState } from "@/lib/reviewer-data/reviewer-data-store";
import { readMeter, writeMeter } from "./read-meter";
import { firebaseReviewerBackend, setLastQuestion } from "./reviewer-backend";
import { readReviewFromServer, saveDraft, submitReview } from "./reviews-repo";
import { getQuestion } from "./datasets-repo";

setLogLevel("silent");
const PORTAL = fileURLToPath(new URL("../../../../", import.meta.url));
const RULES = readFileSync(`${PORTAL}firebase/firestore.rules`, "utf8");
const V = "sqa1-46b358e129bd-f119236b806f-g1";
const UID = "demo-reviewer-1";
const EMAIL = "reviewer.one@example.test";
let env: RulesTestEnvironment;
let store: ReviewerDataStore;

const writer: ReviewWriter = {
  save: (m, b, r, c) => saveDraft(m, b, r, c),
  submit: (m, b, r, c) => submitReview(m, b, r, c),
  readServer: (m) => readReviewFromServer(m),
};

async function until<T>(get: () => T | undefined | null | false, ms = 15_000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const v = get();
    if (v) return v;
    if (Date.now() - start > ms) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 25));
  }
}

const items = <T>(l: { state: string; items?: T[] }) => (l.state === "ready" ? (l.items ?? []) : []);
const snapshot = (): ReviewerDataState => store.getSnapshot();
const assignmentOf = (qid: string) => items(snapshot().assignments).find((a) => a.questionId === qid);
const reviewOf = (qid: string) => items(snapshot().reviews).find((r) => r.questionId === qid);

function metaFor(qid: string): EditorMeta {
  const a = assignmentOf(qid);
  if (!a) throw new Error(`no assignment ${qid}`);
  return {
    aid: a.id,
    uid: UID,
    datasetVersion: V,
    questionId: qid,
    guidelineVersion: a.guidelineVersion,
    citationIds: a.citationIds,
  };
}

const serverOf = (qid: string): ServerReview | null => {
  const r = reviewOf(qid);
  return r
    ? { revision: r.revision, state: r.state, body: r.body, updatedAtMs: r.updatedAtMs, submittedAtMs: r.submittedAtMs }
    : null;
};

/** An editor wired to the live listeners, as useReviewEditor does. */
function openEditor(qid: string, w: ReviewWriter = writer): ReviewEditor {
  const editor = new ReviewEditor(metaFor(qid), w, realClock, serverOf(qid));
  store.subscribe(() => {
    const r = reviewOf(qid);
    editor.remote(serverOf(qid), r?.pending ?? false);
    if (assignmentOf(qid)?.active === false) editor.setAssignmentActive(false);
  });
  return editor;
}

const approveAll =
  (ids: readonly string[]) =>
  (f: ReviewFields): ReviewFields => ({
    ...f,
    verdict: "Approve",
    statutesOnly: "Yes",
    labels: Object.fromEntries(ids.map((id) => [id, "Essential"])),
  });

/** The same reviewer in another tab or device: an independent client and token. */
const otherTab = (): ClientFirestore =>
  env.authenticatedContext(UID, { email: EMAIL }).firestore() as unknown as ClientFirestore;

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
    GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${UID}`, email: EMAIL, email_verified: true })),
  );
  store = new ReviewerDataStore(firebaseReviewerBackend, UID, new ListenerRegistry());
  store.start();
  await until(() => snapshot().assignments.state === "ready" && snapshot().reviews.state === "ready");
}, 180_000);

afterAll(async () => {
  store.stop();
  await firebaseAuth().signOut();
  await resetFirestore();
  await env.cleanup();
});

describe("[F-I3] representative annotation session (NFR-11 measurement)", () => {
  it("[FR-033][FR-034][NFR-04] open, label, suggest, autosave-style saves, submit: counts reads and writes", async () => {
    const qid = "M062-Q01";
    readMeter.reset();
    writeMeter.reset();
    const question = await getQuestion(V, qid); // first open of a question not cached by the dashboard
    await setLastQuestion(UID, V, qid);
    writeMeter.count("last-question", 1);
    const editor = openEditor(qid);
    const ids = question.citationIds;

    // Three save points: what D3 produces for a few minutes of work (blur or 15 s apart).
    editor.edit((f) => ({ ...f, labels: Object.fromEntries(ids.map((id) => [id, "Supporting"])) }));
    expect(await editor.flush()).toBe(true);
    editor.edit((f) => ({ ...f, suggestions: { ...f.suggestions, issue: "Name the statutory exception." } }));
    expect(await editor.flush()).toBe(true);
    editor.edit(approveAll(ids));
    expect(await editor.flush()).toBe(true);
    expect(editor.getSnapshot()).toMatchObject({ status: { kind: "clean" }, base: { revision: 3 } });

    expect(editor.validate()).toBeNull();
    expect(await editor.submit()).toBe(true);
    const listened = await until(() =>
      reviewOf(qid)?.state === "submitted" && !reviewOf(qid)?.pending ? reviewOf(qid) : null,
    );
    expect(listened).toMatchObject({ revision: 4, state: "submitted" });
    expect(listened.submittedAtMs).not.toBeNull();
    let audit: unknown;
    await env.withSecurityRulesDisabled(async (ctx) => {
      audit = (
        await getDoc(doc(ctx.firestore() as unknown as ClientFirestore, `audit/submit__${metaFor(qid).aid}`))
      ).data();
    });
    expect(audit).toMatchObject({ actor: UID, action: "submit", target: metaFor(qid).aid });

    const reads = readMeter.snapshot();
    const writes = writeMeter.snapshot();
    console.log("[F-I3] annotation session, client-counted:", JSON.stringify({ reads, writes }));
    // Reads: the question (1). Listener snapshots for this client's own writes are not billed as
    // new documents beyond the changed review (counted by the meter under "reviews").
    expect(reads.byKind.question).toBe(1);
    expect(writes.byKind).toMatchObject({ "review-draft": 3, "review-submit": 2, "last-question": 1 });
    editor.dispose();
  });

  it("[FR-035] a submitted review cannot be changed, rolled back or deleted by its reviewer", async () => {
    const m = metaFor("M062-Q01");
    const ref = doc(otherTab(), "reviews", m.aid);
    await expect(updateDoc(ref, { note: "changed", revision: 5, updatedAt: serverTimestamp() })).rejects.toMatchObject({
      code: "permission-denied",
    });
    await expect(
      updateDoc(ref, { state: "draft", submittedAt: null, revision: 5, updatedAt: serverTimestamp() }),
    ).rejects.toMatchObject({ code: "permission-denied" });
    await expect(deleteDoc(ref)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(saveDraft(m, toStored(blankFields()), 5, false)).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("[F-I3][FR-042] export compatibility of a review submitted through the editor", () => {
  it("the operator export writes it in the legacy v1 JSON shape, and the CSV equals legacy toCsv()", async () => {
    const root = mkdtempSync(join(tmpdir(), "draftly-fi3-"));
    const out = join(root, "export");
    onTestFinished(() => rmSync(root, { recursive: true, force: true }));
    execFileSync(
      process.execPath,
      ["scripts/src/cli.ts", "export", "--project", "demo-draftly-portal", "--dataset", V, "--out", out],
      {
        cwd: PORTAL,
        env: process.env,
        stdio: "pipe",
      },
    );
    const name = readdirSync(out).find(
      (f) =>
        f.startsWith("draftly-review-") &&
        f.endsWith(".json") &&
        readFileSync(join(out, f), "utf8").includes('"M062-Q01"'),
    );
    expect(name).toBeDefined();
    const json = JSON.parse(readFileSync(join(out, name as string), "utf8")) as {
      reviews: Array<Record<string, unknown>>;
    };
    const mine = json.reviews.find((r) => r.questionId === "M062-Q01");
    const seeded = json.reviews.find((r) => r.questionId === "M001-Q01"); // demo-seeded, proven against legacy in T12
    expect(mine && seeded).toBeTruthy();
    expect(Object.keys(mine as object)).toEqual(Object.keys(seeded as object));
    expect(mine).toMatchObject({ verdict: "Approve", statutesOnly: "Yes" });
    expect((mine as { suggestions: Record<string, string> }).suggestions.issue).toBe("Name the statutory exception.");
    expect(typeof (mine as { submittedAt: unknown }).submittedAt).toBe("string");
    const legacyPath = `${PORTAL}../application/review.js`;
    const legacy = (await import(/* @vite-ignore */ legacyPath)) as { toCsv: (data: unknown) => string };
    expect(readFileSync(join(out, (name as string).replace(/\.json$/, ".csv")), "utf8")).toBe(legacy.toCsv(json));
  });
});

describe("[F-I3][FR-032] the six submission rules at the trusted boundary, through the real writer", () => {
  it("each invalid review is refused by the rules even when the client check is bypassed; a valid one is accepted", async () => {
    const qid = "M077-Q01";
    const m = metaFor(qid);
    const ids = m.citationIds;
    expect(ids.length).toBeGreaterThan(0);
    const valid = approveAll(ids)(blankFields());
    const invalid: Array<[string, ReviewFields]> = [
      ["VAL-01", { ...valid, statutesOnly: "" }],
      ["VAL-02", { ...valid, verdict: "Needs changes", note: "  ", suggestions: { issue: " " } }],
      ["VAL-03", { ...valid, verdict: "Unsure", note: "", suggestions: { [ids[0] as string]: "only a suggestion" } }],
      ["VAL-04", { ...valid, labels: {} }],
      ["VAL-05", { ...valid, verdict: "Unsure", note: "open", missing: [{ id: "m1", citation: "x", reason: " " }] }],
      ["VAL-06", { ...valid, missing: [{ id: "m1", citation: "x", reason: "the rate" }] }],
    ];
    for (const [rule, fields] of invalid) {
      await expect(submitReview(m, toStored(fields), 1, true), rule).rejects.toMatchObject({
        code: "permission-denied",
      });
    }
    await submitReview(m, toStored(valid), 1, true);
    const stored = await readReviewFromServer(m);
    expect(stored).toMatchObject({ state: "submitted", revision: 1 });
    // A second submission of the same assignment is refused: one submission per assignment.
    await expect(submitReview(m, toStored(valid), 2, false)).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("[F-I3][FR-036] concurrent editing from two sessions", () => {
  it("the stale write is refused and surfaces as a conflict; Keep mine then writes latest + 1", async () => {
    const qid = "M035-Q02"; // demo draft
    await until(() => reviewOf(qid));
    const editor = openEditor(qid);
    const base = editor.getSnapshot().base;
    expect(base?.state).toBe("draft");
    const r0 = base?.revision ?? 0;

    // Tab A has unsaved edits based on r0 (the debounce has not fired yet).
    editor.edit((f) => ({ ...f, verdict: "Unsure", note: "Typed in tab A." }));
    // Tab B saves first.
    await updateDoc(doc(otherTab(), "reviews", metaFor(qid).aid), {
      note: "Saved in tab B.",
      revision: r0 + 1,
      updatedAt: serverTimestamp(),
    });
    // Tab A learns of the newer revision while it has local edits: a conflict, not a silent merge.
    await until(() => editor.getSnapshot().conflict);
    const s = editor.getSnapshot();
    expect(s.status.kind).toBe("conflict");
    expect(s.conflict?.body.note).toBe("Saved in tab B.");
    expect(s.draft.note).toBe("Typed in tab A."); // nothing lost locally
    expect(await editor.flush()).toBe(false); // no automatic overwrite while in conflict
    // The rules also refuse a write based on the stale revision, whatever the client does.
    await expect(saveDraft(metaFor(qid), toStored(s.draft), r0 + 1, false)).rejects.toMatchObject({
      code: "permission-denied",
    });
    // Server still holds tab B's acknowledged edit.
    expect((await readReviewFromServer(metaFor(qid)))?.body.note).toBe("Saved in tab B.");

    editor.keepMine();
    await until(() => editor.getSnapshot().status.kind === "clean");
    const after = await readReviewFromServer(metaFor(qid));
    expect(after).toMatchObject({ revision: r0 + 2, body: { note: "Typed in tab A." } });
    editor.dispose();
  });
});

describe("[F-I3][FR-034][NFR-04] idempotent submission", () => {
  it("a submission whose acknowledgement was lost is recognised from the server, not repeated", async () => {
    const qid = "M014-Q01";
    let attempts = 0;
    const lossy: ReviewWriter = {
      ...writer,
      submit: async (m, b, r, c) => {
        attempts++;
        await submitReview(m, b, r, c); // reaches the server...
        throw Object.assign(new Error("connection dropped"), { code: "unavailable" }); // ...but the client sees a failure
      },
    };
    const editor = openEditor(qid, lossy);
    editor.edit(approveAll(metaFor(qid).citationIds));
    expect(await editor.submit()).toBe(true);
    expect(attempts).toBe(1);
    expect(editor.getSnapshot().lock).toBe("submitted");
    // A naive retry of the same batch is refused by the rules (no duplicate submission or audit).
    const body = toStored(editor.getSnapshot().draft);
    await expect(submitReview(metaFor(qid), body, 2, false)).rejects.toMatchObject({ code: "permission-denied" });
    editor.dispose();
  });
});

describe("[F-I3][ST-A6] revocation while editing", () => {
  it("writes are refused, the editor locks read-only, and the saved draft is kept unchanged", async () => {
    const qid = "M002-Q03"; // demo draft
    await until(() => reviewOf(qid));
    const editor = openEditor(qid);
    const before = await readReviewFromServer(metaFor(qid));
    editor.edit((f) => ({ ...f, note: "Unsaved when revoked." }));

    const aid = assignmentId(V, qid, UID);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as ClientFirestore;
      const b = writeBatch(db);
      b.update(doc(db, `assignments/${aid}`), { active: false });
      b.set(doc(db, `audit/revoke__${aid}`), {
        actor: "demo-admin",
        action: "revoke",
        target: aid,
        at: serverTimestamp(),
      });
      await b.commit();
    });
    await until(() => editor.getSnapshot().lock === "revoked");
    expect(await editor.flush()).toBe(false);
    expect(editor.getSnapshot().draft.note).toBe("Unsaved when revoked.");
    // Direct write attempts are refused by the rules too.
    await expect(
      saveDraft(metaFor(qid), toStored(editor.getSnapshot().draft), (before?.revision ?? 0) + 1, false),
    ).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(await readReviewFromServer(metaFor(qid))).toEqual(before);
    editor.dispose();
  });
});
