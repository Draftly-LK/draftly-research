// T4 VAL-01..06 negatives (with positive controls), T6 whitespace and Unicode,
// T7 structure, types and D2 size boundaries. Every request is a real
// Firestore write against the emulator.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { DocumentData, Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { validation } from '../../../application/review.js';
import {
  approveAll,
  blankLegacy,
  citationIds,
  createDraft,
  dbAs,
  seed,
  startEnv,
  submit,
  toStored,
  USERS,
  type LegacyReview,
} from './support/env';

let env: RulesTestEnvironment;
let db: Firestore;
const uid = USERS.a.uid;
const N = 3;
let counter = 0;

// Each attempt uses a fresh question so a successful write never blocks the next one.
const POOL = 160;
const qids = Array.from({ length: POOL }, (_, i) => `TV${String(i).padStart(3, '0')}-Q01`);
const nextQ = () => {
  const q = qids[counter++ % POOL];
  if (!q) throw new Error('pool');
  return q;
};

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  counter = 0;
  await seed(env, {
    questions: [...qids.map((qid) => ({ qid, n: N })), { qid: 'TZ000-Q01', n: 0 }],
    assignments: [...qids.map((qid) => ({ qid, uid })), { qid: 'TZ000-Q01', uid }],
  });
  db = dbAs(env, 'a');
});

// Build a review against the generic citation ids C1..C3, rebased per question.
function rebase(r: LegacyReview, qid: string): LegacyReview {
  const map = (k: string) => (k.startsWith('C') ? `PROV-${qid}-${k.slice(1).padStart(3, '0')}` : k);
  const remap = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [map(k), v]));
  return { ...r, labels: remap(r.labels), suggestions: remap(r.suggestions) };
}

async function trySubmit(r: LegacyReview, qid = nextQ()) {
  return submit(db, { uid, qid }, toStored(rebase(r, qid)));
}

// Assert the legacy validator and the rules agree, and that the expected outcome holds.
async function expectOutcome(r: LegacyReview, valid: boolean) {
  const qid = nextQ();
  const rr = rebase(r, qid);
  const legacyOk = validation(rr, citationIds(qid, N).map((id) => ({ id }))) === '';
  expect(legacyOk, 'legacy validator disagrees with the test expectation').toBe(valid);
  if (valid) await assertSucceeds(trySubmit(r, qid));
  else await assertFails(trySubmit(r, qid));
}

const labelled: Record<string, string> = { C1: 'Essential', C2: 'Supporting', C3: 'Not needed' };
const base = (o: Partial<LegacyReview>): LegacyReview => ({ ...blankLegacy(), ...o });

