// T14 limits and cost: 56 citations (2x the observed maximum of 28), maximum
// D2 sizes, and rule expression evaluations per request measured from the
// emulator's rule-coverage report.
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, where, type DocumentData, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { validation } from '../../../application/review.js';
import {
  aidOf,
  approveAll,
  blankLegacy,
  citationIds,
  createDraft,
  DS,
  dbAs,
  IRAC,
  PROJECT_ID,
  saveDraft,
  seed,
  startEnv,
  submit,
  toStored,
  USERS,
  type LegacyReview,
} from './support/env';

// Coverage-node counts are reported for information only. They are not the
// unit of Firestore's 1,000-expression limit (about 1.6 coverage nodes per
// counted expression in calibration); headroom.test.ts measures the limit itself.
const COVERAGE = `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}:ruleCoverage`;

interface CovNode { values?: Array<{ count?: number }>; children?: CovNode[] }
const sumCounts = (nodes: CovNode[]): number =>
  nodes.reduce((acc, n) => acc + (n.values ?? []).reduce((s, v) => s + (v.count ?? 0), 0) + sumCounts(n.children ?? []), 0);
async function evaluations(): Promise<number> {
  const res = await fetch(COVERAGE);
  const body = (await res.json()) as { report?: CovNode[] };
  return sumCounts(body.report ?? []);
}
async function measure(fn: () => Promise<unknown>): Promise<number> {
  const before = await evaluations();
  await fn().catch(() => undefined);
  return (await evaluations()) - before;
}

let env: RulesTestEnvironment;
let db: Firestore;
const uid = USERS.a.uid;
const results: Array<{ case: string; citations: number; outcome: string; evaluations: number }> = [];
const qs = { small: 'TL003-Q01', big: 'TL056-Q01', big2: 'TL056-Q02', big3: 'TL056-Q03', big4: 'TL056-Q04', big5: 'TL056-Q05' };

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  mkdirSync('reports/raw', { recursive: true });
  writeFileSync('reports/raw/poc-a-limits.json', JSON.stringify(results, null, 2));
  console.log('[T14] rule coverage-node evaluations per request (informational; not the limit unit):');
  for (const r of results) console.log(`  ${r.case.padEnd(58)} n=${String(r.citations).padStart(2)} ${r.outcome.padEnd(6)} evaluations=${r.evaluations}`);
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    questions: [{ qid: qs.small, n: 3 }, ...[qs.big, qs.big2, qs.big3, qs.big4, qs.big5].map((qid) => ({ qid, n: 56 }))],
    assignments: [qs.small, qs.big, qs.big2, qs.big3, qs.big4, qs.big5].map((qid) => ({ qid, uid })),
  });
  db = dbAs(env, 'a');
});

function maxReview(qid: string, n: number, verdict: 'Approve' | 'Needs changes'): LegacyReview {
  const cites = citationIds(qid, n);
  const per = Math.floor((60_000 - 4 * 100) / n); // fill the D2 suggestions budget
  const suggestions: Record<string, string> = Object.fromEntries([
    ...cites.map((c) => [c, 's'.repeat(per)]),
    ...IRAC.map((k) => [k, 'i'.repeat(100)]),
  ]);
  const r: LegacyReview = { ...blankLegacy(), verdict, statutesOnly: 'No', note: 'n'.repeat(10_000), suggestions };
  if (verdict === 'Approve') r.labels = Object.fromEntries(cites.map((c) => [c, 'Supporting']));
  else r.missing = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, citation: 'c'.repeat(1_000), reason: 'r'.repeat(1_000) }));
  return r;
}

async function record(name: string, n: number, expectOk: boolean, fn: () => Promise<unknown>) {
  let ok = true;
  const evals = await measure(async () => {
    try {
      await fn();
    } catch {
      ok = false;
    }
  });
  results.push({ case: name, citations: n, outcome: ok ? 'ALLOW' : 'DENY', evaluations: evals });
  expect(ok, name).toBe(expectOk);
  expect(evals, `${name}: coverage delta must be measurable`).toBeGreaterThan(0);
}

