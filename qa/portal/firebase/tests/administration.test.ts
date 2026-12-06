// T19 administration (Phase 08): account changes, the reviewer ID registry, audit detail and
// integrity, concurrent admin actions, and what reviewers can never reach. Synthetic data only.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { aidOf, approveAll, citationIds, dbAs, DS, reviewerIdOf, seed, startEnv, submit, toStored, USERS } from './support/env';

let env: RulesTestEnvironment;
const QA = 'TQ101-Q01';
const QB = 'TQ101-Q02';
const ADMIN = USERS.admin.uid;
// Accounts without a pseudonym yet (created by first sign-in, so no reviewerId).
const FRESH = ['rev-fresh-1', 'rev-fresh-2'];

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
    assignments: [{ qid: QA, uid: USERS.a.uid }],
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    for (const uid of FRESH) {
      await setDoc(doc(db, `users/${uid}`), { email: `${uid}@example.test`, status: 'pending', statusRevision: 0, createdAt: serverTimestamp() });
    }
  });
});

interface Change {
  target: string;
  to: 'active' | 'suspended' | 'pending';
  revision: number;
  reviewerId?: string;
  claim?: string | false;
  detail?: DocumentData | false;
}

/** The batch the portal writes for an account change (P13, F6). */
function change(db: Firestore, c: Change) {
  const b = writeBatch(db);
  b.update(doc(db, `users/${c.target}`), {
    status: c.to,
    statusRevision: c.revision,
    ...(c.reviewerId ? { reviewerId: c.reviewerId } : {}),
  });
  const claim = c.claim ?? c.reviewerId;
  if (claim) b.set(doc(db, `reviewerIds/${claim}`), { uid: c.target });
  b.set(doc(db, `audit/user__${c.target}__${c.revision}`), {
    actor: ADMIN,
    action: 'user',
    target: c.target,
    at: serverTimestamp(),
    ...(c.detail ? { detail: c.detail } : {}),
  });
  return b.commit();
}

const approve = (db: Firestore, target: string, reviewerId: string, extra: Partial<Change> = {}) =>
  change(db, { target, to: 'active', revision: 1, reviewerId, detail: { from: 'pending', to: 'active' }, ...extra });

async function stored(path: string): Promise<DocumentData | undefined> {
  let data: DocumentData | undefined;
  await env.withSecurityRulesDisabled(async (ctx) => {
    data = (await getDoc(doc(ctx.firestore() as unknown as Firestore, path))).data();
  });
  return data;
}

