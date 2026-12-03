// T14 rule-evaluation headroom. Firestore allows at most 1,000 expressions per
// request; the emulator enforces this (a request is denied once it is exceeded).
// Coverage counts are a different unit, so headroom is measured directly:
// the real rules are padded with P calls of a calibrated one-expression-group
// function, and we find the largest P a maximum-size valid request still passes.
// headroom fraction = P_max(scenario) / P_max(empty calibration rule).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp, type DocumentData, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  aidOf,
  approveAll,
  blankLegacy,
  citationIds,
  dbAs,
  IRAC,
  PROJECT_ID,
  reviewDoc,
  saveDraft,
  seed,
  startEnv,
  submit,
  toStored,
  USERS,
  type LegacyReview,
} from './support/env';

const RULES = readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8');
const uid = USERS.a.uid;
const N = 56;
const MAX_PAD = 120;
let qcount = 0;
const freshQ = () => `TH${String(qcount++).padStart(4, '0')}-Q01`;
const POOL = 200;

function pad(p: number): string {
  if (p === 0) return 'true';
  const groups: string[] = [];
  for (let g = 0; g < p; g += 10) groups.push(`(${Array(Math.min(10, p - g)).fill('padOne(request.resource.data)').join(' && ')})`);
  return groups.join(' && ');
}

function paddedRules(p: number): string {
  const withFn = RULES.replace(
    'match /databases/{database}/documents {',
    `match /databases/{database}/documents {
    function padOne(d) { return d.revision == d.revision; }
    match /calib/{id} { allow create: if ${pad(p)}; }`,
  );
  const out = withFn
    .replace('allow create: if isActive() && createOk();', `allow create: if isActive() && createOk() && ${pad(p)};`)
    .replace('allow update: if isActive() && updateOk();', `allow update: if isActive() && updateOk() && ${pad(p)};`);
  if (out === withFn) throw new Error('padding hooks not found in firestore.rules');
  return out;
}

async function envWith(p: number): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: paddedRules(p), host: '127.0.0.1', port: 8080 },
  });
}

function maxNeedsChanges(qid: string): LegacyReview {
  const cites = citationIds(qid, N);
  const per = Math.floor((60_000 - 400) / N);
  return {
    ...blankLegacy(),
    verdict: 'Needs changes',
    statutesOnly: 'No',
    note: 'n'.repeat(10_000),
    suggestions: Object.fromEntries([...cites.map((c) => [c, 's'.repeat(per)]), ...IRAC.map((k) => [k, 'i'.repeat(100)])]),
    missing: Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, citation: 'c'.repeat(1_000), reason: 'r'.repeat(1_000) })),
  };
}

type Scenario = (db: Firestore, qid: string) => Promise<unknown>;

// Largest padding p in [0, MAX_PAD] for which the scenario still succeeds (binary search).
// Seed an existing draft directly (rules disabled) so setup is not affected by padding.
async function seedDraft(qid: string): Promise<void> {
  await base.withSecurityRulesDisabled(async (c) => {
    const now = Timestamp.now();
    await setDoc(doc(c.firestore() as unknown as Firestore, 'reviews', aidOf(qid, uid)), {
      ...reviewDoc({ uid, qid }, {}),
      createdAt: now,
      updatedAt: now,
    });
  });
}

async function maxPadding(prepare: (qid: string) => Promise<unknown>, run: Scenario): Promise<number> {
  let lo = -1;
  let hi = MAX_PAD + 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    const env = await envWith(mid);
    const db = dbAs(env, 'a');
    const qid = freshQ();
    await prepare(qid);
    let ok = true;
    try {
      await run(db, qid);
    } catch {
      ok = false;
    }
    await env.cleanup();
    if (ok) lo = mid;
    else hi = mid;
  }
  return lo;
}

let base: RulesTestEnvironment;
const rows: Array<{ scenario: string; maxPad: number; headroom: string }> = [];

beforeAll(async () => {
  base = await startEnv();
  await base.clearFirestore();
  await seed(base, {
    questions: Array.from({ length: POOL }, (_, i) => ({ qid: `TH${String(i).padStart(4, '0')}-Q01`, n: N })),
    assignments: Array.from({ length: POOL }, (_, i) => ({ qid: `TH${String(i).padStart(4, '0')}-Q01`, uid })),
  });
}, 300_000);

afterAll(async () => {
  console.log('[T14] rule evaluation headroom (1,000-expression limit, measured by padding):');
  for (const r of rows) console.log(`  ${r.scenario.padEnd(56)} maxPad=${String(r.maxPad).padStart(3)} headroom=${r.headroom}`);
  await base.cleanup();
});

describe('[T14] rule evaluation headroom under the 1,000-expression limit', () => {
  let calib = 0;
  const noPrep = async () => undefined;

  it('[T14][SRS-8] calibration: padding alone on an empty rule', async () => {
    calib = await maxPadding(noPrep, (db) => setDoc(doc(db, 'calib', `c${qcount}`), { revision: 1 }));
    rows.push({ scenario: 'calibration (padding only)', maxPad: calib, headroom: '100%' });
    expect(calib).toBeGreaterThan(50);
    expect(calib).toBeLessThan(MAX_PAD);
  }, 600_000);

  const scenarios: Array<[string, (qid: string) => Promise<unknown>, Scenario]> = [
    ['submit (create path) Approve, 56 labels, max text', noPrep, (db, qid) => submit(db, { uid, qid }, toStored({ ...approveAll(qid, N), note: 'n'.repeat(10_000) }))],
    ['submit (update path) Needs changes, 56 sugg., 20 missing', seedDraft, (db, qid) => submit(db, { uid, qid }, toStored(maxNeedsChanges(qid)), { mode: 'update', revision: 2 })],
    ['draft save, max size', seedDraft, (db, qid) => saveDraft(db, { uid, qid }, 2, toStored(maxNeedsChanges(qid)) as DocumentData)],
  ];

  for (const [name, prep, run] of scenarios) {
    it(`[T14][SRS-8][NFR-11] headroom: ${name}`, async () => {
      const p = await maxPadding(prep, run);
      const frac = calib > 0 ? p / calib : 0;
      rows.push({ scenario: name, maxPad: p, headroom: `${Math.round(frac * 100)}%` });
      // Gate: at least 20% of the per-request budget must remain unused.
      expect(p, `${name}: request must succeed without padding`).toBeGreaterThanOrEqual(0);
      expect(frac, `${name}: headroom`).toBeGreaterThanOrEqual(0.2);
    }, 600_000);
  }
});
