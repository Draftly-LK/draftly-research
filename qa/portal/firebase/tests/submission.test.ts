// T8 atomic/idempotent submission with audit, T9 immutability after submission,
// T10 optimistic concurrency, T11 version binding.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  aidOf,
  approveAll,
  createDraft,
  DS2,
  dbAs,
  saveDraft,
  seed,
  startEnv,
  submit,
  toStored,
  USERS,
} from './support/env';

let env: RulesTestEnvironment;
let db: Firestore;
const uid = USERS.a.uid;
const Q = 'TS001-Q01';
const N = 4;
const meta = { uid, qid: Q };
const aid = aidOf(Q, uid);
const valid = () => toStored(approveAll(Q, N));

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    questions: [{ qid: Q, n: N }, { qid: Q, n: N, ds: DS2 }],
    assignments: [{ qid: Q, uid }, { qid: Q, uid: USERS.b.uid }],
  });
  db = dbAs(env, 'a');
});

async function read(path: string): Promise<Record<string, unknown> | null> {
  let out: Record<string, unknown> | null = null;
  await env.withSecurityRulesDisabled(async (c) => {
    const s = await getDoc(doc(c.firestore() as unknown as Firestore, path));
    out = s.exists() ? (s.data() as Record<string, unknown>) : null;
  });
  return out;
}

describe('[T8] atomic, idempotent submission with audit', () => {
  it('[T8][FR-034][FR-046] draft -> submitted with audit in one batch; server time recorded', async () => {
    await assertSucceeds(createDraft(db, meta));
    await assertSucceeds(submit(db, meta, valid(), { mode: 'update', revision: 2 }));
    const r = await read(`reviews/${aid}`);
    const a = await read(`audit/submit__${aid}`);
    expect(r?.state).toBe('submitted');
    expect(r?.submittedAt).toBeInstanceOf(Timestamp);
    expect(a?.action).toBe('submit');
    expect((a?.at as Timestamp).isEqual(r?.submittedAt as Timestamp)).toBe(true);
  });

  it('[T8][FR-034] assigned -> submitted directly (no prior draft) is allowed', async () => {
    await assertSucceeds(submit(db, meta, valid()));
  });

  it('[T8][FR-046] submission without the audit event is rejected and nothing is written', async () => {
    await assertSucceeds(createDraft(db, meta));
    await assertFails(submit(db, meta, valid(), { mode: 'update', revision: 2, withAudit: false }));
    expect((await read(`reviews/${aid}`))?.state).toBe('draft');
  });

  it('[T8][FR-046] audit event without a submission is rejected (no partial write)', async () => {
    await assertSucceeds(createDraft(db, meta));
    await assertFails(setDoc(doc(db, `audit/submit__${aid}`), { actor: uid, action: 'submit', target: aid, at: serverTimestamp() }));
    expect(await read(`audit/submit__${aid}`)).toBeNull();
  });

  it('[T8][FR-034][NFR-04] an invalid submission leaves neither review state change nor audit', async () => {
    await assertSucceeds(createDraft(db, meta));
    const bad = { ...valid(), labels: {} };
    await assertFails(submit(db, meta, bad, { mode: 'update', revision: 2 }));
    expect((await read(`reviews/${aid}`))?.state).toBe('draft');
    expect(await read(`audit/submit__${aid}`)).toBeNull();
  });

  it('[T8][FR-034] retrying a submit after success is rejected; the stored submission is unchanged', async () => {
    await assertSucceeds(createDraft(db, meta));
    await assertSucceeds(submit(db, meta, valid(), { mode: 'update', revision: 2 }));
    const before = await read(`reviews/${aid}`);
    await assertFails(submit(db, meta, valid(), { mode: 'update', revision: 3 }));
    await assertFails(submit(db, meta, valid(), { mode: 'create' }));
    expect(await read(`reviews/${aid}`)).toEqual(before);
  });

  it('[T8][FR-034] two concurrent submits from two tabs: exactly one succeeds', async () => {
    await assertSucceeds(createDraft(db, meta));
    const tab2 = dbAs(env, 'a');
    const results = await Promise.allSettled([
      submit(db, meta, valid(), { mode: 'update', revision: 2 }),
      submit(tab2, meta, valid(), { mode: 'update', revision: 2 }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await read(`reviews/${aid}`))?.revision).toBe(2);
  });

  it('[T8][FR-034] client-supplied timestamps are rejected', async () => {
    const fake = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));
    const batch = writeBatch(db);
    batch.set(doc(db, `reviews/${aid}`), {
      uid, datasetVersion: 'demo-ds-1', questionId: Q, guidelineVersion: '1', state: 'submitted', revision: 1,
      ...valid(), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), submittedAt: fake,
    });
    batch.set(doc(db, `audit/submit__${aid}`), { actor: uid, action: 'submit', target: aid, at: serverTimestamp() });
    await assertFails(batch.commit());
    await assertFails(setDoc(doc(db, `reviews/${aid}`), { ...(await import('./support/env')).reviewDoc(meta, {}), createdAt: fake }));
  });

  it('[T8][FR-046] the audit actor and target cannot be forged', async () => {
    await assertFails(submit(db, meta, valid(), { auditOverrides: { actor: USERS.b.uid } }));
    await assertFails(submit(db, meta, valid(), { auditOverrides: { extra: 'x' } }));
  });

  it('[T8][FR-035] reviewer B cannot submit, or create an audit event, for reviewer A', async () => {
    const dbB = dbAs(env, 'b');
    await assertFails(submit(dbB, meta, valid()));
  });
});

