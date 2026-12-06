// T19 workspace contract (Phase 07): guide v1 parity with legacy, validation problem locations,
// the review document schema and the D2 size limits. No emulator needed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as legacy from '../../../application/review.js';
import {
  blankFields,
  bodyOf,
  GUIDE_V1,
  guidePlainText,
  limitProblem,
  REVIEW_LIMITS,
  reviewDocSchema,
  sameBody,
  toStored,
  validation,
  validationProblem,
  type ReviewFields,
} from '../src/index.ts';
import { randomReview, rng } from './random.ts';

const C = ['PROV-A', 'PROV-B', 'PROV-C'].map((id) => ({ id }));
const ok: ReviewFields = {
  verdict: 'Approve',
  statutesOnly: 'Yes',
  note: '',
  labels: { 'PROV-A': 'Essential', 'PROV-B': 'Supporting', 'PROV-C': 'Not needed' },
  suggestions: {},
  missing: [],
};

describe('[T19][FR-014][P10-1] guideline version 1', () => {
  it('equals the legacy guide dialog word for word', () => {
    const html = readFileSync(fileURLToPath(new URL('../../../application/index.html', import.meta.url)), 'utf8');
    const dialog = /<dialog id="guide"[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? '';
    const legacyText = dialog
      .replace(/<button[\s\S]*?<\/button>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    expect(legacyText).toContain('Practice examples');
    expect(guidePlainText(GUIDE_V1)).toBe(legacyText);
    expect(GUIDE_V1.version).toBe('1');
  });
});

describe('[T19][FR-032][P06-7] validation problems point at the offending items', () => {
  it('every rule, valid and invalid, with the items to focus in visual order', () => {
    const cases: Array<[Partial<ReviewFields>, string | null, string[]]> = [
      [{ verdict: '', statutesOnly: '' }, 'VAL-01', ['statutesOnly', 'verdict']],
      [{ verdict: '' }, 'VAL-01', ['verdict']],
      [{ statutesOnly: '' }, 'VAL-01', ['statutesOnly']],
      [{ verdict: 'Needs changes', note: '  ' }, 'VAL-02', ['note']],
      [{ verdict: 'Needs changes', note: '', suggestions: { issue: ' x ' } }, null, []],
      [{ verdict: 'Unsure', note: '', suggestions: { issue: 'only a suggestion' } }, 'VAL-03', ['note']],
      [{ verdict: 'Unsure', note: 'open point' }, null, []],
      [{ labels: { 'PROV-A': 'Essential' } }, 'VAL-04', ['citation:PROV-B', 'citation:PROV-C']],
      [
        { verdict: 'Needs changes', note: 'n', labels: { 'PROV-A': 'Essential' }, suggestions: { 'PROV-B': 'why' } },
        'VAL-04',
        ['citation:PROV-C'],
      ],
      [{ labels: {}, suggestions: { 'PROV-A': 'a', 'PROV-B': 'b', 'PROV-C': 'c' } }, 'VAL-04', ['citation:PROV-A', 'citation:PROV-B', 'citation:PROV-C']],
      [
        { verdict: 'Unsure', note: 'n', missing: [{ id: 'm1', citation: 'x', reason: 'ok' }, { id: 'm2', citation: '', reason: ' ' }] },
        'VAL-05',
        ['missing:m2'],
      ],
      [{ missing: [{ id: 'm1', citation: '', reason: 'complete' }] }, 'VAL-06', ['verdict']],
      [{}, null, []],
    ];
    for (const [patch, rule, fields] of cases) {
      const review = { ...ok, ...patch };
      const p = validationProblem(review, C);
      expect(p?.rule ?? null).toBe(rule);
      expect(p?.fields ?? []).toEqual(fields);
      expect(p?.message ?? '').toBe(legacy.validation(review, C));
    }
  });

  it('[T5] agrees with legacy review.js on 5,000 random reviews, and points at real items', () => {
    const r = rng(1907);
    for (let i = 0; i < 5000; i++) {
      const ids = Array.from({ length: [0, 1, 2, 5, 28][i % 5] as number }, (_, k) => `P${i}-${k}`);
      const review = randomReview(r, ids);
      const cites = ids.map((id) => ({ id }));
      const p = validationProblem(review, cites);
      expect(p?.message ?? '').toBe(legacy.validation(review, cites));
      expect(validation(review, cites)).toBe(p?.message ?? '');
      if (p?.rule === 'VAL-04') for (const f of p.fields) expect(ids).toContain(f.slice('citation:'.length));
      if (p?.rule === 'VAL-05') for (const f of p.fields) expect(review.missing.map((m) => m.id)).toContain(f.slice('missing:'.length));
      if (p) expect(p.fields.length).toBeGreaterThan(0);
    }
  });
});

describe('[T19][ST-D6] review document schema', () => {
  const doc = {
    uid: 'u1',
    datasetVersion: 'v1',
    questionId: 'M001-Q01',
    guidelineVersion: '1',
    state: 'draft',
    revision: 2,
    ...toStored({ ...ok, suggestions: { issue: 'x', rule: '  ' }, missing: [{ id: 'm1', citation: 'c', reason: 'r' }] }),
    createdAt: {},
    updatedAt: {},
    submittedAt: null,
  };

  it('accepts a stored review and recovers its body', () => {
    const parsed = reviewDocSchema.parse(doc);
    expect(sameBody(bodyOf(parsed), toStored({ ...ok, suggestions: { issue: 'x', rule: '  ' }, missing: [{ id: 'm1', citation: 'c', reason: 'r' }] }))).toBe(true);
  });

  it('rejects unknown keys, bad enums, bad revisions and non-string values', () => {
    for (const bad of [
      { ...doc, agentLabel: 'Essential' },
      { ...doc, verdict: 'Reject' },
      { ...doc, labels: { 'PROV-A': 'Crucial' } },
      { ...doc, revision: 0 },
      { ...doc, state: 'withdrawn' },
      { ...doc, suggestions: { issue: 5 } },
    ]) {
      expect(reviewDocSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('sameBody ignores key order and detects any change', () => {
    const a = toStored({ ...ok, suggestions: { issue: 'x', rule: 'y' } });
    const b = { ...a, suggestions: { rule: 'y', issue: 'x' } };
    expect(sameBody(a, b)).toBe(true);
    expect(sameBody(a, { ...a, note: ' ' })).toBe(false);
  });
});

describe('[T19][D2] size limits match the rules', () => {
  it('accepts each limit exactly and explains one unit above it', () => {
    const base = blankFields();
    expect(limitProblem({ ...base, note: 'n'.repeat(REVIEW_LIMITS.note) })).toBe('');
    expect(limitProblem({ ...base, note: 'n'.repeat(REVIEW_LIMITS.note + 1) })).toMatch(/overall note is too long/);
    expect(limitProblem({ ...base, suggestions: { issue: 's'.repeat(REVIEW_LIMITS.suggestionsJoined) } })).toBe('');
    expect(limitProblem({ ...base, suggestions: { issue: 's'.repeat(REVIEW_LIMITS.suggestionsJoined), rule: ' ' } })).toMatch(/suggestions/);
    const entries = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, citation: '', reason: 'r' }));
    expect(limitProblem({ ...base, missing: entries(20) })).toBe('');
    expect(limitProblem({ ...base, missing: entries(21) })).toMatch(/at most 20/);
    expect(limitProblem({ ...base, missing: [{ id: 'm', citation: 'c'.repeat(20_000), reason: 'r'.repeat(20_001) }] })).toMatch(/missing authorities/);
    // A supplementary-plane character counts as 2 units, as in the rules.
    expect(limitProblem({ ...base, note: '𝔸'.repeat(REVIEW_LIMITS.note / 2) })).toBe('');
    expect(limitProblem({ ...base, note: `${'𝔸'.repeat(REVIEW_LIMITS.note / 2)}x` })).not.toBe('');
  });
});
