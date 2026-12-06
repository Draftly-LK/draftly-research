// Controllable SessionBackend for unit and component tests.
import { vi } from "vitest";
import type { AuthEvent, AuthUser, Profile, SessionBackend } from "@/lib/session/session-store";

export function fakeSessionBackend() {
  let authCallback: ((e: AuthEvent | null) => void) | undefined;
  const profileCallbacks = new Map<string, (p: Profile) => void>();
  const unsubscribed: string[] = [];
  const calls: string[] = [];
  const backend: SessionBackend = {
    onAuthChange(cb) {
      authCallback = cb;
      return () => calls.push("auth-unsubscribe");
    },
    watchProfile(uid, next) {
      profileCallbacks.set(uid, next);
      return () => unsubscribed.push(uid);
    },
    createPendingProfile: vi.fn(async (user: AuthUser) => void calls.push(`create:${user.uid}`)),
    refreshToken: vi.fn(async () => void calls.push("refreshToken")),
    signOut: vi.fn(async () => void calls.push("signOut")),
    resetData: vi.fn(async () => void calls.push("resetData")),
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return {
    backend,
    calls,
    unsubscribed,
    profileCallbacks,
    async emitAuth(user: AuthUser | null, isAdminClaim = false) {
      authCallback?.(user ? { user, isAdminClaim } : null);
      await flush();
    },
    profile(uid: string, p: Profile) {
      profileCallbacks.get(uid)?.(p);
    },
  };
}

export const userA: AuthUser = { uid: "user-a", email: "a@example.test", displayName: "Reviewer A" };
export const userB: AuthUser = { uid: "user-b", email: "b@example.test", displayName: null };
export const ready = (
  status: "pending" | "active" | "suspended",
  reviewerId: string | null = null,
  adminRole = false,
): Extract<Profile, { state: "ready" }> => ({
  state: "ready",
  status,
  reviewerId,
  email: "a@example.test",
  adminRole,
});
