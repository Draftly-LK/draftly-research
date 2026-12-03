// T1 access and roles, T2 isolation, T3 blinding, research-record immutability.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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
      { qid: QA, uid: USERS.pending.uid },
      { qid: QA, uid: USERS.suspended.uid },
    ],
  });
});

describe('[T1] access and roles', () => {
  const nonActive: Array<Actor | 'anon' | 'unregistered'> = ['anon', 'unregistered', 'pending', 'suspended', 'suspendedAdmin'];

  for (const who of nonActive) {
    it(`[T1][FR-001][FR-003] ${who}: cannot read dataset, question, assignments or reviews`, async () => {
      const db = dbAs(env, who);
      await assertFails(getDoc(doc(db, `datasets/${DS}`)));
      await assertFails(getDoc(doc(db, `datasets/${DS}/questions/${QA}`)));
      await assertFails(getDoc(doc(db, `assignments/${aidOf(QA, USERS.a.uid)}`)));
      await assertFails(getDocs(query(collection(db, 'reviews'), where('uid', '==', USERS.a.uid))));
      await assertFails(getDocs(collection(db, 'users')));
    });
  }

  it('[T1][FR-003] pending and suspended users with an assignment still cannot read the question or write a review', async () => {
    for (const who of ['pending', 'suspended'] as const) {
      const db = dbAs(env, who);
      await assertFails(getDoc(doc(db, `datasets/${DS}/questions/${QA}`)));
      await assertFails(createDraft(db, { uid: USERS[who].uid, qid: QA }));
    }
  });

  it('[T1][FR-002][FR-003] a new user may create only their own pending account with their token email', async () => {
    const db = dbAs(env, 'unregistered');
    const base = { email: 'new@example.test', status: 'pending', statusRevision: 0, createdAt: serverTimestamp() };
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, status: 'active' }));
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, email: 'someone-else@example.test' }));
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, reviewerId: 'R01' }));
    await assertFails(setDoc(doc(db, 'users/rev-new'), { ...base, role: 'admin' }));
    await assertFails(setDoc(doc(db, 'users/someone-else'), base));
    await assertSucceeds(setDoc(doc(db, 'users/rev-new'), base));
    await assertSucceeds(getDoc(doc(db, 'users/rev-new')));
  });

  it('[T1][FR-004] privilege escalation: reviewer cannot change own status, reviewer ID, revision or add fields', async () => {
    const db = dbAs(env, 'pending');
    const me = doc(db, `users/${USERS.pending.uid}`);
    await assertFails(updateDoc(me, { status: 'active' }));
    await assertFails(updateDoc(me, { status: 'active', statusRevision: 2 }));
    await assertFails(updateDoc(me, { reviewerId: 'R99' }));
    await assertFails(updateDoc(me, { admin: true }));
    const active = dbAs(env, 'a');
    await assertFails(updateDoc(doc(active, `users/${USERS.a.uid}`), { status: 'suspended', lastQuestion: { datasetVersion: DS, questionId: QA } }));
    await assertSucceeds(updateDoc(doc(active, `users/${USERS.a.uid}`), { lastQuestion: { datasetVersion: DS, questionId: QA } }));
    await assertFails(updateDoc(doc(active, `users/${USERS.a.uid}`), { lastQuestion: { datasetVersion: DS, questionId: 5 } }));
  });

  it('[T1][FR-004][FR-040] privilege escalation: reviewer cannot assign themselves a question', async () => {
    const db = dbAs(env, 'a');
    const aid = aidOf(QB, USERS.a.uid);
    const batch = writeBatch(db);
    batch.set(doc(db, `assignments/${aid}`), {
      uid: USERS.a.uid, datasetVersion: DS, questionId: QB, guidelineVersion: '1',
      citationIds: ['PROV-TQ001-Q02-001', 'PROV-TQ001-Q02-002'], active: true,
      assignedBy: USERS.a.uid, assignedAt: serverTimestamp(),
    });
    batch.set(doc(db, `audit/assign__${aid}`), { actor: USERS.a.uid, action: 'assign', target: aid, at: serverTimestamp() });
    await assertFails(batch.commit());
  });

  it('[T1][FR-004][FR-046] admin approves a pending user only with an audit event in the same batch', async () => {
    const db = dbAs(env, 'admin');
    const target = USERS.pending.uid;
    await assertFails(updateDoc(doc(db, `users/${target}`), { status: 'active', statusRevision: 2 }));
    const ok = writeBatch(db);
    ok.update(doc(db, `users/${target}`), { status: 'active', statusRevision: 2 });
    ok.set(doc(db, `audit/user__${target}__2`), { actor: USERS.admin.uid, action: 'user', target, at: serverTimestamp() });
    await assertSucceeds(ok.commit());
    // reviewerId, once set, is immutable even for admins
    const bad = writeBatch(db);
    bad.update(doc(db, `users/${target}`), { reviewerId: 'R-NEW', statusRevision: 3 });
    bad.set(doc(db, `audit/user__${target}__3`), { actor: USERS.admin.uid, action: 'user', target, at: serverTimestamp() });
    await assertFails(bad.commit());
  });

  it('[T1][FR-004] a suspended admin (claim still present) has no admin rights', async () => {
    const db = dbAs(env, 'suspendedAdmin');
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, `reviews/${aidOf(QA, USERS.a.uid)}`)));
  });

  it('[T1][FR-040][FR-046] admin assignment requires matching citation IDs, an active dataset and user, and an audit event', async () => {
    const db = dbAs(env, 'admin');
    const aid = aidOf(QB, USERS.a.uid);
    const good = {
      uid: USERS.a.uid, datasetVersion: DS, questionId: QB, guidelineVersion: '1',
      citationIds: ['PROV-TQ001-Q02-001', 'PROV-TQ001-Q02-002'], active: true,
      assignedBy: USERS.admin.uid, assignedAt: serverTimestamp(),
    };
    const audit = { actor: USERS.admin.uid, action: 'assign', target: aid, at: serverTimestamp() };
    const attempt = async (data: object, withAudit = true, id = aid) => {
      const b = writeBatch(db);
      b.set(doc(db, `assignments/${id}`), data);
      if (withAudit) b.set(doc(db, `audit/assign__${id}`), { ...audit, target: id });
      return b.commit();
    };
    await assertFails(attempt(good, false));
    await assertFails(attempt({ ...good, citationIds: ['PROV-TQ001-Q02-001'] }));
    await assertFails(attempt({ ...good, citationIds: ['PROV-TQ001-Q02-001', 'PROV-XX'] }));
    await assertFails(attempt({ ...good, uid: USERS.pending.uid }, true, aidOf(QB, USERS.pending.uid)));
    await assertFails(attempt(good, true, aidOf(QA, USERS.a.uid) + 'x'));
    await assertSucceeds(attempt(good));
    // duplicate assignment key is rejected (FR-040)
    await assertFails(attempt(good));
  });

  it('[T1][FR-046] audit events cannot be read by reviewers, edited or deleted', async () => {
    const adminDb = dbAs(env, 'admin');
    const aid = aidOf(QA, USERS.a.uid);
    const b = writeBatch(adminDb);
    b.update(doc(adminDb, `assignments/${aid}`), { active: false });
    b.set(doc(adminDb, `audit/revoke__${aid}`), { actor: USERS.admin.uid, action: 'revoke', target: aid, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(adminDb, `audit/revoke__${aid}`)));
    await assertFails(updateDoc(doc(adminDb, `audit/revoke__${aid}`), { action: 'assign' }));
    await assertFails(deleteDoc(doc(adminDb, `audit/revoke__${aid}`)));
    await assertFails(getDoc(doc(dbAs(env, 'a'), `audit/revoke__${aid}`)));
    // forged event with no matching action
    await assertFails(setDoc(doc(adminDb, 'audit/assign__forged'), { actor: USERS.admin.uid, action: 'assign', target: 'forged', at: serverTimestamp() }));
  });
});

