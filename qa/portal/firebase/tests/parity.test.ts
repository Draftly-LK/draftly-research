// T5 parity: randomized, seeded fixtures run through the legacy validator
// (qa/application/review.js, imported read-only) and through real Firestore
// writes. Accept/reject must agree for every fixture.
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { labels as LEGACY_LABELS, validation, verdicts as LEGACY_VERDICTS } from '../../../application/review.js';
import { validation as contractValidation } from '@draftly-portal/contract';
import {
  citationIds,
  createDraft,
  dbAs,
  IRAC,
  seed,
  startEnv,
  submit,
  toStored,
  USERS,
  type LegacyReview,
} from './support/env';

const SEED = 20261204;
const COUNT = 1000;
const CITATION_COUNTS = [0, 1, 2, 3, 5, 28, 56];
const TEXT_POOL = ['', ' ', ' ', '﻿', ' ', '\t\n', '　 ', '\u0085', '​', 'x', ' ok ', 'Δ', ' a ', 'සිංහල'];

// mulberry32: small deterministic PRNG so failures are reproducible.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Fixture { qid: string; n: number; review: LegacyReview; viaDraft: boolean }

function generate(): Fixture[] {
  const r = rng(SEED);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
  const text = () => Array.from({ length: Math.floor(r() * 3) }, () => pick(TEXT_POOL)).join('');
  return Array.from({ length: COUNT }, (_, i) => {
    const n = pick(CITATION_COUNTS);
    const qid = `TP${String(i).padStart(4, '0')}-Q01`;
    const cites = citationIds(qid, n);
    const labelP = r() < 0.5 ? 1 : 0.8;
    const review: LegacyReview = {
      verdict: pick([...LEGACY_VERDICTS, '']),
      statutesOnly: pick(['Yes', 'No', 'Unsure', '']),
      note: text(),
      labels: Object.fromEntries(cites.filter(() => r() < labelP).map((c) => [c, pick(LEGACY_LABELS)])),
      suggestions: Object.fromEntries([...cites, ...IRAC].filter(() => r() < 0.25).map((k) => [k, text()])),
      missing: Array.from({ length: pick([0, 0, 0, 1, 2, 20]) }, (_, j) => ({ id: `m${j}`, citation: text(), reason: text() })),
    };
    return { qid, n, review, viaDraft: r() < 0.5 };
  });
}

let env: RulesTestEnvironment;
let db: Firestore;
const uid = USERS.a.uid;
const fixtures = generate();

beforeAll(async () => {
  env = await startEnv();
  await env.clearFirestore();
  await seed(env, {
    questions: fixtures.map((f) => ({ qid: f.qid, n: f.n })),
    assignments: fixtures.map((f) => ({ qid: f.qid, uid })),
  });
  db = dbAs(env, 'a');
}, 300_000);
afterAll(async () => {
  await env.cleanup();
});

describe('[T5] parity: legacy review.js vs contract validation() vs Firestore rules', () => {
  it(`[T5][FR-032][NFR-09][VAL-01..06] ${COUNT} seeded fixtures (seed ${SEED}) agree`, async () => {
    const mismatches: string[] = [];
    let legacyValid = 0;
    const byN = new Map<number, { valid: number; invalid: number }>();
    for (const f of fixtures) {
      const cites = citationIds(f.qid, f.n).map((id) => ({ id }));
      const legacyMsg = validation(f.review, cites);
      const legacyOk = legacyMsg === '';
      const contractMsg = contractValidation(f.review, cites);
      if (contractMsg !== legacyMsg) mismatches.push(`${f.qid}: contract message ${JSON.stringify(contractMsg)} != legacy ${JSON.stringify(legacyMsg)}`);
      if (legacyOk) legacyValid++;
      const stat = byN.get(f.n) ?? { valid: 0, invalid: 0 };
      stat[legacyOk ? 'valid' : 'invalid']++;
      byN.set(f.n, stat);

      const meta = { uid, qid: f.qid };
      const stored = toStored(f.review);
      if (f.viaDraft) {
        // Drafts are incomplete by definition; every structurally valid draft must be accepted.
        try {
          await createDraft(db, meta, stored);
        } catch (e) {
          mismatches.push(`${f.qid}: draft rejected (${String(e)})`);
          continue;
        }
      }
      let rulesOk = true;
      try {
        await submit(db, meta, stored, f.viaDraft ? { mode: 'update', revision: 2 } : {});
      } catch {
        rulesOk = false;
      }
      if (rulesOk !== legacyOk) {
        mismatches.push(`${f.qid} n=${f.n} legacy=${legacyOk ? 'valid' : JSON.stringify(legacyMsg)} rules=${rulesOk} review=${JSON.stringify(f.review)}`);
      }
    }
    console.log(`[T5] fixtures=${COUNT} legacyValid=${legacyValid} legacyInvalid=${COUNT - legacyValid} mismatches=${mismatches.length}`);
    console.log(`[T5] by citation count: ${JSON.stringify(Object.fromEntries([...byN].sort((a, b) => a[0] - b[0])))}`);
    expect(legacyValid).toBeGreaterThan(100);
    expect(COUNT - legacyValid).toBeGreaterThan(100);
    expect(mismatches, mismatches.slice(0, 5).join('\n')).toEqual([]);
  }, 600_000);
});
