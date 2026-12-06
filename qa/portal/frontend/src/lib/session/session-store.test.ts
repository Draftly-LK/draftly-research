// F-U3: session lifecycle (ADR-011 sections 13.3 and 13.5; FR-002 to FR-006; ST-A1 to ST-A5).
import { describe, expect, it, vi } from "vitest";
import { fakeSessionBackend, ready, userA, userB } from "@/test/fake-session";
import { homeFor, SessionStore } from "./session-store";

describe("[F-U3] session store", () => {
  it("[ST-A1] starts loading, then signed out", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    expect(store.getSnapshot()).toEqual({ status: "loading" });
    store.start();
    await f.emitAuth(null);
    expect(store.getSnapshot()).toMatchObject({ status: "signed-out" });
  });

  it("[FR-002][FR-003] a first sign-in creates the account's own pending document once", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(userA);
    f.profile(userA.uid, { state: "missing" });
    f.profile(userA.uid, { state: "missing" });
    expect(f.backend.createPendingProfile).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toMatchObject({ profile: { state: "loading" } });
    f.profile(userA.uid, ready("pending"));
    expect(store.getSnapshot()).toMatchObject({ profile: { state: "ready", status: "pending" } });
  });

  it("[ST-D3] a failed account set-up shows an error code, and retry re-subscribes", async () => {
    const f = fakeSessionBackend();
    (f.backend.createPendingProfile as ReturnType<typeof vi.fn>).mockRejectedValueOnce({ code: "permission-denied" });
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(userA);
    f.profile(userA.uid, { state: "missing" });
    await new Promise((r) => setTimeout(r, 0));
    expect(store.getSnapshot()).toMatchObject({ profile: { state: "error", code: "permission-denied" } });
    store.retryProfile();
    expect(f.unsubscribed).toEqual([userA.uid]);
    expect(store.getSnapshot()).toMatchObject({ profile: { state: "loading" } });
    f.profile(userA.uid, ready("pending"));
    expect(store.getSnapshot()).toMatchObject({ profile: { state: "ready" } });
  });

  it("[ST-A2][ST-A3][FR-004] follows the live profile and refreshes the token when the status changes", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(userA);
    f.profile(userA.uid, ready("pending"));
    expect(f.backend.refreshToken).not.toHaveBeenCalled();
    f.profile(userA.uid, ready("active", "R01"));
    expect(store.getSnapshot()).toMatchObject({ profile: { status: "active", reviewerId: "R01" } });
    f.profile(userA.uid, ready("suspended", "R01"));
    expect(store.getSnapshot()).toMatchObject({ profile: { status: "suspended" } });
    expect(f.backend.refreshToken).toHaveBeenCalledTimes(2);
  });

  it("[ST-A4] a refreshed token updates the admin claim without resetting the session", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(userA, true);
    f.profile(userA.uid, ready("active", "A01"));
    expect(store.getSnapshot()).toMatchObject({ isAdminClaim: true });
    await f.emitAuth(userA, false); // claim revoked, token refreshed
    expect(store.getSnapshot()).toMatchObject({ isAdminClaim: false, profile: { state: "ready", status: "active" } });
    expect(f.calls).not.toContain("resetData");
  });

  it("[FR-005] sign-out closes listeners, clears caches and terminates Firestore before signing out", async () => {
    const f = fakeSessionBackend();
    const onReset = vi.fn(() => f.calls.push("queryCache.clear"));
    const store = new SessionStore(f.backend, { onReset });
    store.start();
    await f.emitAuth(userA);
    const extra = vi.fn();
    store.listeners.add(extra);
    await store.signOut();
    await f.emitAuth(null); // the auth callback that follows a sign-out
    expect(f.unsubscribed).toEqual([userA.uid]);
    expect(extra).toHaveBeenCalledTimes(1);
    expect(f.calls).toEqual(["queryCache.clear", "resetData", "signOut"]);
    expect(store.getSnapshot()).toEqual({ status: "signed-out", reason: "signed-out" });
  });

  it("[ST-A5] an unexpected sign-out (revoked or expired token) is reported as an ended session", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    store.start();
    await f.emitAuth(userA);
    await f.emitAuth(null);
    expect(store.getSnapshot()).toEqual({ status: "signed-out", reason: "ended" });
    expect(f.calls).toEqual(["resetData"]);
  });

  it("[FR-005] an account switch resets data, and late callbacks from the previous account are ignored", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend, { onReset: () => f.calls.push("queryCache.clear") });
    store.start();
    await f.emitAuth(userA);
    const lateA = f.profileCallbacks.get(userA.uid);
    await f.emitAuth(userB);
    expect(f.unsubscribed).toContain(userA.uid);
    expect(f.calls).toEqual(["queryCache.clear", "resetData"]);
    lateA?.(ready("active", "R-A"));
    expect(store.getSnapshot()).toMatchObject({ user: { uid: userB.uid }, profile: { state: "loading" } });
  });

  it("[F-U5] home page by role: admin, reviewer, or access page", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    expect(homeFor(store.getSnapshot())).toBe("/sign-in");
    store.start();
    await f.emitAuth(userA, true);
    f.profile(userA.uid, ready("active"));
    expect(homeFor(store.getSnapshot())).toBe("/review"); // claim without adminRole (option B)
    f.profile(userA.uid, ready("active", null, true));
    expect(homeFor(store.getSnapshot())).toBe("/admin");
    await f.emitAuth(userA, false);
    expect(homeFor(store.getSnapshot())).toBe("/review");
    f.profile(userA.uid, ready("pending"));
    expect(homeFor(store.getSnapshot())).toBe("/access");
  });

  it("notifies subscribers and stops cleanly", async () => {
    const f = fakeSessionBackend();
    const store = new SessionStore(f.backend);
    const seen = vi.fn();
    store.subscribe(seen);
    const stop = store.start();
    await f.emitAuth(userA);
    stop();
    expect(seen).toHaveBeenCalled();
    expect(f.calls).toContain("auth-unsubscribe");
    expect(f.unsubscribed).toEqual([userA.uid]);
  });
});
