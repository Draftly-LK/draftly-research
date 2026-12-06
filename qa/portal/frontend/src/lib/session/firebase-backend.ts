// Firebase adapter for SessionStore. Loaded lazily so public pages do not pull in Firebase.
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { firebaseAuth, firestore, resetFirestore } from "@/lib/firebase";
import type { AccountStatus, Profile, SessionBackend } from "./session-store";

const STATUSES: readonly AccountStatus[] = ["pending", "active", "suspended"];

export function toProfile(data: Record<string, unknown> | undefined): Profile {
  if (!data) return { state: "missing" };
  const status = data.status;
  if (typeof status !== "string" || !STATUSES.includes(status as AccountStatus)) {
    return { state: "error", code: "malformed-profile" };
  }
  const reviewerId = typeof data.reviewerId === "string" ? data.reviewerId : null;
  return { state: "ready", status: status as AccountStatus, reviewerId };
}

export const firebaseSessionBackend: SessionBackend = {
  onAuthChange(callback) {
    return onAuthStateChanged(firebaseAuth(), (u) => callback(u ? { uid: u.uid, email: u.email } : null));
  },
  async adminClaim() {
    const user = firebaseAuth().currentUser;
    if (!user) return false;
    const token = await user.getIdTokenResult();
    return token.claims.admin === true;
  },
  watchProfile(uid, next) {
    return onSnapshot(
      doc(firestore(), "users", uid),
      (snap) => next(toProfile(snap.exists() ? snap.data() : undefined)),
      (error) => next({ state: "error", code: error.code }),
    );
  },
  async signOut() {
    await signOut(firebaseAuth());
  },
  resetData: resetFirestore,
};
