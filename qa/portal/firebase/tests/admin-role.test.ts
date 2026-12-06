// T18 immediate admin revocation at the database boundary (ADR-006 option B, Phase 07).
// Admin rights need both the `admin` token claim and `users/{uid}.adminRole == true`.
// Covers stale tokens, direct SDK access, privilege escalation and immediate revocation.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { aidOf, createDraft, DS, dbAs, seed, startEnv, USERS, type Actor } from './support/env';

let env: RulesTestEnvironment;
const QA = 'TQ001-Q01';
const QB = 'TQ001-Q02';

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    questions: [{ qid: QA, n: 3 }, { qid: QB, n: 2 }],
    assignments: [
      { qid: QA, uid: USERS.a.uid },
      { qid: QB, uid: USERS.b.uid },
    ],
  });
  await createDraft(dbAs(env, 'a'), { uid: USERS.a.uid, qid: QA });
  await createDraft(dbAs(env, 'b'), { uid: USERS.b.uid, qid: QB });
});

/** Operator action (Admin SDK bypasses rules): set or clear the adminRole field. */
async function operatorSetRole(uid: string, value: boolean): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await updateDoc(doc(db, `users/${uid}`), { adminRole: value ? true : deleteField() });
  });
}

// Every admin-only path in the rules, as one request each.
const adminPaths: Array<[string, (db: Firestore, me: string) => Promise<unknown>]> = [
  ['list users', (db) => getDocs(collection(db, 'users'))],
  ['read another user', (db) => getDoc(doc(db, `users/${USERS.b.uid}`))],
  ["read another reviewer's review", (db) => getDoc(doc(db, `reviews/${aidOf(QB, USERS.b.uid)}`))],
  ['list all assignments', (db) => getDocs(collection(db, 'assignments'))],
  ['read an unassigned question', (db) => getDoc(doc(db, `datasets/${DS}/questions/${QB}`))],
  ['list dataset questions', (db) => getDocs(collection(db, `datasets/${DS}/questions`))],
  ['list audit events', (db) => getDocs(collection(db, 'audit'))],
  [
    'assign a question (batch with audit)',
    (db, me) => {
      const aid = aidOf(QB, USERS.a.uid);
      const b = writeBatch(db);
      b.set(doc(db, `assignments/${aid}`), {
        uid: USERS.a.uid, datasetVersion: DS, questionId: QB, guidelineVersion: '1',
        citationIds: ['PROV-TQ001-Q02-001', 'PROV-TQ001-Q02-002'], active: true,
        assignedBy: me, assignedAt: serverTimestamp(),
      });
      b.set(doc(db, `audit/assign__${aid}`), { actor: me, action: 'assign', target: aid, at: serverTimestamp() });
      return b.commit();
    },
  ],
  [
    'revoke an assignment (batch with audit)',
    (db, me) => {
      const aid = aidOf(QB, USERS.b.uid);
      const b = writeBatch(db);
      b.update(doc(db, `assignments/${aid}`), { active: false });
      b.set(doc(db, `audit/revoke__${aid}`), { actor: me, action: 'revoke', target: aid, at: serverTimestamp() });
      return b.commit();
    },
  ],
  [
    'suspend a user (batch with audit)',
    (db, me) => {
      const target = USERS.b.uid;
      const b = writeBatch(db);
      b.update(doc(db, `users/${target}`), { status: 'suspended', statusRevision: 2 });
      b.set(doc(db, `audit/user__${target}__2`), { actor: me, action: 'user', target, at: serverTimestamp() });
      return b.commit();
    },
  ],
];