describe('[T19][FR-004][FR-046] approval with a pseudonym from the registry', () => {
  it('approves a new account with its reviewer ID claim and an audited detail in one batch', async () => {
    const db = dbAs(env, 'admin');
    await assertSucceeds(approve(db, FRESH[0]!, 'R08'));
    expect(await stored(`users/${FRESH[0]}`)).toMatchObject({ status: 'active', reviewerId: 'R08', statusRevision: 1 });
    expect(await stored('reviewerIds/R08')).toEqual({ uid: FRESH[0] });
    expect(await stored(`audit/user__${FRESH[0]}__1`)).toMatchObject({ actor: ADMIN, action: 'user', detail: { from: 'pending', to: 'active' } });
  });

  it('refuses a new reviewer ID without its registry claim, or with a claim for another account', async () => {
    const db = dbAs(env, 'admin');
    await assertFails(approve(db, FRESH[0]!, 'R08', { claim: false }));
    const b = writeBatch(db);
    b.update(doc(db, `users/${FRESH[0]}`), { status: 'active', statusRevision: 1, reviewerId: 'R08' });
    b.set(doc(db, 'reviewerIds/R08'), { uid: FRESH[1] });
    b.set(doc(db, `audit/user__${FRESH[0]}__1`), { actor: ADMIN, action: 'user', target: FRESH[0], at: serverTimestamp() });
    await assertFails(b.commit());
  });

  it('refuses a pseudonym that is already claimed, even by an account whose ID predates the change', async () => {
    const db = dbAs(env, 'admin');
    await assertFails(approve(db, FRESH[0]!, reviewerIdOf(USERS.a.uid)));
  });

  it('two concurrent approvals with the same pseudonym: exactly one succeeds', async () => {
    const results = await Promise.allSettled([
      approve(dbAs(env, 'admin'), FRESH[0]!, 'R20'),
      approve(dbAs(env, 'admin'), FRESH[1]!, 'R20'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const owner = (await stored('reviewerIds/R20'))?.uid as string;
    expect(FRESH).toContain(owner);
    expect((await stored(`users/${owner}`))?.reviewerId).toBe('R20');
    const other = FRESH.find((u) => u !== owner) as string;
    expect(await stored(`users/${other}`)).toMatchObject({ status: 'pending', statusRevision: 0 });
    expect(await stored(`audit/user__${other}__1`)).toBeUndefined();
  });

  it('an account cannot become active without a pseudonym', async () => {
    const db = dbAs(env, 'admin');
    await assertFails(change(db, { target: FRESH[0]!, to: 'active', revision: 1 }));
  });

  it('nobody can claim, re-point or release a registry entry outside an approval', async () => {
    const admin = dbAs(env, 'admin');
    const a = reviewerIdOf(USERS.a.uid);
    await assertFails(setDoc(doc(admin, 'reviewerIds/R50'), { uid: FRESH[0] }));
    await assertFails(setDoc(doc(admin, `reviewerIds/${a}`), { uid: FRESH[0] }));
    await assertFails(updateDoc(doc(admin, `reviewerIds/${a}`), { uid: FRESH[0] }));
    await assertFails(deleteDoc(doc(admin, `reviewerIds/${a}`)));
    // A claim for an account that already has a pseudonym (a second one) is refused.
    await assertFails(setDoc(doc(admin, 'reviewerIds/R51'), { uid: USERS.a.uid }));
    const reviewer = dbAs(env, 'a');
    await assertFails(getDoc(doc(reviewer, `reviewerIds/${a}`)));
    await assertFails(getDocs(collection(reviewer, 'reviewerIds')));
    await assertFails(setDoc(doc(reviewer, 'reviewerIds/R52'), { uid: USERS.a.uid }));
    await assertSucceeds(getDocs(collection(admin, 'reviewerIds')));
  });
});

describe('[T19][FR-004][S1] no self-service and no change to operator-managed admin accounts', () => {
  it('an admin cannot change their own account', async () => {
    const db = dbAs(env, 'admin');
    await assertFails(change(db, { target: ADMIN, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'test' } }));
  });

  it('an admin cannot suspend or reactivate an account that holds adminRole', async () => {
    const db = dbAs(env, 'admin');
    // roleOnly holds adminRole (without the claim); suspendedAdmin holds it and is suspended.
    await assertFails(change(db, { target: USERS.roleOnly.uid, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'x' } }));
    await assertFails(change(db, { target: USERS.suspendedAdmin.uid, to: 'active', revision: 2, detail: { from: 'suspended', to: 'active' } }));
  });

  it('[T20] an account replaced by the operator relink is never changed again; its successor is approved as usual', async () => {
    const old = USERS.suspended.uid;
    const rid = reviewerIdOf(old);
    // State after `relink` (Admin SDK): the registry names the new account, which carries the same
    // pseudonym and is pending; the old account is marked relinkedTo.
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      await updateDoc(doc(db, `users/${old}`), { relinkedTo: FRESH[0] });
      await updateDoc(doc(db, `users/${FRESH[0]}`), { reviewerId: rid });
      await setDoc(doc(db, `reviewerIds/${rid}`), { uid: FRESH[0] });
    });
    const db = dbAs(env, 'admin');
    const revision = Number((await stored(`users/${old}`))?.statusRevision) + 1;
    await assertFails(change(db, { target: old, to: 'active', revision, detail: { from: 'suspended', to: 'active' } }));
    await assertSucceeds(change(db, { target: FRESH[0]!, to: 'active', revision: 1, detail: { from: 'pending', to: 'active' } }));
    expect(await stored(`users/${FRESH[0]}`)).toMatchObject({ status: 'active', reviewerId: rid });
  });

  it('status must really change, and only to active or suspended', async () => {
    const db = dbAs(env, 'admin');
    await assertFails(change(db, { target: USERS.a.uid, to: 'active', revision: 2 }));
    await assertFails(change(db, { target: USERS.a.uid, to: 'pending', revision: 2 }));
    await assertSucceeds(change(db, { target: USERS.a.uid, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'Conflict of interest' } }));
    await assertSucceeds(change(db, { target: USERS.a.uid, to: 'active', revision: 3, detail: { from: 'suspended', to: 'active' } }));
  });
});

