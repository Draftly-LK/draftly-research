// Operator account tools (FR-004, ADR-006): grant or revoke the admin custom claim, and seed
// synthetic demo accounts. Admin SDK: bypasses rules, so emulator-only in Phases 05 to 09.
import { getApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./lib/firestore.ts";
import { assertEmulatorTarget, OperatorError } from "./lib/guard.ts";

/** Auth operations also require the Auth emulator; production Auth is never touched. */
export function assertAuthEmulatorTarget(projectId: string): void {
  assertEmulatorTarget(projectId);
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "";
  if (!/^(127\.0\.0\.1|localhost):\d{2,5}$/.test(host)) {
    throw new OperatorError(
      "Refusing to run: FIREBASE_AUTH_EMULATOR_HOST must point to a local Auth emulator. Live Auth is not enabled.",
      "NOT_AUTH_EMULATOR",
    );
  }
}

export function adminAuth(projectId: string): Auth {
  assertAuthEmulatorTarget(projectId);
  adminDb(projectId); // initialises the app `ops-<projectId>` shared with the Firestore helper
  return getAuth(getApp(`ops-${projectId}`));
}

export interface AccountTarget {
  projectId: string;
  uid?: string;
  email?: string;
}

async function resolveUid(auth: Auth, t: AccountTarget): Promise<string> {
  if (t.uid) return (await auth.getUser(t.uid)).uid;
  if (t.email) return (await auth.getUserByEmail(t.email)).uid;
  throw new OperatorError("Give --uid or --email.", "USAGE");
}

async function audit(projectId: string, uid: string, action: "admin-grant" | "admin-revoke"): Promise<string> {
  const id = `${action}__${uid}__${Date.now()}`;
  await adminDb(projectId)
    .doc(`audit/${id}`)
    .set({ actor: "operator", action, target: uid, at: FieldValue.serverTimestamp() });
  return id;
}

/** Grant the admin claim to an active account; recorded as an audit event. */
export async function grantAdmin(t: AccountTarget): Promise<{ uid: string; auditId: string }> {
  const auth = adminAuth(t.projectId);
  const uid = await resolveUid(auth, t);
  const profile = await adminDb(t.projectId).doc(`users/${uid}`).get();
  if (profile.get("status") !== "active") {
    throw new OperatorError(`Account ${uid} is not active; approve it before granting admin rights.`, "NOT_ACTIVE");
  }
  const user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), admin: true });
  return { uid, auditId: await audit(t.projectId, uid, "admin-grant") };
}

/**
 * Remove the admin claim and revoke refresh tokens, so an already-issued token with the old
 * claim stops working at its next refresh (ADR-006: the claim alone can lag by up to an hour).
 */
export async function revokeAdmin(t: AccountTarget): Promise<{ uid: string; auditId: string }> {
  const auth = adminAuth(t.projectId);
  const uid = await resolveUid(auth, t);
  const user = await auth.getUser(uid);
  const { admin: _removed, ...rest } = user.customClaims ?? {};
  await auth.setCustomUserClaims(uid, rest);
  await auth.revokeRefreshTokens(uid);
  return { uid, auditId: await audit(t.projectId, uid, "admin-revoke") };
}

/** Synthetic demo accounts (never real people). Google identities are simulated by the emulator. */
export const DEMO_ACCOUNTS = [
  { uid: "demo-reviewer-1", email: "reviewer.one@example.test", name: "Demo Reviewer One", status: "active", reviewerId: "R01", admin: false },
  { uid: "demo-reviewer-2", email: "reviewer.two@example.test", name: "Demo Reviewer Two", status: "active", reviewerId: "R02", admin: false },
  { uid: "demo-pending", email: "pending.reviewer@example.test", name: "Demo Pending Reviewer", status: null, reviewerId: null, admin: false },
  { uid: "demo-suspended", email: "suspended.reviewer@example.test", name: "Demo Suspended Reviewer", status: "suspended", reviewerId: "R03", admin: false },
  { uid: "demo-admin", email: "admin@example.test", name: "Demo Administrator", status: "active", reviewerId: "A01", admin: true },
] as const;

export async function seedDemo(projectId: string): Promise<typeof DEMO_ACCOUNTS> {
  const auth = adminAuth(projectId);
  const db = adminDb(projectId);
  await auth.deleteUsers(DEMO_ACCOUNTS.map((a) => a.uid));
  const result = await auth.importUsers(
    DEMO_ACCOUNTS.map((a) => ({
      uid: a.uid,
      email: a.email,
      emailVerified: true,
      displayName: a.name,
      providerData: [{ uid: `google-${a.uid}`, email: a.email, displayName: a.name, providerId: "google.com" }],
      ...(a.admin ? { customClaims: { admin: true } } : {}),
    })),
  );
  if (result.failureCount) throw new OperatorError(`Could not import ${result.failureCount} demo account(s).`, "SEED_FAILED");
  const batch = db.batch();
  for (const a of DEMO_ACCOUNTS) {
    const ref = db.doc(`users/${a.uid}`);
    if (a.status === null) {
      batch.delete(ref); // first sign-in creates the pending document
      continue;
    }
    batch.set(ref, {
      email: a.email,
      displayName: a.name,
      status: a.status,
      statusRevision: 1,
      reviewerId: a.reviewerId,
      createdAt: Timestamp.now(),
    });
  }
  await batch.commit();
  return DEMO_ACCOUNTS;
}
