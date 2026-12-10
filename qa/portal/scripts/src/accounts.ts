// Operator account tools (FR-004, ADR-006): grant or revoke admin rights (claim plus adminRole), and seed
// synthetic demo accounts. Admin SDK: bypasses rules, so emulator-only in Phases 05 to 09.
import { getApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { auditIds } from "@draftly-portal/contract";
import { adminDb } from "./lib/firestore.ts";
import { assertTarget, OperatorError } from "./lib/guard.ts";

/** Auth operations: the local Auth emulator, or the live project authorised with --live. */
export function assertAuthEmulatorTarget(projectId: string): void {
  if (assertTarget(projectId) === "live") return;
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

/** The operator-set field that, with the claim, grants admin rights (ADR-006 option B). */
export const ADMIN_ROLE_FIELD = "adminRole";

function auditId(action: "admin-grant" | "admin-revoke", uid: string): string {
  return `${action}__${uid}__${Date.now()}`;
}

const auditEvent = (action: string, uid: string) => ({
  actor: "operator",
  action,
  target: uid,
  at: FieldValue.serverTimestamp(),
});

/**
 * Grant admin rights (ADR-006 option B): both the `admin` claim and `users/{uid}.adminRole`.
 * Rules require both, so any partial failure leaves the account without admin rights.
 * Order: claim first, then the field and its audit event in one transaction that re-checks the
 * account is active. If that transaction fails, the claim is rolled back (best effort) and the
 * error says what state the account is in.
 */
export async function grantAdmin(
  t: AccountTarget,
  opts: { approvePending?: boolean } = {},
): Promise<{ uid: string; auditId: string; approved?: boolean }> {
  const auth = adminAuth(t.projectId);
  const db = adminDb(t.projectId);
  const uid = await resolveUid(auth, t);
  const profile = await db.doc(`users/${uid}`).get();
  // First-admin bootstrap (plan §6.2): on a new project no admin exists to approve anyone, so the
  // operator may approve one pending account while granting. Refused once any admin exists;
  // after that, admins approve accounts in the portal.
  const bootstrap = opts.approvePending === true && profile.get("status") === "pending";
  if (opts.approvePending && !bootstrap) {
    throw new OperatorError(
      `--approve-pending applies only to a pending account; ${uid} is not pending.`,
      "NOT_PENDING",
    );
  }
  if (bootstrap && !(await db.collection("users").where(ADMIN_ROLE_FIELD, "==", true).limit(1).get()).empty) {
    throw new OperatorError("An admin already exists; that admin approves the account in the portal.", "ADMIN_EXISTS");
  }
  if (!bootstrap && profile.get("status") !== "active") {
    throw new OperatorError(`Account ${uid} is not active; approve it before granting admin rights.`, "NOT_ACTIVE");
  }
  const user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), admin: true });
  const id = auditId("admin-grant", uid);
  try {
    await db.runTransaction(async (tx) => {
      const ref = db.doc(`users/${uid}`);
      const current = await tx.get(ref);
      if (bootstrap) {
        const admins = await tx.get(db.collection("users").where(ADMIN_ROLE_FIELD, "==", true).limit(1));
        if (!admins.empty) throw new OperatorError("An admin already exists.", "ADMIN_EXISTS");
        if (current.get("status") !== "pending") {
          throw new OperatorError(`Account ${uid} stopped being pending during the grant.`, "NOT_PENDING");
        }
        // Same shape as a portal approval (pending -> active, revision + 1, audited), by the operator.
        const revision = Number(current.get("statusRevision") ?? 0) + 1;
        tx.update(ref, { status: "active", statusRevision: revision, [ADMIN_ROLE_FIELD]: true });
        tx.set(db.doc(`audit/${auditIds.user(uid, revision)}`), {
          ...auditEvent("user", uid),
          detail: { from: "pending", to: "active", reason: "first admin (operator bootstrap)" },
        });
      } else {
        if (current.get("status") !== "active") {
          throw new OperatorError(`Account ${uid} stopped being active during the grant.`, "NOT_ACTIVE");
        }
        tx.update(ref, { [ADMIN_ROLE_FIELD]: true });
      }
      tx.set(db.doc(`audit/${id}`), auditEvent("admin-grant", uid));
    });
  } catch (error) {
    let rolledBack = false;
    try {
      const { admin: _removed, ...rest } = (await auth.getUser(uid)).customClaims ?? {};
      await auth.setCustomUserClaims(uid, rest);
      rolledBack = true;
    } catch {
      // Still safe: without adminRole the claim grants nothing (rules need both).
    }
    if (error instanceof OperatorError) throw error;
    throw new OperatorError(
      `Grant incomplete for ${uid}: the adminRole field was not written, so the account has no admin rights. ` +
        (rolledBack
          ? "The claim was rolled back."
          : "The claim could not be rolled back; run 'admin revoke' to clean up."),
      "GRANT_INCOMPLETE",
    );
  }
  return { uid, auditId: id, ...(bootstrap ? { approved: true } : {}) };
}