describe('[T9] submitted reviews are immutable', () => {
  beforeEach(async () => {
    await assertSucceeds(submit(db, meta, valid()));
  });

  it('[T9][FR-035] owner cannot edit, roll back, or delete a submitted review', async () => {
    const ref = doc(db, `reviews/${aid}`);
    await assertFails(updateDoc(ref, { note: 'late edit', revision: 2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { state: 'draft', submittedAt: null, revision: 2, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(ref, (await import('./support/env')).reviewDoc(meta, valid())));
  });

  it('[T9][FR-035] admin cannot edit or delete a submitted review', async () => {
    const adminDb = dbAs(env, 'admin');
    const ref = doc(adminDb, `reviews/${aid}`);
    await assertSucceeds(getDoc(ref));
    await assertFails(updateDoc(ref, { verdict: 'Unsure', revision: 2, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(ref));
  });

  it('[T9][FR-035][FR-046] the submit audit event cannot be deleted or rewritten', async () => {
    await assertFails(deleteDoc(doc(db, `audit/submit__${aid}`)));
    await assertFails(deleteDoc(doc(dbAs(env, 'admin'), `audit/submit__${aid}`)));
    await assertFails(updateDoc(doc(dbAs(env, 'admin'), `audit/submit__${aid}`), { actor: 'x' }));
  });

  it('[T9][SRS-6] revoking the assignment keeps the submitted review', async () => {
    const adminDb = dbAs(env, 'admin');
    const b = writeBatch(adminDb);
    b.update(doc(adminDb, `assignments/${aid}`), { active: false });
    b.set(doc(adminDb, `audit/revoke__${aid}`), { actor: USERS.admin.uid, action: 'revoke', target: aid, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    expect((await read(`reviews/${aid}`))?.state).toBe('submitted');
    await assertFails(deleteDoc(doc(adminDb, `assignments/${aid}`)));
  });
});

describe('[T10] optimistic concurrency on drafts', () => {
  it('[T10][FR-036] stale revision is rejected; the latest acknowledged state survives', async () => {
    await assertSucceeds(createDraft(db, meta));
    const tab2 = dbAs(env, 'a');
    await assertSucceeds(saveDraft(db, meta, 2, { note: 'tab one' }));
    await assertFails(saveDraft(tab2, meta, 2, { note: 'tab two (stale)' }));
    expect((await read(`reviews/${aid}`))?.note).toBe('tab one');
    await assertSucceeds(saveDraft(tab2, meta, 3, { note: 'tab two after reload' }));
  });

  it('[T10][FR-036] revision must advance by exactly one', async () => {
    await assertSucceeds(createDraft(db, meta));
    await assertFails(saveDraft(db, meta, 1, { note: 'x' }));
    await assertFails(saveDraft(db, meta, 3, { note: 'x' }));
    await assertFails(createDraft(db, meta)); // re-create over an existing draft
  });

  it('[T10][FR-036] concurrent draft saves with the same base: exactly one wins', async () => {
    await assertSucceeds(createDraft(db, meta));
    const tab2 = dbAs(env, 'a');
    const results = await Promise.allSettled([
      saveDraft(db, meta, 2, { note: 'one' }),
      saveDraft(tab2, meta, 2, { note: 'two' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('[T10][FR-035] immutable identity fields cannot change on a draft update', async () => {
    await assertSucceeds(createDraft(db, meta));
    const ref = doc(db, `reviews/${aid}`);
    for (const f of [{ uid: USERS.b.uid }, { questionId: 'TS999-Q01' }, { datasetVersion: DS2 }, { guidelineVersion: '9' }, { createdAt: serverTimestamp() }]) {
      await assertFails(updateDoc(ref, { ...f, revision: 2, updatedAt: serverTimestamp() }));
    }
    await assertSucceeds(updateDoc(ref, { note: 'ok', revision: 2, updatedAt: serverTimestamp() }));
  });
});

describe('[T11] version binding', () => {
  it('[T11][FR-034][FR-045] review must carry the assignment dataset and guideline version', async () => {
    await assertFails(createDraft(db, { ...meta, guidelineVersion: '2' }));
    // a review keyed for dataset 2 has no assignment
    await assertFails(createDraft(db, { ...meta, ds: DS2 }));
    await assertSucceeds(createDraft(db, meta));
  });

  it('[T11][FR-034] writes stop once the assignment is revoked', async () => {
    await assertSucceeds(createDraft(db, meta));
    const adminDb = dbAs(env, 'admin');
    const b = writeBatch(adminDb);
    b.update(doc(adminDb, `assignments/${aid}`), { active: false });
    b.set(doc(adminDb, `audit/revoke__${aid}`), { actor: USERS.admin.uid, action: 'revoke', target: aid, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertFails(saveDraft(db, meta, 2, { note: 'after revoke' }));
    await assertFails(submit(db, meta, valid(), { mode: 'update', revision: 2 }));
    expect((await read(`reviews/${aid}`))?.state).toBe('draft');
  });

  it('[T11][FR-004] writes stop once the reviewer is suspended', async () => {
    await assertSucceeds(createDraft(db, meta));
    const adminDb = dbAs(env, 'admin');
    const b = writeBatch(adminDb);
    b.update(doc(adminDb, `users/${uid}`), { status: 'suspended', statusRevision: 2 });
    b.set(doc(adminDb, `audit/user__${uid}__2`), { actor: USERS.admin.uid, action: 'user', target: uid, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertFails(saveDraft(db, meta, 2, { note: 'after suspension' }));
    await assertFails(getDoc(doc(db, `reviews/${aid}`)));
  });
});
