// T16 statute corpus access, ADR-005 Firestore fallback (FR-021 to FR-023, NFR-02).
// Synthetic instrument and section documents; the real corpus is covered in scripts/test/dataset.test.ts.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { DS, dbAs, seed, startEnv, type Actor } from './support/env';

let env: RulesTestEnvironment;
const ACT = `datasets/${DS}/instruments/9-1999`;
const SECTION = `${ACT}/sections/s1`;

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, { questions: [{ qid: 'TQ001-Q01', n: 1 }], assignments: [] });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, ACT), { id: '9-1999', title: 'Synthetic Act', contents: [{ id: '9-1999/s1', number: '1', heading: 'Short title.' }] });
    await setDoc(doc(db, SECTION), { id: '9-1999/s1', number: '1', heading: 'Short title.', body: 'Synthetic text.', events: [], linked: [] });
  });
});

describe('[T16] statute corpus (Firestore fallback)', () => {
  for (const who of ['a', 'b', 'admin'] as const) {
    it(`[T16][FR-021] ${who}: an active user can open an instrument and a section without an assignment`, async () => {
      const db = dbAs(env, who);
      await assertSucceeds(getDoc(doc(db, ACT)));
      await assertSucceeds(getDoc(doc(db, SECTION)));
    });
  }

  const denied: Array<Actor | 'anon' | 'unregistered'> = ['anon', 'unregistered', 'pending', 'suspended', 'suspendedAdmin'];
  for (const who of denied) {
    it(`[T16][FR-003][FR-004] ${who}: cannot read the corpus`, async () => {
      const db = dbAs(env, who);
      await assertFails(getDoc(doc(db, ACT)));
      await assertFails(getDoc(doc(db, SECTION)));
    });
  }

  for (const who of ['a', 'admin'] as const) {
    it(`[T16][NFR-11][FR-045] ${who}: cannot list or change the corpus`, async () => {
      const db = dbAs(env, who);
      await assertFails(getDocs(collection(db, `datasets/${DS}/instruments`)));
      await assertFails(getDocs(collection(db, `${ACT}/sections`)));
      await assertFails(setDoc(doc(db, `${ACT}/sections/s2`), { body: 'inserted' }));
      await assertFails(updateDoc(doc(db, SECTION), { body: 'changed' }));
      await assertFails(deleteDoc(doc(db, ACT)));
    });
  }
});
