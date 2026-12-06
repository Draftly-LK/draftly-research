// F-I2: reviewer data access against the real emulators with the real imported dataset
// (FR-010, FR-011, FR-020, FR-021, FR-005, NFR-11). Measures client-side document reads for
// a reviewer session and compares them with the quota model (ARCHITECTURE.md section 15).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { QueryClient } from "@tanstack/react-query";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { doc, getDoc, setLogLevel, updateDoc, type Firestore as ClientFirestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datasetPaths } from "@draftly-portal/contract";
import { firebaseAuth, firestore, resetFirestore } from "@/lib/firebase";
import { corpusQueries } from "@/lib/corpus/corpus-source";
import { firestoreCorpus } from "@/lib/corpus/firestore-corpus";
import { ListenerRegistry } from "@/lib/listener-registry";
import { ReviewerDataStore, type ReviewerDataState } from "@/lib/reviewer-data/reviewer-data-store";
import { datasetQuery, questionQuery } from "./datasets-repo";
import { readMeter } from "./read-meter";
import { firebaseReviewerBackend, setLastQuestion } from "./reviewer-backend";

setLogLevel("silent");
const PORTAL = fileURLToPath(new URL("../../../../", import.meta.url));
const RULES = readFileSync(`${PORTAL}firebase/firestore.rules`, "utf8");
const V = "sqa1-46b358e129bd-f119236b806f-g1";
let env: RulesTestEnvironment;

const credential = (uid: string, email: string) =>
  GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${uid}`, email, email_verified: true }));

async function until(store: ReviewerDataStore, check: (s: ReviewerDataState) => boolean, ms = 15_000) {
  const start = Date.now();
  while (!check(store.getSnapshot())) {
    if (Date.now() - start > ms) throw new Error(`timeout: ${JSON.stringify(store.getSnapshot())}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  return store.getSnapshot();
}

const ready = (s: ReviewerDataState) => s.assignments.state === "ready" && s.reviews.state === "ready";
const items = <T>(l: { state: string; items?: T[] }) => (l.state === "ready" ? (l.items ?? []) : []);

beforeAll(async () => {
  // Same command an operator runs: accounts, dataset prepare + import, demo assignments.
  execFileSync(process.execPath, ["scripts/src/cli.ts", "demo-seed", "--project", "demo-draftly-portal"], {
    cwd: PORTAL,
    env: process.env,
    stdio: "pipe",
  });
  env = await initializeTestEnvironment({
    projectId: "demo-draftly-portal",
    firestore: { rules: RULES, host: "127.0.0.1", port: 8080 },
  });
}, 120_000);

afterAll(async () => {
  await firebaseAuth().signOut();
  await resetFirestore();
  await env.cleanup();
});

describe("[F-I2] reviewer session against the imported dataset", () => {
  it("[FR-010][FR-011][NFR-11] reads per session match the quota model; cached reads cost nothing", async () => {
    await firebaseAuth().signOut();
    await resetFirestore();
    await signInWithCredential(firebaseAuth(), credential("demo-reviewer-1", "reviewer.one@example.test"));
    readMeter.reset();

    const registry = new ListenerRegistry();
    const store = new ReviewerDataStore(firebaseReviewerBackend, "demo-reviewer-1", registry);
    store.start();
    const state = await until(store, ready);
    const assignments = items(state.assignments);
    const active = assignments.filter((a) => a.active);
    expect(assignments).toHaveLength(11);
    expect(active).toHaveLength(10);
    expect(items(state.reviews)).toHaveLength(5);

    // Question documents, once per session through TanStack Query (P05-7).
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    const questions = await Promise.all(active.map((a) => queryClient.fetchQuery(questionQuery(V, a.questionId))));
    expect(questions.map((q) => q.id).sort()).toEqual(active.map((a) => a.questionId).sort());
    const afterStart = readMeter.snapshot();
    await Promise.all(active.map((a) => queryClient.fetchQuery(questionQuery(V, a.questionId))));
    expect(readMeter.snapshot().total).toBe(afterStart.total);

    // Evidence foundation: instrument table of contents and one cited section.
    const cited = questions[0]!.citations[0]!;
    const instrument = await queryClient.fetchQuery(corpusQueries.instrument(firestoreCorpus, V, cited.actId));
    const section = await queryClient.fetchQuery(corpusQueries.section(firestoreCorpus, V, cited.sectionId));
    expect(instrument.contents.some((c) => c.id === cited.sectionId)).toBe(true);
    expect(section.id).toBe(cited.sectionId);
    await queryClient.fetchQuery(corpusQueries.section(firestoreCorpus, V, cited.sectionId));
    const dataset = await queryClient.fetchQuery(datasetQuery(V));
    expect(dataset).toMatchObject({ state: "active", status: "unverified", corpusSource: "firestore" });

    // A live change to one of the reviewer's documents costs one read.
    const beforeLive = readMeter.snapshot().total;
    const draft = items(state.reviews).find((r) => r.state === "draft")!;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore() as unknown as ClientFirestore;
      await updateDoc(doc(admin, `reviews/${draft.id}`), { revision: draft.revision + 1 });
    });
    await until(store, (s) => items(s.reviews).some((r) => r.id === draft.id && r.revision === draft.revision + 1));
    const final = readMeter.snapshot();
    expect(final.total - beforeLive).toBe(1);

    expect(afterStart.byKind).toEqual({ assignments: 11, reviews: 5, question: 10 });
    expect(final.byKind).toMatchObject({ instrument: 1, section: 1, dataset: 1, reviews: 6 });
    console.log(`[F-I2] measured client reads: ${JSON.stringify({ sessionStart: afterStart, final })}`);

    // FR-016: lastQuestion is the only owner-writable field.
    await setLastQuestion("demo-reviewer-1", V, active[0]!.questionId);
    const me = await getDoc(doc(firestore(), "users", "demo-reviewer-1"));
    expect(me.get("lastQuestion")).toEqual({ datasetVersion: V, questionId: active[0]!.questionId });

    registry.disposeAll();
    expect(registry.size).toBe(0);
  });

  it("[FR-005][FR-010] after sign-out, another reviewer sees only their own queue and cannot read the previous one's questions", async () => {
    await firebaseAuth().signOut();
    await resetFirestore();
    await signInWithCredential(firebaseAuth(), credential("demo-reviewer-2", "reviewer.two@example.test"));
    const store = new ReviewerDataStore(firebaseReviewerBackend, "demo-reviewer-2", new ListenerRegistry());
    store.start();
    const state = await until(store, ready);
    const mine = items(state.assignments).map((a) => a.questionId);
    expect(mine).toHaveLength(6);
    expect(items(state.assignments).every((a) => a.id.endsWith("__demo-reviewer-2"))).toBe(true);
    // M001-Q01 is assigned to reviewer 1 only.
    expect(mine).not.toContain("M001-Q01");
    await expect(getDoc(doc(firestore(), datasetPaths.question(V, "M001-Q01")))).rejects.toMatchObject({
      code: "permission-denied",
    });
    await expect(getDoc(doc(firestore(), datasetPaths.agentNotes(V, mine[0]!)))).rejects.toMatchObject({
      code: "permission-denied",
    });
    store.stop();
  });
});
