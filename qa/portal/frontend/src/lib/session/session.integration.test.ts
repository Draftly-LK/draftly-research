// F-I1: session lifecycle against the real Auth and Firestore emulators (FR-005, U-E7 groundwork).
// Account A signs in and listens to its profile; after sign-out (listeners closed, caches
// cleared, Firestore terminated), account B signs in. Nothing from A may reach B's session.
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { doc, setDoc, Timestamp, updateDoc, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { firebaseAuth, firestore } from "@/lib/firebase";
import { firebaseSessionBackend } from "./firebase-backend";
import { SessionStore, type SessionState } from "./session-store";

const RULES = readFileSync(fileURLToPath(new URL("../../../../firebase/firestore.rules", import.meta.url)), "utf8");
let env: RulesTestEnvironment;

const googleCredential = (sub: string, email: string) =>
  GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true }));

async function waitFor(store: SessionStore, check: (s: SessionState) => boolean, ms = 10_000): Promise<SessionState> {
  const start = Date.now();
  while (!check(store.getSnapshot())) {
    if (Date.now() - start > ms) throw new Error(`timeout; state=${JSON.stringify(store.getSnapshot())}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  return store.getSnapshot();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-draftly-portal",
    firestore: { rules: RULES, host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => {
  await env.cleanup();
});

describe("[F-I1][FR-005][ST-A2] session lifecycle with real emulators", () => {
  it("[FR-002][FR-003][FR-004] a new account creates only its own pending document and cannot approve itself", async () => {
    const { doc: docRef, getDoc, updateDoc: update, collection, getDocs } = await import("firebase/firestore");
    await firebaseAuth().signOut();
    const store = new SessionStore(firebaseSessionBackend);
    const stop = store.start();
    const c = await signInWithCredential(firebaseAuth(), googleCredential("google-sub-new", "new.person@example.test"));
    await waitFor(store, (s) => s.status === "signed-in" && s.profile.state === "ready");
    const me = docRef(firestore(), "users", c.user.uid);
    expect((await getDoc(me)).data()).toMatchObject({
      email: "new.person@example.test",
      status: "pending",
      statusRevision: 0,
    });
    for (const change of [
      { status: "active" },
      { status: "active", statusRevision: 1 },
      { reviewerId: "R99" },
      { admin: true },
    ]) {
      await expect(update(me, change)).rejects.toMatchObject({ code: "permission-denied" });
    }
    await expect(getDocs(collection(firestore(), "users"))).rejects.toMatchObject({ code: "permission-denied" });
    stop();
    await store.signOut();
  });

  it("sign-in, live profile, sign-out cleanup, then a second account sees only its own data", async () => {
    await firebaseAuth().signOut();
    let cleared = 0;
    const store = new SessionStore(firebaseSessionBackend, { onReset: () => cleared++ });
    const stop = store.start();
    await waitFor(store, (s) => s.status === "signed-out");

    const a = await signInWithCredential(firebaseAuth(), googleCredential("google-sub-a", "a@example.test"));
    const uidA = a.user.uid;
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, "users", uidA), {
        email: "a@example.test",
        status: "pending",
        statusRevision: 0,
        createdAt: Timestamp.now(),
      });
    });
    await waitFor(
      store,
      (s) => s.status === "signed-in" && s.profile.state === "ready" && s.profile.status === "pending",
    );

    // Live update: approval reaches the open session without a reload (P03-2).
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, "users", uidA), {
        status: "active",
        reviewerId: "R-A",
      });
    });
    await waitFor(
      store,
      (s) => s.status === "signed-in" && s.profile.state === "ready" && s.profile.status === "active",
    );
    const dbBefore = firestore();

    await store.signOut();
    expect(store.getSnapshot()).toEqual({ status: "signed-out", reason: "signed-out" });
    expect(store.listeners.size).toBe(0);
    expect(cleared).toBe(1);
    expect(firebaseAuth().currentUser).toBeNull();

    const b = await signInWithCredential(firebaseAuth(), googleCredential("google-sub-b", "b@example.test"));
    expect(b.user.uid).not.toBe(uidA);
    // B has no users document yet: the session creates B's own pending document (FR-002),
    // and B never sees A's profile.
    const s = await waitFor(store, (x) => x.status === "signed-in" && x.profile.state === "ready");
    expect(s).toMatchObject({
      user: { uid: b.user.uid },
      profile: { state: "ready", status: "pending", email: "b@example.test" },
    });
    // A fresh Firestore instance replaced the terminated one.
    expect(firestore()).not.toBe(dbBefore);

    // A later change to A's document must not reach B's session.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, "users", uidA), { status: "suspended" });
    });
    await new Promise((r) => setTimeout(r, 500));
    expect(store.getSnapshot()).toMatchObject({
      user: { uid: b.user.uid },
      profile: { state: "ready", status: "pending" },
    });

    stop();
    await store.signOut();
  });
});