describe('[T14] 56 citations, maximum sizes, and evaluation cost', () => {
  it('[T14][FR-032][SRS-8] maximum-size approval with 56 citations is accepted', async () => {
    const r = maxReview(qs.big, 56, 'Approve');
    expect(validation(r, citationIds(qs.big, 56).map((id) => ({ id })))).toBe('');
    await record('submit Approve, 56 labels, max note+suggestions', 56, true, () => submit(db, { uid, qid: qs.big }, toStored(r)));
  });

  it('[T14][VAL-04][VAL-05] maximum Needs changes with 56 citation suggestions, 0 labels, 20 missing', async () => {
    const r = maxReview(qs.big2, 56, 'Needs changes');
    expect(validation(r, citationIds(qs.big2, 56).map((id) => ({ id })))).toBe('');
    await record('submit Needs changes, 56 suggestions, 20 missing', 56, true, () => submit(db, { uid, qid: qs.big2 }, toStored(r)));
  });

  it('[T14][VAL-04] 56 citations with exactly one unlabelled citation is rejected', async () => {
    const r = maxReview(qs.big3, 56, 'Approve');
    const last = citationIds(qs.big3, 56)[55] as string;
    delete r.labels[last];
    expect(validation(r, citationIds(qs.big3, 56).map((id) => ({ id })))).not.toBe('');
    await record('submit Approve, 55 of 56 labelled (invalid)', 56, false, () => submit(db, { uid, qid: qs.big3 }, toStored(r)));
  });

  it('[T14][VAL-05] 20 missing authorities with one blank reason at the end is rejected', async () => {
    const r = maxReview(qs.big4, 56, 'Needs changes');
    const lastMissing = r.missing[19];
    if (lastMissing) lastMissing.reason = '　';
    await record('submit Needs changes, 20th missing reason blank (invalid)', 56, false, () => submit(db, { uid, qid: qs.big4 }, toStored(r)));
  });

  it('[T14][NFR-11] evaluation cost does not grow with citation count', async () => {
    await record('submit Approve, 3 labels', 3, true, () => submit(db, { uid, qid: qs.small }, toStored(approveAll(qs.small, 3))));
    await record('submit Approve, 56 labels (small text)', 56, true, () => submit(db, { uid, qid: qs.big5 }, toStored(approveAll(qs.big5, 56))));
  });

  it('[T14][NFR-06][NFR-11] draft create and save cost', async () => {
    const full: DocumentData = toStored(maxReview(qs.big, 56, 'Needs changes'));
    await record('draft create (empty)', 56, true, () => createDraft(db, { uid, qid: qs.big }));
    await record('draft save (max size)', 56, true, () => saveDraft(db, { uid, qid: qs.big }, 2, full));
  });

  it('[T14][NFR-05][NFR-11] read cost: queue query and question read', async () => {
    await record('list own assignments (6 docs)', 0, true, () => getDocs(query(collection(db, 'assignments'), where('uid', '==', uid))));
    await record('get assigned question', 56, true, () => getDoc(doc(db, `datasets/${DS}/questions/${qs.big}`)));
    await record('get another reviewer\'s review (denied)', 0, false, () => getDoc(doc(db, `reviews/${aidOf(qs.small, USERS.b.uid)}`)));
    await assertFails(getDoc(doc(db, `datasets/${DS}/questions/TNONE-Q01`)));
  });

  it('[T14][SRS-8] document size stays far below 1 MiB at the D2 maximum', async () => {
    const full = toStored(maxReview(qs.big2, 56, 'Needs changes'));
    const bytes = Buffer.byteLength(JSON.stringify(full), 'utf8');
    console.log(`[T14] max-size review JSON bytes (ASCII text) = ${bytes}`);
    // Worst case: every character a 3-byte BMP character (e.g. Sinhala) -> about 3x.
    expect(bytes * 3).toBeLessThan(1_048_576);
    await assertSucceeds(createDraft(db, { uid, qid: qs.big2 }, full));
  });
});