describe('[T4] VAL-01..VAL-06 with positive controls', () => {
  it('[T4][VAL-01][FR-032] verdict and statutesOnly required and enumerated', async () => {
    await expectOutcome(base({ verdict: 'Approve', statutesOnly: 'Yes', labels: labelled }), true);
    await expectOutcome(base({ verdict: '', statutesOnly: 'Yes', labels: labelled }), false);
    await expectOutcome(base({ verdict: 'Approve', statutesOnly: '', labels: labelled }), false);
    // Not producible by the legacy UI; the new boundary enforces the enum (SRS 5.2).
    await assertFails(trySubmit(base({ verdict: 'approve', statutesOnly: 'Yes', labels: labelled })));
    await assertFails(trySubmit(base({ verdict: 'Approve', statutesOnly: 'yes', labels: labelled })));
  });

  it('[T4][VAL-02][FR-032] Needs changes needs a non-blank note or any non-blank suggestion', async () => {
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: 'Fix rule' }), true);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, suggestions: { rule: 'cite s.5' } }), true);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: '  \n\t', suggestions: { rule: '   ' } }), false);
  });

  it('[T4][VAL-03][FR-032] Unsure needs a non-blank note; a suggestion alone is not enough', async () => {
    await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'Unsure', labels: labelled, note: 'Date unclear' }), true);
    await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'Unsure', labels: labelled, suggestions: { issue: 'x', C1: 'y' } }), false);
  });

  it('[T4][VAL-04][FR-032] each citation needs a label, or (not Approve) its own non-blank suggestion', async () => {
    const partial = { C1: 'Essential', C2: 'Supporting' };
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: partial, suggestions: { C3: 'unclear role' } }), true);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: partial, note: 'n' }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: partial, suggestions: { C3: '   ' }, note: 'n' }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: partial, suggestions: { C2: 'wrong citation' }, note: 'n' }), false);
    // Approve with a note beside the unlabelled citation is still invalid
    await expectOutcome(base({ verdict: 'Approve', statutesOnly: 'Yes', labels: partial, suggestions: { C3: 'unclear' } }), false);
    await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'No', labels: {}, note: 'n', suggestions: { C1: 'a', C2: 'b', C3: 'c' } }), true);
  });

  it('[T4][VAL-05][FR-032] every missing authority needs a non-blank reason; citation may be blank', async () => {
    const m = (reason: string, citation = '') => ({ id: `m-${reason.length}-${citation.length}`, citation, reason });
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: 'n', missing: [m('Supports step 2')] }), true);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: 'n', missing: [m('')] }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: 'n', missing: [{ id: 'm1', citation: 'Act s.2', reason: 'ok' }, { id: 'm2', citation: 'x', reason: '　' }] }), false);
  });

  it('[T4][VAL-06][FR-032] Approve cannot carry any missing authority', async () => {
    await expectOutcome(base({ verdict: 'Approve', statutesOnly: 'Yes', labels: labelled, missing: [{ id: 'm1', citation: 'Act s.9', reason: 'complete reason' }] }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'Yes', labels: labelled, note: 'n', missing: [{ id: 'm1', citation: 'Act s.9', reason: 'complete reason' }] }), true);
  });

  it('[T4][VAL-04][FR-032] zero-citation question: Approve with no labels is valid', async () => {
    const qid = 'TZ000-Q01';
    expect(validation(base({ verdict: 'Approve', statutesOnly: 'Yes' }), [])).toBe('');
    await assertSucceeds(submit(db, { uid, qid }, toStored(base({ verdict: 'Approve', statutesOnly: 'Yes' }))));
  });

  it('[T4][LQ-03] Approve with statutesOnly No is allowed (no invented legal condition)', async () => {
    await expectOutcome(base({ verdict: 'Approve', statutesOnly: 'No', labels: labelled }), true);
  });
});

describe('[T6] whitespace and Unicode parity with JavaScript trim()', () => {
  const jsWhitespace: Array<[string, string]> = [
    ['space', ' '], ['tab', '\t'], ['LF', '\n'], ['CR', '\r'], ['VT', '\u000b'], ['FF', '\u000c'],
    ['NBSP', ' '], ['ZWNBSP/BOM', '﻿'], ['ogham', ' '], ['en quad', ' '], ['hair', ' '],
    ['LS', ' '], ['PS', ' '], ['NNBSP', ' '], ['MMSP', ' '], ['ideographic', '　'],
  ];
  const notWhitespace: Array<[string, string]> = [['NEL U+0085', '\u0085'], ['ZWSP U+200B', '​'], ['MVS U+180E', '᠎'], ['ZWJ U+200D', '‍']];

  it('[T6][VAL-03] whitespace-only notes are blank for every JS whitespace code point', async () => {
    for (const [, ch] of jsWhitespace) {
      await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'No', labels: labelled, note: ch.repeat(3) }), false);
    }
  });

  it('[T6][VAL-03] code points JS trim() keeps count as content', async () => {
    for (const [, ch] of notWhitespace) {
      await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'No', labels: labelled, note: ch }), true);
    }
  });

  it('[T6][VAL-02][VAL-05] mixed whitespace in suggestions and missing reasons', async () => {
    const mixed = '  \t ﻿　 ';
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, suggestions: { issue: mixed } }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, note: 'n', missing: [{ id: 'm1', citation: '', reason: mixed }] }), false);
    await expectOutcome(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled, suggestions: { issue: `${mixed}ශ්‍රී ලංකා${mixed}` } }), true);
  });

  it('[T6][FR-030] Sinhala, Tamil, emoji and RTL text round-trip as review content', async () => {
    await expectOutcome(base({ verdict: 'Unsure', statutesOnly: 'No', labels: labelled, note: 'සිංහල தமிழ் 𝐀 😀 العربية' }), true);
  });

  it('[T6][FR-032] direct attack: whitespace-only text placed in the non-blank suggestions map is rejected', async () => {
    const qid = nextQ();
    const stored = toStored(rebase(base({ verdict: 'Needs changes', statutesOnly: 'No', labels: labelled }), qid));
    await assertFails(submit(db, { uid, qid }, { ...stored, suggestions: { issue: ' ' } }));
    await assertFails(createDraft(db, { uid, qid }, { suggestions: { issue: '　' } }));
    // and non-blank text placed in blankSuggestions is rejected
    await assertFails(createDraft(db, { uid, qid }, { blankSuggestions: { issue: ' x ' } }));
    await assertSucceeds(createDraft(db, { uid, qid }, { blankSuggestions: { issue: '   ' } }));
  });
});