describe('[T19][FR-046] audit detail must describe the change it records', () => {
  const suspendA = (detail: DocumentData) => change(dbAs(env, 'admin'), { target: USERS.a.uid, to: 'suspended', revision: 2, detail });

  it('a suspension needs a non-blank reason of at most 500 characters', async () => {
    await assertFails(suspendA({ from: 'active', to: 'suspended' }));
    await assertFails(suspendA({ from: 'active', to: 'suspended', reason: '  \n' }));
    await assertFails(suspendA({ from: 'active', to: 'suspended', reason: 'r'.repeat(501) }));
    await assertSucceeds(suspendA({ from: 'active', to: 'suspended', reason: 'r'.repeat(500) }));
  });

  it('from and to must match the account before and after the batch', async () => {
    await assertFails(suspendA({ from: 'pending', to: 'suspended', reason: 'x' }));
    await assertFails(suspendA({ from: 'active', to: 'active', reason: 'x' }));
    await assertFails(suspendA({ from: 'active', to: 'suspended', reason: 'x', extra: 1 }));
  });

  it('only account changes may carry a detail', async () => {
    const db = dbAs(env, 'admin');
    const aid = aidOf(QB, USERS.b.uid);
    const b = writeBatch(db);
    b.set(doc(db, `assignments/${aid}`), {
      uid: USERS.b.uid, datasetVersion: DS, questionId: QB, guidelineVersion: '1', citationIds: citationIds(QB, 2),
      active: true, assignedBy: ADMIN, assignedAt: serverTimestamp(),
    });
    b.set(doc(db, `audit/assign__${aid}`), { actor: ADMIN, action: 'assign', target: aid, at: serverTimestamp(), detail: { from: 'x', to: 'y' } });
    await assertFails(b.commit());
  });
});

describe('[T19][FR-046] audit records are append-only and cannot be forged', () => {
  it('nobody can edit or delete an audit event, including the admin who wrote it', async () => {
    const db = dbAs(env, 'admin');
    await assertSucceeds(change(db, { target: USERS.a.uid, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'x' } }));
    const event = doc(db, `audit/user__${USERS.a.uid}__2`);
    await assertFails(updateDoc(event, { actor: USERS.b.uid }));
    await assertFails(updateDoc(event, { detail: { from: 'active', to: 'suspended', reason: 'changed' } }));
    await assertFails(deleteDoc(event));
    await assertFails(setDoc(event, { actor: ADMIN, action: 'user', target: USERS.a.uid, at: serverTimestamp() }));
  });

  it('an event needs the change it describes, the caller as actor and server time', async () => {
    const db = dbAs(env, 'admin');
    const target = USERS.b.uid;
    await assertFails(setDoc(doc(db, `audit/user__${target}__2`), { actor: ADMIN, action: 'user', target, at: serverTimestamp() }));
    const forged = writeBatch(db);
    forged.update(doc(db, `users/${target}`), { status: 'suspended', statusRevision: 2 });
    forged.set(doc(db, `audit/user__${target}__2`), { actor: USERS.a.uid, action: 'user', target, at: serverTimestamp() });
    await assertFails(forged.commit());
    const early = writeBatch(db);
    early.update(doc(db, `users/${target}`), { status: 'suspended', statusRevision: 2 });
    early.set(doc(db, `audit/user__${target}__2`), { actor: ADMIN, action: 'user', target, at: new Date(0) });
    await assertFails(early.commit());
  });

  it('two admins acting on the same account revision: the second write is refused', async () => {
    const target = USERS.b.uid;
    const results = await Promise.allSettled([
      change(dbAs(env, 'admin'), { target, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'first' } }),
      change(dbAs(env, 'admin'), { target, to: 'suspended', revision: 2, detail: { from: 'active', to: 'suspended', reason: 'second' } }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await stored(`users/${target}`))?.statusRevision).toBe(2);
    // A write based on the stale revision fails after the first one landed.
    await assertFails(change(dbAs(env, 'admin'), { target, to: 'active', revision: 2, detail: { from: 'suspended', to: 'active' } }));
  });
});