/**
 * Revoke admin rights. Step 1 clears `adminRole` (with its audit event, atomically): the rules
 * deny admin access on the very next request, even with a still-valid token that carries the
 * claim. Steps 2 and 3 remove the claim and revoke refresh tokens. Every step is attempted even
 * if an earlier one fails, and the command is idempotent, so it can simply be run again.
 */
export async function revokeAdmin(t: AccountTarget): Promise<{ uid: string; auditId: string }> {
  const auth = adminAuth(t.projectId);
  const db = adminDb(t.projectId);
  const uid = await resolveUid(auth, t);
  const id = auditId("admin-revoke", uid);
  const failed: string[] = [];
  try {
    const batch = db.batch();
    const ref = db.doc(`users/${uid}`);
    if ((await ref.get()).exists) batch.update(ref, { [ADMIN_ROLE_FIELD]: FieldValue.delete() });
    batch.set(db.doc(`audit/${id}`), auditEvent("admin-revoke", uid));
    await batch.commit();
  } catch {
    failed.push("clear adminRole");
  }
  try {
    const { admin: _removed, ...rest } = (await auth.getUser(uid)).customClaims ?? {};
    await auth.setCustomUserClaims(uid, rest);
  } catch {
    failed.push("remove claim");
  }
  try {
    await auth.revokeRefreshTokens(uid);
  } catch {
    failed.push("revoke refresh tokens");
  }
  if (failed.length) {
    const effective = failed.includes("clear adminRole")
      ? failed.includes("remove claim")
        ? "Admin rights may still be active."
        : "The claim is removed, so admin rights end when the current token expires (up to an hour)."
      : "adminRole is cleared, so admin rights already ended at the database boundary.";
    throw new OperatorError(
      `Revoke incomplete for ${uid}: failed to ${failed.join(", ")}. ${effective} Run the command again.`,
      "REVOKE_INCOMPLETE",
    );
  }
  return { uid, auditId: id };
}

/** Synthetic demo accounts (never real people). Google identities are simulated by the emulator. */
export const DEMO_ACCOUNTS = [
  {
    uid: "demo-reviewer-1",
    email: "reviewer.one@example.test",
    name: "Demo Reviewer One",
    status: "active",
    reviewerId: "R01",
    admin: false,
  },
  {
    uid: "demo-reviewer-2",
    email: "reviewer.two@example.test",
    name: "Demo Reviewer Two",
    status: "active",
    reviewerId: "R02",
    admin: false,
  },
  {
    uid: "demo-pending",
    email: "pending.reviewer@example.test",
    name: "Demo Pending Reviewer",
    status: null,
    reviewerId: null,
    admin: false,
  },
  {
    uid: "demo-suspended",
    email: "suspended.reviewer@example.test",
    name: "Demo Suspended Reviewer",
    status: "suspended",
    reviewerId: "R03",
    admin: false,
  },
  {
    uid: "demo-admin",
    email: "admin@example.test",
    name: "Demo Administrator",
    status: "active",
    reviewerId: "A01",
    admin: true,
  },
  // Phase 08: an applicant whose pending document already exists, so the approval flow can be tried at once.
  {
    uid: "demo-applicant",
    email: "applicant@example.test",
    name: "Demo Applicant",
    status: "pending",
    reviewerId: null,
    admin: false,
  },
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
  if (result.failureCount)
    throw new OperatorError(`Could not import ${result.failureCount} demo account(s).`, "SEED_FAILED");
  const batch = db.batch();
  // Phase 08: drop registry claims held by demo accounts (an earlier run may have approved the
  // applicant), then claim the seeded pseudonyms again.
  const uids = DEMO_ACCOUNTS.map((a) => a.uid);
  const claims = await db.collection("reviewerIds").where("uid", "in", uids).get();
  for (const c of claims.docs) batch.delete(c.ref);
  // Account-change events are keyed by statusRevision, which the reseed resets.
  const events = await db
    .collection("audit")
    .where("action", "in", ["user", "relink"])
    .where("target", "in", uids)
    .get();
  for (const e of events.docs) batch.delete(e.ref);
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
      statusRevision: a.reviewerId ? 1 : 0,
      ...(a.reviewerId ? { reviewerId: a.reviewerId } : {}),
      createdAt: Timestamp.now(),
      ...(a.admin ? { [ADMIN_ROLE_FIELD]: true } : {}),
    });
    if (a.reviewerId) batch.set(db.doc(`reviewerIds/${a.reviewerId}`), { uid: a.uid });
  }
  await batch.commit();
  return DEMO_ACCOUNTS;
}