describe('[T7] structure, types and D2 size boundaries', () => {
  const cid = (qid: string, i: number) => citationIds(qid, N)[i - 1] as string;

  async function draftWith(fields: DocumentData, valid: boolean) {
    const qid = nextQ();
    const f = typeof fields === 'function' ? (fields as (q: string) => DocumentData)(qid) : fields;
    if (valid) await assertSucceeds(createDraft(db, { uid, qid }, f));
    else await assertFails(createDraft(db, { uid, qid }, f));
  }
  const withQ = (fn: (qid: string) => DocumentData) => fn as unknown as DocumentData;

  it('[T7][FR-032] drafts may be incomplete but stay structurally valid', async () => {
    await draftWith({}, true);
    await draftWith({ missingOrder: ['m1'], missingReasons: { m1: '' }, missingCitations: { m1: '' } }, true);
  });

  it('[T7][FR-032] unexpected top-level fields and missing required fields are rejected', async () => {
    await draftWith({ extra: 1 }, false);
    await draftWith({ score: 5 }, false);
    const qid = nextQ();
    const { reviewDoc } = await import('./support/env');
    const { doc, setDoc } = await import('firebase/firestore');
    const d = reviewDoc({ uid, qid }, {});
    delete d.blankSuggestions;
    await assertFails(setDoc(doc(db, 'reviews', `demo-ds-1__${qid}__${uid}`), d));
  });

  it('[T7][FR-032] unknown citation IDs and invalid label values are rejected', async () => {
    await draftWith(withQ((q) => ({ labels: { [cid(q, 1)]: 'Essential' } })), true);
    await draftWith({ labels: { 'PROV-UNKNOWN-001': 'Essential' } }, false);
    await draftWith(withQ((q) => ({ labels: { [cid(q, 1)]: 'Critical' } })), false);
    await draftWith(withQ((q) => ({ labels: { [cid(q, 1)]: 1 } })), false);
    await draftWith(withQ((q) => ({ suggestions: { [cid(q, 2)]: 'ok' } })), true);
    await draftWith({ suggestions: { 'PROV-UNKNOWN-001': 'x' } }, false);
    await draftWith({ suggestions: { claims: 'x' } }, false);
    // citation id from another question in the same matter family
    await draftWith({ labels: { 'PROV-TV999-Q01-001': 'Essential' } }, false);
  });

  it('[T7][FR-032] invalid field types are rejected', async () => {
    const bad: DocumentData[] = [
      { note: 5 }, { note: null }, { verdict: 1 }, { labels: [] }, { labels: 'x' },
      { suggestions: { issue: 5 } }, { suggestions: { issue: null } }, { suggestions: { issue: true } },
      { blankSuggestions: { issue: 0 } }, { missingOrder: 'm1' }, { missingOrder: [1], missingReasons: { 1: 'r' }, missingCitations: { 1: '' } },
      { missingOrder: ['m1'], missingReasons: { m1: 5 }, missingCitations: { m1: '' } },
      { missingOrder: ['m1'], missingReasons: { m1: 'r' }, missingCitations: { m1: null } },
      { revision: 1.5 }, { revision: '1' }, { state: 'approved' },
    ];
    for (const f of bad) await draftWith(f, false);
  });

  it('[T7][FR-032] malformed nested data is rejected', async () => {
    const bad: DocumentData[] = [
      { suggestions: { issue: { text: 'x' } } },
      { suggestions: { issue: ['x'] } },
      { labels: { x: { y: 'Essential' } } },
      { missingOrder: ['m1'], missingReasons: { m1: { reason: 'r' } }, missingCitations: { m1: '' } },
      { missingOrder: ['m1'], missingReasons: { m1: ['r'] }, missingCitations: { m1: '' } },
      { missingOrder: [{ id: 'm1' }], missingReasons: {}, missingCitations: {} },
      // Nested arrays are refused by Firestore itself before rules run, so they are not tested here.
    ];
    for (const f of bad) await draftWith(f, false);
  });

  it('[T7][FR-031] missing-authority ordering and ID integrity', async () => {
    const ok = { missingOrder: ['m1', 'm2'], missingReasons: { m1: 'a', m2: 'b' }, missingCitations: { m1: '', m2: 'x' } };
    await draftWith(ok, true);
    await draftWith({ ...ok, missingOrder: ['m1', 'm1'] }, false);
    await draftWith({ ...ok, missingOrder: ['m1'] }, false);
    await draftWith({ ...ok, missingCitations: { m1: '' } }, false);
    await draftWith({ ...ok, missingReasons: { m1: 'a', m2: 'b', m3: 'c' } }, false);
    await draftWith({ missingOrder: ['bad id!'], missingReasons: { 'bad id!': 'a' }, missingCitations: { 'bad id!': '' } }, false);
  });

  it('[T7][FR-032] delimiter characters U+001E/U+001F inside text are rejected', async () => {
    await draftWith({ suggestions: { issue: 'a\u001fb' } }, false);
    await draftWith({ missingOrder: ['m1'], missingReasons: { m1: 'a\u001eb' }, missingCitations: { m1: '' } }, false);
  });

  // D2: note <= 10,000; suggestions joined <= 60,000; missing <= 20;
  // reasons + citations joined <= 40,000. Units are UTF-16 code units, which is
  // what Firestore rules String.size() counts (verified) and what JS .length counts.
  it('[T7][D2] note length boundary 10,000 / 10,001 UTF-16 units', async () => {
    await draftWith({ note: 'x'.repeat(10_000) }, true);
    await draftWith({ note: 'x'.repeat(10_001) }, false);
    await draftWith({ note: '𝐀'.repeat(5_000) }, true);
    await draftWith({ note: '𝐀'.repeat(5_000) + 'x' }, false);
  });

  it('[T7][D2] suggestions joined length boundary 60,000 / 60,001', async () => {
    await draftWith({ suggestions: { issue: 'a'.repeat(30_000), rule: 'b'.repeat(30_000) } }, true);
    await draftWith({ suggestions: { issue: 'a'.repeat(30_000), rule: 'b'.repeat(30_001) } }, false);
    await draftWith({ suggestions: { issue: 'a'.repeat(59_999) }, blankSuggestions: { rule: '  ' } }, false);
  });

  it('[T7][D2] missing authorities count boundary 20 / 21', async () => {
    const mk = (n: number) => {
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      return { missingOrder: ids, missingReasons: Object.fromEntries(ids.map((i) => [i, 'r'])), missingCitations: Object.fromEntries(ids.map((i) => [i, ''])) };
    };
    await draftWith(mk(20), true);
    await draftWith(mk(21), false);
  });

  it('[T7][D2] reasons + citations joined length boundary 40,000 / 40,001', async () => {
    const f = (r: number, c: number) => ({ missingOrder: ['m1'], missingReasons: { m1: 'r'.repeat(r) }, missingCitations: { m1: 'c'.repeat(c) } });
    await draftWith(f(20_000, 20_000), true);
    await draftWith(f(20_000, 20_001), false);
  });
});

describe('[T4] baseline controls', () => {
  it('[T4][FR-032] a fully labelled approval for 3 citations is accepted (control for every denial above)', async () => {
    const qid = nextQ();
    await assertSucceeds(submit(db, { uid, qid }, toStored(approveAll(qid, N))));
  });
});