describe('[T19][FR-040] concurrent and repeated assignment actions', () => {
  const assign = (db: Firestore, qid: string, uid: string, n: number) => {
    const aid = aidOf(qid, uid);
    const b = writeBatch(db);
    b.set(doc(db, `assignments/${aid}`), {
      uid, datasetVersion: DS, questionId: qid, guidelineVersion: '1', citationIds: citationIds(qid, n),
      active: true, assignedBy: ADMIN, assignedAt: serverTimestamp(),
    });
    b.set(doc(db, `audit/assign__${aid}`), { actor: ADMIN, action: 'assign', target: aid, at: serverTimestamp() });
    return b.commit();
  };
  const revoke = (db: Firestore, aid: string) => {
    const b = writeBatch(db);
    b.update(doc(db, `assignments/${aid}`), { active: false });
    b.set(doc(db, `audit/revoke__${aid}`), { actor: ADMIN, action: 'revoke', target: aid, at: serverTimestamp() });
    return b.commit();
  };

  it('the same assignment created twice at once: exactly one succeeds, and one audit event exists', async () => {
    const results = await Promise.allSettled([assign(dbAs(env, 'admin'), QB, USERS.b.uid, 2), assign(dbAs(env, 'admin'), QB, USERS.b.uid, 2)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await stored(`audit/assign__${aidOf(QB, USERS.b.uid)}`)).toMatchObject({ action: 'assign' });
  });

  it('[Phase 09] an assignment may carry its question\'s matter and order, but only the true values', async () => {
    const db = dbAs(env, 'admin');
    const make = (extra: DocumentData) => {
      const aid = aidOf(QB, USERS.b.uid);
      const b = writeBatch(db);
      b.set(doc(db, `assignments/${aid}`), {
        uid: USERS.b.uid, datasetVersion: DS, questionId: QB, guidelineVersion: '1', citationIds: citationIds(QB, 2),
        active: true, assignedBy: ADMIN, assignedAt: serverTimestamp(), ...extra,
      });
      b.set(doc(db, `audit/assign__${aid}`), { actor: ADMIN, action: 'assign', target: aid, at: serverTimestamp() });
      return b.commit();
    };
    const q = await stored(`datasets/${DS}/questions/${QB}`);
    await assertFails(make({ matter: 'TM999', order: q?.order }));
    await assertFails(make({ matter: q?.matter, order: Number(q?.order) + 1 }));
    await assertFails(make({ matter: q?.matter, order: q?.order, extra: 1 }));
    await assertSucceeds(make({ matter: q?.matter, order: q?.order }));
    expect(await stored(`assignments/${aidOf(QB, USERS.b.uid)}`)).toMatchObject({ matter: q?.matter, order: q?.order });
  });

  it('revoking twice fails the second time; a revoked assignment cannot be re-created (LQ-07)', async () => {
    const aid = aidOf(QA, USERS.a.uid);
    await assertSucceeds(revoke(dbAs(env, 'admin'), aid));
    await assertFails(revoke(dbAs(env, 'admin'), aid));
    await assertFails(assign(dbAs(env, 'admin'), QA, USERS.a.uid, 3));
    expect((await stored(`assignments/${aid}`))?.active).toBe(false);
  });

  it('revocation keeps the review, and nobody (admins included) can change a submitted review', async () => {
    await submit(dbAs(env, 'a'), { uid: USERS.a.uid, qid: QA }, toStored(approveAll(QA, 3)));
    const aid = aidOf(QA, USERS.a.uid);
    await assertSucceeds(revoke(dbAs(env, 'admin'), aid));
    expect((await stored(`reviews/${aid}`))?.state).toBe('submitted');
    const admin = dbAs(env, 'admin');
    await assertFails(updateDoc(doc(admin, `reviews/${aid}`), { note: 'edited by admin' }));
    await assertFails(deleteDoc(doc(admin, `reviews/${aid}`)));
  });

  it('assignment needs an active reviewer: a pending or suspended account cannot be assigned', async () => {
    await assertFails(assign(dbAs(env, 'admin'), QB, USERS.pending.uid, 2));
    await assertFails(assign(dbAs(env, 'admin'), QB, USERS.suspended.uid, 2));
  });
});

describe('[T19][FR-041][FR-025] admin aggregates and restricted data', () => {
  it('admins can count; reviewers cannot count or list beyond their own documents', async () => {
    const admin = dbAs(env, 'admin');
    const all = await getCountFromServer(query(collection(admin, 'assignments'), where('datasetVersion', '==', DS)));
    expect(all.data().count).toBe(1);
    await assertSucceeds(getCountFromServer(query(collection(admin, 'users'), where('status', '==', 'pending'))));
    await assertSucceeds(getDocs(collection(admin, 'audit')));
    const reviewer = dbAs(env, 'a');
    await assertFails(getCountFromServer(query(collection(reviewer, 'assignments'), where('datasetVersion', '==', DS))));
    await assertFails(getCountFromServer(query(collection(reviewer, 'users'), where('status', '==', 'pending'))));
    await assertFails(getDocs(collection(reviewer, 'audit')));
    await assertSucceeds(getCountFromServer(query(collection(reviewer, 'assignments'), where('uid', '==', USERS.a.uid))));
  });

  it('admins cannot read agent notes or change frozen research data', async () => {
    const admin = dbAs(env, 'admin');
    await assertFails(getDoc(doc(admin, `datasets/${DS}/agentNotes/${QA}`)));
    await assertFails(getDocs(collection(admin, `datasets/${DS}/agentNotes`)));
    await assertFails(updateDoc(doc(admin, `datasets/${DS}`), { state: 'retired' }));
    await assertFails(updateDoc(doc(admin, `datasets/${DS}/questions/${QA}`), { question: 'changed' }));
    await assertSucceeds(getDocs(collection(admin, 'datasets')));
  });

  it('a revoked admin (adminRole cleared) loses aggregates on the next request', async () => {
    const admin = dbAs(env, 'admin');
    await assertSucceeds(getCountFromServer(collection(admin, 'reviews')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, `users/${ADMIN}`), { adminRole: false });
    });
    await assertFails(getCountFromServer(collection(admin, 'reviews')));
    await assertFails(getDocs(collection(admin, 'audit')));
  });
});
