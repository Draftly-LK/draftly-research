// F-U3: session lifecycle (ADR-011 sections 13.3 and 13.5; FR-005; ST-A1 to ST-A3).
import { describe, expect, it, vi } from "vitest";
import { SessionStore, type AuthUser, type Profile, type SessionBackend } from "./session-store";

function fakeBackend() {
  let authCallback: ((u: AuthUser | null) => void) | undefined;
  const profileCallbacks = new Map<string, (p: Profile) => void>();
  const unsubscribed: string[] = [];
  const calls: string[] = [];
  const backend: SessionBackend = {
    onAuthChange(cb) {
      authCallback = cb;
      return () => calls.push("auth-unsubscribe");
    },
    adminClaim: vi.fn(async (u: AuthUser) => u.uid === "admin"),
    watchProfile(uid, next) {
      profileCallbacks.set(uid, next);
      return () => unsubscribed.push(uid);
    },
    signOut: vi.fn(async () => void calls.push("signOut")),
    resetData: vi.fn(async () => void calls.push("resetData")),
  };
  const emitAuth = async (u: AuthUser | null) => {
    authCallback?.(u);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { backend, emitAuth, profileCallbacks, unsubscribed, calls };
}

const A = { uid: "user-a", email: "a@example.test" };
const B = { uid: "user-b", email: "b@example.test" };

describe("[F-U3] session store", () => {
  it("[ST-A1] starts loading, then signed out", async () => {
    const f = fakeBackend();
    const store = new SessionStore(f.backend);
    expect(store.getSnapshot()).toEqual({ status: "loading" });
    store.start();
    await f.emitAuth(null);
    expect(store.getSnapshot()).toEqual({ status: "signed-out" });
  });

  it("[ST-A2][ST-A3][FR-003] follows the live profile: pending, then active, then suspended", async () => {
    const f = fakeBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(A);
    const snap = () => store.getSnapshot();
    expect(snap()).toMatchObject({ status: "signed-in", profile: { state: "loading" } });
    for (const status of ["pending", "active", "suspended"] as const) {
      f.profileCallbacks.get(A.uid)?.({ state: "ready", status, reviewerId: null });
      expect(snap()).toMatchObject({ profile: { state: "ready", status } });
    }
  });

  it("[ST-A4] reads the admin claim", async () => {
    const f = fakeBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth({ uid: "admin", email: null });
    expect(store.getSnapshot()).toMatchObject({ isAdminClaim: true });
  });

  it("[FR-005] sign-out closes listeners, clears caches and terminates Firestore before signing out", async () => {
    const f = fakeBackend();
    const onReset = vi.fn(() => f.calls.push("queryCache.clear"));
    const store = new SessionStore(f.backend, { onReset });
    store.start();
    await f.emitAuth(A);
    const extra = vi.fn();
    store.listeners.add(extra);
    await store.signOut();
    expect(f.unsubscribed).toEqual([A.uid]);
    expect(extra).toHaveBeenCalledTimes(1);
    expect(f.calls).toEqual(["queryCache.clear", "resetData", "signOut"]);
    expect(store.listeners.size).toBe(0);
    expect(store.getSnapshot()).toEqual({ status: "signed-out" });
  });

  it("[FR-005] an account switch resets data, and late callbacks from the previous account are ignored", async () => {
    const f = fakeBackend();
    const store = new SessionStore(f.backend, { onReset: () => f.calls.push("queryCache.clear") });
    store.start();
    await f.emitAuth(A);
    const lateA = f.profileCallbacks.get(A.uid);
    await f.emitAuth(B);
    expect(f.unsubscribed).toContain(A.uid);
    expect(f.calls).toEqual(["queryCache.clear", "resetData"]);
    lateA?.({ state: "ready", status: "active", reviewerId: "R-A" });
    expect(store.getSnapshot()).toMatchObject({ user: { uid: B.uid }, profile: { state: "loading" } });
  });

  it("notifies subscribers and stops cleanly", async () => {
    const f = fakeBackend();
    const store = new SessionStore(f.backend);
    const seen = vi.fn();
    store.subscribe(seen);
    const stop = store.start();
    await f.emitAuth(A);
    stop();
    expect(seen).toHaveBeenCalled();
    expect(f.calls).toContain("auth-unsubscribe");
    expect(f.unsubscribed).toEqual([A.uid]);
  });
});