describe('[T2] isolation', () => {
  it('[T2][FR-010] reviewer reads own assignment and question; never another reviewer\'s', async () => {
    const db = dbAs(env, 'a');
    await assertSucceeds(getDoc(doc(db, `assignments/${aidOf(QA, USERS.a.uid)}`)));
    await assertSucceeds(getDoc(doc(db, `datasets/${DS}/questions/${QA}`)));
    await assertFails(getDoc(doc(db, `assignments/${aidOf(QB, USERS.b.uid)}`)));
    await assertFails(getDoc(doc(db, `datasets/${DS}/questions/${QB}`)));
  });

  it('[T2][FR-010] list queries must be scoped to the caller', async () => {
    const db = dbAs(env, 'a');
    await assertSucceeds(getDocs(query(collection(db, 'assignments'), where('uid', '==', USERS.a.uid))));
    await assertFails(getDocs(collection(db, 'assignments')));
    await assertFails(getDocs(query(collection(db, 'assignments'), where('uid', '==', USERS.b.uid))));
    await assertFails(getDocs(collection(db, 'reviews')));
    await assertFails(getDocs(collection(db, `datasets/${DS}/questions`)));
  });

  it('[T2][FR-010][FR-035] reviewer cannot read or write another reviewer\'s review', async () => {
    await createDraft(dbAs(env, 'b'), { uid: USERS.b.uid, qid: QB });
    const db = dbAs(env, 'a');
    await assertFails(getDoc(doc(db, `reviews/${aidOf(QB, USERS.b.uid)}`)));
    await assertFails(updateDoc(doc(db, `reviews/${aidOf(QB, USERS.b.uid)}`), { note: 'x', revision: 2, updatedAt: serverTimestamp() }));
    // writing a review under B's assignment id while claiming to be A
    await assertFails(createDraft(db, { uid: USERS.a.uid, qid: QB }));
  });

  it('[T2][FR-016] assignment bypass: no review without an assignment, none on a revoked one', async () => {
    const db = dbAs(env, 'a');
    await assertFails(createDraft(db, { uid: USERS.a.uid, qid: QB }));
    await assertFails(createDraft(db, { uid: USERS.a.uid, qid: 'TQ999-Q01' }));
    const adminDb = dbAs(env, 'admin');
    const aid = aidOf(QA, USERS.a.uid);
    const b = writeBatch(adminDb);
    b.update(doc(adminDb, `assignments/${aid}`), { active: false });
    b.set(doc(adminDb, `audit/revoke__${aid}`), { actor: USERS.admin.uid, action: 'revoke', target: aid, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertFails(createDraft(db, { uid: USERS.a.uid, qid: QA }));
    await assertFails(getDoc(doc(db, `datasets/${DS}/questions/${QA}`)));
  });

  it('[T2][FR-041] admin can read progress data; reviewers cannot query other users', async () => {
    await createDraft(dbAs(env, 'a'), { uid: USERS.a.uid, qid: QA });
    await assertSucceeds(getDocs(collection(dbAs(env, 'admin'), 'reviews')));
    await assertSucceeds(getDocs(collection(dbAs(env, 'admin'), 'assignments')));
    await assertFails(getDocs(collection(dbAs(env, 'a'), 'users')));
  });
});

describe('[T3] blinding and research records', () => {
  const everyone: Array<Actor | 'anon'> = ['anon', 'pending', 'a', 'b', 'admin'];
  for (const who of everyone) {
    it(`[T3][FR-025][FR-037] ${who}: agent notes cannot be read or listed`, async () => {
      const db = dbAs(env, who);
      await assertFails(getDoc(doc(db, `datasets/${DS}/agentNotes/${QA}`)));
      await assertFails(getDocs(collection(db, `datasets/${DS}/agentNotes`)));
    });
  }

  it('[T3][FR-025] agent notes cannot be read even after the reviewer submits', async () => {
    const { submit, approveAll, toStored } = await import('./support/env');
    const db = dbAs(env, 'a');
    await assertSucceeds(submit(db, { uid: USERS.a.uid, qid: QA }, toStored(approveAll(QA, 3))));
    await assertFails(getDoc(doc(db, `datasets/${DS}/agentNotes/${QA}`)));
  });

  for (const who of ['a', 'admin'] as const) {
    it(`[T3][FR-044][FR-045] ${who}: frozen datasets, questions and agent notes are immutable from clients`, async () => {
      const db = dbAs(env, who);
      await assertFails(setDoc(doc(db, `datasets/${DS}`), { state: 'retired' }));
      await assertFails(updateDoc(doc(db, `datasets/${DS}/questions/${QA}`), { question: 'changed' }));
      await assertFails(deleteDoc(doc(db, `datasets/${DS}/questions/${QA}`)));
      await assertFails(setDoc(doc(db, `datasets/${DS}/agentNotes/${QA}`), { blocker: 'x' }));
      await assertFails(setDoc(doc(db, 'datasets/new-ds'), { state: 'active' }));
      await assertFails(deleteDoc(doc(db, `users/${USERS.a.uid}`)));
    });
  }
});
