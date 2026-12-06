// Firebase adapter for SessionStore. Loaded lazily so public pages do not pull in Firebase.
import { onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { newPendingProfile, userProfileSchema } from "@draftly-portal/contract";
import { firebaseAuth, firestore, resetFirestore } from "@/lib/firebase";
import type { Profile, SessionBackend } from "./session-store";

/** Validate a `users/{uid}` snapshot with the contract schema (ST-D6 on mismatch). */
export function toProfile(data: Record<string, unknown> | undefined): Profile {
  if (!data) return { state: "missing" };
  const parsed = userProfileSchema.safeParse(data);
  if (!parsed.success) return { state: "error", code: "malformed-profile" };
  const { status, reviewerId, email, lastQuestion, adminRole } = parsed.data;
  return {
    state: "ready",
    status,
    reviewerId: reviewerId ?? null,
    email,
    lastQuestion: lastQuestion ?? null,
    adminRole: adminRole === true,
  };
}

export const firebaseSessionBackend: SessionBackend = {
  onAuthChange(callback) {
    return onIdTokenChanged(firebaseAuth(), (u) => {
      if (!u) return callback(null);
      void u
        .getIdTokenResult()
        .then((token) => token.claims.admin === true)
        .catch(() => false)
        .then((isAdminClaim) =>
          callback({ user: { uid: u.uid, email: u.email, displayName: u.displayName }, isAdminClaim }),
        );
    });
  },
  watchProfile(uid, next) {
    return onSnapshot(
      doc(firestore(), "users", uid),
      (snap) => next(toProfile(snap.exists() ? snap.data() : undefined)),
      (error) => next({ state: "error", code: error.code }),
    );
  },
  async createPendingProfile(user) {
    if (!user.email) throw Object.assign(new Error("Google account has no email"), { code: "auth/missing-email" });
    await setDoc(doc(firestore(), "users", user.uid), {
      ...newPendingProfile(user.email, user.displayName),
      createdAt: serverTimestamp(),
    });
  },
  async refreshToken() {
    await firebaseAuth().currentUser?.getIdToken(true);
  },
  async signOut() {
    await signOut(firebaseAuth());
  },
  resetData: resetFirestore,
};
