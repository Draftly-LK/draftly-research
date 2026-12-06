// T15 operator account tools and stale admin claims (FR-004, ADR-006, ADR-012 §14.2).
// Uses the Auth and Firestore emulators; Google identities are simulated.
import { execFileSync } from "node:child_process";
import { getApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential, type Auth } from "firebase/auth";
import { collection, connectFirestoreEmulator, getDocs, initializeFirestore, memoryLocalCache, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminAuth, DEMO_ACCOUNTS, grantAdmin, revokeAdmin, seedDemo } from "../src/accounts.ts";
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
    GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${account.uid}`, email: account.email, email_verified: true })),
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
      execFileSync(process.execPath, ["scripts/src/cli.ts", "admin", "grant", "--project", PROJECT, "--email", "admin@example.test"], {
        env,
        encoding: "utf8",
        stdio: "pipe",
      }),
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
    }
  });
});

describe("[T15] granting and revoking admin rights", () => {
  it("[FR-004] grant requires an active account and is audited", async () => {
    await expect(grantAdmin({ projectId: PROJECT, email: "suspended.reviewer@example.test" })).rejects.toMatchObject({ code: "NOT_ACTIVE" });
    const { uid, auditId } = await grantAdmin({ projectId: PROJECT, email: "reviewer.two@example.test" });
    expect((await adminAuth(PROJECT).getUser(uid)).customClaims?.admin).toBe(true);
    const event = await adminDb(PROJECT).doc(`audit/${auditId}`).get();
    expect(event.data()).toMatchObject({ actor: "operator", action: "admin-grant", target: uid });
    await revokeAdmin({ projectId: PROJECT, uid });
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

    // Stale window: the already-issued ID token still carries admin=true (documented in ADR-006).
    await expect(listUsers(db)).resolves.toBeTruthy();

    // A forced refresh (the portal does this on focus and on status changes) drops the claim,
    // and the rules deny admin reads. In production, revokeRefreshTokens also makes this refresh
    // fail and signs the user out; the Auth emulator does not enforce token revocation, so that
    // part is verified on the controlled cloud project (ADR-012 section 14.3).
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
