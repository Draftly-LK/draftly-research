// T15 operator account tools and stale admin claims (FR-004, ADR-006, ADR-012 §14.2).
// Uses the Auth and Firestore emulators; Google identities are simulated.
import { execFileSync } from "node:child_process";
import { getApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential, type Auth } from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  getDocs,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ADMIN_ROLE_FIELD, adminAuth, DEMO_ACCOUNTS, grantAdmin, revokeAdmin, seedDemo } from "../src/accounts.ts";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../src/lib/firestore.ts";

const PROJECT = "demo-draftly-portal";
let n = 0;

function client(): { auth: Auth; db: Firestore } {
  const app: FirebaseApp = initializeApp({ projectId: PROJECT, apiKey: "demo-api-key" }, `t15-${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  const [host, port] = String(process.env.FIRESTORE_EMULATOR_HOST).split(":");
  connectFirestoreEmulator(db, host as string, Number(port));
  return { auth, db };
}

const signInAs = (auth: Auth, account: (typeof DEMO_ACCOUNTS)[number]) =>
  signInWithCredential(
    auth,
    GoogleAuthProvider.credential(
      JSON.stringify({ sub: `google-${account.uid}`, email: account.email, email_verified: true }),
    ),
  );

const listUsers = (db: Firestore) => getDocs(collection(db, "users"));
const byEmail = (email: string) => DEMO_ACCOUNTS.find((a) => a.email === email) as (typeof DEMO_ACCOUNTS)[number];

beforeAll(async () => {
  await seedDemo(PROJECT);
});
afterAll(() => {
  void getApp;
});

describe("[T15] operator guards", () => {
  it("[NFR-01][NFR-02] account commands refuse a missing Auth emulator and non-demo projects", () => {
    const saved = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    try {
      expect(() => adminAuth(PROJECT)).toThrow(expect.objectContaining({ code: "NOT_AUTH_EMULATOR" }));
    } finally {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = saved;
    }
    process.env.FIREBASE_AUTH_EMULATOR_HOST = "identitytoolkit.googleapis.com:443";
    try {
      expect(() => adminAuth(PROJECT)).toThrow(expect.objectContaining({ code: "NOT_AUTH_EMULATOR" }));
    } finally {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = saved;
    }
    expect(() => adminAuth("draftly-production")).toThrow(expect.objectContaining({ code: "NOT_DEMO_PROJECT" }));
  });

  it("[FR-004] the CLI refuses to grant admin rights without the Auth emulator", () => {
    const env = { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: "" };
    expect(() =>
      execFileSync(
        process.execPath,
        ["scripts/src/cli.ts", "admin", "grant", "--project", PROJECT, "--email", "admin@example.test"],
        {
          env,
          encoding: "utf8",
          stdio: "pipe",
        },
      ),
    ).toThrow(/NOT_AUTH_EMULATOR/);
  });
});

describe("[T15] demo accounts", () => {
  it("seeds synthetic accounts with the documented statuses and claims", async () => {
    const auth = adminAuth(PROJECT);
    for (const a of DEMO_ACCOUNTS) {
      const user = await auth.getUser(a.uid);
      expect(user.email).toMatch(/@example\.test$/);
      expect(user.providerData[0]?.providerId).toBe("google.com");
      expect(user.customClaims?.admin === true).toBe(a.admin);
      const doc = await adminDb(PROJECT).doc(`users/${a.uid}`).get();
      expect(doc.exists ? doc.get("status") : null).toBe(a.status);
      expect(doc.exists && doc.get(ADMIN_ROLE_FIELD) === true).toBe(a.admin);
    }
  });
});

describe("[T15] granting and revoking admin rights", () => {
  it("[FR-004] grant requires an active account and is audited", async () => {
    await expect(grantAdmin({ projectId: PROJECT, email: "suspended.reviewer@example.test" })).rejects.toMatchObject({
      code: "NOT_ACTIVE",
    });
    const { uid, auditId } = await grantAdmin({ projectId: PROJECT, email: "reviewer.two@example.test" });
    expect((await adminAuth(PROJECT).getUser(uid)).customClaims?.admin).toBe(true);
    expect((await adminDb(PROJECT).doc(`users/${uid}`).get()).get(ADMIN_ROLE_FIELD)).toBe(true);
    const event = await adminDb(PROJECT).doc(`audit/${auditId}`).get();
    expect(event.data()).toMatchObject({ actor: "operator", action: "admin-grant", target: uid });
    await revokeAdmin({ projectId: PROJECT, uid });
  });

  it("[FR-004] --approve-pending bootstraps the first admin once, audited, and is refused afterwards", async () => {
    // A separate demo project with no admin, as on a newly created live project (plan §6.2).
    const P = "demo-draftly-bootstrap";
    const auth = adminAuth(P);
    const db = adminDb(P);
    for (const uid of ["boot-first", "boot-second"]) {
      await auth.createUser({ uid, email: `${uid}@example.test` }).catch(() => undefined);
      await db
        .doc(`users/${uid}`)
        .set({ email: `${uid}@example.test`, status: "pending", statusRevision: 0, createdAt: Timestamp.now() });
    }
    await expect(grantAdmin({ projectId: P, uid: "boot-first" })).rejects.toMatchObject({ code: "NOT_ACTIVE" });

    const result = await grantAdmin({ projectId: P, uid: "boot-first" }, { approvePending: true });
    expect(result.approved).toBe(true);
    const doc = (await db.doc("users/boot-first").get()).data();
    expect(doc).toMatchObject({ status: "active", [ADMIN_ROLE_FIELD]: true });
    expect(Number(doc?.statusRevision)).toBe(1);
    expect((await auth.getUser("boot-first")).customClaims?.admin).toBe(true);
    expect((await db.doc("audit/user__boot-first__1").get()).data()).toMatchObject({
      actor: "operator",
      action: "user",
      detail: { from: "pending", to: "active" },
    });
    expect((await db.doc(`audit/${result.auditId}`).get()).get("action")).toBe("admin-grant");

    // Once an admin exists, admins approve accounts in the portal.
    await expect(grantAdmin({ projectId: P, uid: "boot-second" }, { approvePending: true })).rejects.toMatchObject({
      code: "ADMIN_EXISTS",
    });
    expect((await auth.getUser("boot-second")).customClaims?.admin).toBeUndefined();
    expect((await db.doc("users/boot-second").get()).get("status")).toBe("pending");
    // And the flag never applies to an account that is not pending.
    await expect(grantAdmin({ projectId: P, uid: "boot-first" }, { approvePending: true })).rejects.toMatchObject({
      code: "NOT_PENDING",
    });
  });

  it("[ST-A4][FR-004] a revoked admin keeps a stale token until it refreshes; after a refresh the claim is gone", async () => {
    const admin = byEmail("admin@example.test");
    const { auth, db } = client();
    await signInAs(auth, admin);
    expect((await auth.currentUser?.getIdTokenResult())?.claims.admin).toBe(true);
    await expect(listUsers(db)).resolves.toBeTruthy(); // admin may list users (rules)

    const { auditId } = await revokeAdmin({ projectId: PROJECT, email: admin.email });
    expect((await adminDb(PROJECT).doc(`audit/${auditId}`).get()).get("action")).toBe("admin-revoke");
    expect((await adminAuth(PROJECT).getUser(admin.uid)).customClaims?.admin).toBeUndefined();

    // Option B (Phase 07): the already-issued ID token still carries admin=true, but adminRole is
    // cleared, so the rules deny admin access on the very next request. No stale window.
    expect((await auth.currentUser?.getIdTokenResult())?.claims.admin).toBe(true);
    expect((await adminDb(PROJECT).doc(`users/${admin.uid}`).get()).get(ADMIN_ROLE_FIELD)).toBeUndefined();
    await expect(listUsers(db)).rejects.toMatchObject({ code: "permission-denied" });

    // A forced refresh (the portal does this on focus and on status changes) also drops the claim.
    // In production, revokeRefreshTokens also makes this refresh fail and signs the user out; the
    // Auth emulator does not enforce token revocation, so that part is verified on the controlled
    // cloud project (ADR-012 section 14.3).
    await auth.currentUser?.getIdToken(true);
    expect((await auth.currentUser?.getIdTokenResult())?.claims.admin).toBeUndefined();
    await expect(listUsers(db)).rejects.toMatchObject({ code: "permission-denied" });

    // Signing in again also yields a token without the claim.
    const fresh = client();
    await signInAs(fresh.auth, admin);
    expect((await fresh.auth.currentUser?.getIdTokenResult())?.claims.admin).toBeUndefined();
    await expect(listUsers(fresh.db)).rejects.toMatchObject({ code: "permission-denied" });

    await grantAdmin({ projectId: PROJECT, email: admin.email }); // restore the demo admin
  });
});

describe("[T18] option B: grant and revoke fail securely when interrupted", () => {
  it("[FR-004] a grant whose adminRole write fails leaves no admin rights and rolls back the claim", async () => {
    const target = byEmail("reviewer.two@example.test");
    const db = adminDb(PROJECT);
    const spy = vi
      .spyOn(db, "runTransaction")
      .mockRejectedValueOnce(Object.assign(new Error("unavailable"), { code: 14 }));
    try {
      await expect(grantAdmin({ projectId: PROJECT, email: target.email })).rejects.toMatchObject({
        code: "GRANT_INCOMPLETE",
      });
    } finally {
      spy.mockRestore();
    }
    expect((await adminAuth(PROJECT).getUser(target.uid)).customClaims?.admin).toBeUndefined();
    expect((await db.doc(`users/${target.uid}`).get()).get(ADMIN_ROLE_FIELD)).toBeUndefined();
    const { auth, db: clientDb } = client();
    await signInAs(auth, target);
    await expect(listUsers(clientDb)).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("[FR-004] a revoke whose claim removal fails still ends admin rights at once and reports it", async () => {
    const admin = byEmail("admin@example.test");
    const { auth, db: clientDb } = client();
    await signInAs(auth, admin);
    await expect(listUsers(clientDb)).resolves.toBeTruthy();
    const authApi = adminAuth(PROJECT);
    const spy = vi.spyOn(authApi, "setCustomUserClaims").mockRejectedValueOnce(new Error("auth unavailable"));
    try {
      await expect(revokeAdmin({ projectId: PROJECT, email: admin.email })).rejects.toMatchObject({
        code: "REVOKE_INCOMPLETE",
        message: expect.stringContaining("already ended at the database boundary"),
      });
    } finally {
      spy.mockRestore();
    }
    // The claim is still there, the field is gone: denied on the next request.
    expect((await authApi.getUser(admin.uid)).customClaims?.admin).toBe(true);
    await expect(listUsers(clientDb)).rejects.toMatchObject({ code: "permission-denied" });
    // Running the command again completes it (idempotent).
    await revokeAdmin({ projectId: PROJECT, email: admin.email });
    expect((await authApi.getUser(admin.uid)).customClaims?.admin).toBeUndefined();
    await grantAdmin({ projectId: PROJECT, email: admin.email }); // restore the demo admin
  });

  it("[FR-004] a revoke whose adminRole write fails still removes the claim and says rights end at token expiry", async () => {
    const admin = byEmail("admin@example.test");
    const db = adminDb(PROJECT);
    const spy = vi.spyOn(db, "batch").mockImplementationOnce(() => {
      throw new Error("firestore unavailable");
    });
    try {
      await expect(revokeAdmin({ projectId: PROJECT, email: admin.email })).rejects.toMatchObject({
        code: "REVOKE_INCOMPLETE",
        message: expect.stringContaining("claim is removed"),
      });
    } finally {
      spy.mockRestore();
    }
    expect((await adminAuth(PROJECT).getUser(admin.uid)).customClaims?.admin).toBeUndefined();
    // A fresh sign-in has no claim, so no admin rights even though adminRole is still set.
    const { auth, db: clientDb } = client();
    await signInAs(auth, admin);
    await expect(listUsers(clientDb)).rejects.toMatchObject({ code: "permission-denied" });
    await revokeAdmin({ projectId: PROJECT, email: admin.email });
    expect((await db.doc(`users/${admin.uid}`).get()).get(ADMIN_ROLE_FIELD)).toBeUndefined();
    await grantAdmin({ projectId: PROJECT, email: admin.email });
  });
});