describe('[T18] admin rights need both the claim and the operator-set adminRole field', () => {
  for (const [name, run] of adminPaths) {
    it(`[T18][FR-004][ST-A4] ${name}: claim and field allowed; claim only, field only and stale token denied`, async () => {
      await assertSucceeds(run(dbAs(env, 'admin'), USERS.admin.uid));
      await env.clearFirestore();
      await seed(env, {
        questions: [{ qid: QA, n: 3 }, { qid: QB, n: 2 }],
        assignments: [{ qid: QA, uid: USERS.a.uid }, { qid: QB, uid: USERS.b.uid }],
      });
      await createDraft(dbAs(env, 'a'), { uid: USERS.a.uid, qid: QA });
      await createDraft(dbAs(env, 'b'), { uid: USERS.b.uid, qid: QB });
      for (const who of ['staleAdmin', 'roleOnly', 'a'] as Actor[]) {
        await assertFails(run(dbAs(env, who), USERS[who].uid));
      }
    });
  }

  it('[T18][FR-004] immediate revocation: clearing adminRole denies the same, still-valid token on its next request', async () => {
    const db = dbAs(env, 'admin'); // token still carries admin=true throughout
    await assertSucceeds(getDocs(collection(db, 'users')));
    await operatorSetRole(USERS.admin.uid, false);
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, `reviews/${aidOf(QA, USERS.a.uid)}`)));
    // Restoring the field (an operator grant) restores access for a token with the claim.
    await operatorSetRole(USERS.admin.uid, true);
    await assertSucceeds(getDocs(collection(db, 'users')));
  });

  it('[T18][FR-004] a revoked admin keeps their own reviewer rights', async () => {
    await operatorSetRole(USERS.admin.uid, false);
    const db = dbAs(env, 'admin');
    await assertSucceeds(getDoc(doc(db, `users/${USERS.admin.uid}`)));
    await assertSucceeds(getDoc(doc(db, `datasets/${DS}`)));
  });
});

describe('[T18] nobody can write adminRole from a client', () => {
  it('[T18][FR-002] a new user cannot create their account with adminRole', async () => {
    const db = dbAs(env, 'unregistered');
    const base = { email: 'new@example.test', status: 'pending', statusRevision: 0, createdAt: serverTimestamp() };
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, adminRole: true }));
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, adminRole: false }));
    await assertSucceeds(setDoc(doc(db, 'users/rev-new'), base));
  });

  it('[T18][FR-004] an active reviewer cannot grant themselves adminRole, alone or with lastQuestion', async () => {
    const db = dbAs(env, 'a');
    const me = doc(db, `users/${USERS.a.uid}`);
    await assertFails(updateDoc(me, { adminRole: true }));
    await assertFails(updateDoc(me, { adminRole: true, lastQuestion: { datasetVersion: DS, questionId: QA } }));
    await assertFails(setDoc(me, { adminRole: true }, { merge: true }));
  });

  it('[T18][FR-004] a stale-claim admin cannot restore their own adminRole', async () => {
    const db = dbAs(env, 'staleAdmin');
    await assertFails(updateDoc(doc(db, `users/${USERS.staleAdmin.uid}`), { adminRole: true }));
    await assertFails(updateDoc(doc(db, `users/${USERS.staleAdmin.uid}`), { lastQuestion: { datasetVersion: DS, questionId: QA }, adminRole: true }));
  });

  it('[T18][FR-004][FR-046] a full admin cannot grant or remove adminRole for anyone, even inside an audited batch', async () => {
    const db = dbAs(env, 'admin');
    const me = USERS.admin.uid;
    for (const [target, value] of [[USERS.a.uid, true], [USERS.staleAdmin.uid, true], [me, false]] as const) {
      const b = writeBatch(db);
      b.update(doc(db, `users/${target}`), { adminRole: value, statusRevision: 2 });
      b.set(doc(db, `audit/user__${target}__2`), { actor: me, action: 'user', target, at: serverTimestamp() });
      await assertFails(b.commit());
      const c = writeBatch(db);
      c.update(doc(db, `users/${target}`), { status: 'active', adminRole: value, statusRevision: 2 });
      c.set(doc(db, `audit/user__${target}__2`), { actor: me, action: 'user', target, at: serverTimestamp() });
      await assertFails(c.commit());
    }
  });

  it('[T18][FR-004] a role-only user (no claim) cannot use admin status writes to escalate', async () => {
    const db = dbAs(env, 'roleOnly');
    const target = USERS.b.uid;
    const b = writeBatch(db);
    b.update(doc(db, `users/${target}`), { status: 'suspended', statusRevision: 2 });
    b.set(doc(db, `audit/user__${target}__2`), { actor: USERS.roleOnly.uid, action: 'user', target, at: serverTimestamp() });
    await assertFails(b.commit());
  });
});
