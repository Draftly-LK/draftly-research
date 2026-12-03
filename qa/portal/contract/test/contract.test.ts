// T12 (unit level): contract parity with legacy review.js, storage round trips,
// deterministic ordering (D9), CSV formula protection. No emulator needed.
import { describe, expect, it } from 'vitest';
import * as legacy from '../../../application/review.js';
import {
  exportV1,
  fromStored,
  IRAC_KEYS,
  isoMillis,
  isoNanos,
  orderKeys,
  toCsv,
  toStored,
  validation,
  type ExportSource,
  type ReviewFields,
  type V1Export,
} from '../src/index.ts';
import { makeText, randomReview, rng, sortedJson } from './random.ts';

const cites = (q: string, n: number) => Array.from({ length: n }, (_, i) => `PROV-${q}-${String(i + 1).padStart(3, '0')}`);

describe('[T12] storage round trip (Firestore representation <-> legacy fields)', () => {
  it('[T12][FR-030][FR-042][D4] 3,000 random reviews survive toStored -> fromStored without loss', () => {
    const r = rng(1201);
    for (let i = 0; i < 3000; i++) {
      const C = cites(`Q${i}`, [0, 1, 3, 28, 56][i % 5] as number);
      const review = randomReview(r, C);
      const back = fromStored(toStored(review), C);
      expect(sortedJson(back)).toBe(sortedJson(review));
      // missing authorities keep their exact order
      expect(back.missing.map((m) => m.id)).toEqual(review.missing.map((m) => m.id));
    }
  });

  it('[T12][D4] blank and whitespace-only suggestions are kept verbatim, separate from non-blank ones', () => {
    const stored = toStored({ verdict: '', statutesOnly: '', note: '', labels: {}, suggestions: { issue: '', rule: '   ', application: 'x' }, missing: [] });
    expect(stored.suggestions).toEqual({ application: 'x' });
    expect(stored.blankSuggestions).toEqual({ issue: '', rule: '   ' });
    expect(fromStored(stored, []).suggestions).toEqual({ issue: '', rule: '   ', application: 'x' });
  });

  it('[T12][FR-042] a v1 export review converts back to the identical stored body', () => {
    const r = rng(1202);
    for (let i = 0; i < 500; i++) {
      const C = cites(`R${i}`, 5);
      const stored = toStored(randomReview(r, C));
      const again = toStored(fromStored(stored, C));
      expect(sortedJson(again)).toBe(sortedJson(stored));
    }
  });

  it('[T12][FR-042] inconsistent stored data is refused rather than exported wrongly', () => {
    const base = toStored({ verdict: '', statutesOnly: '', note: '', labels: {}, suggestions: {}, missing: [{ id: 'm1', citation: '', reason: 'r' }] });
    expect(() => fromStored({ ...base, missingReasons: {} }, [])).toThrow();
    expect(() => fromStored({ ...base, suggestions: { issue: 'a' }, blankSuggestions: { issue: '' } }, [])).toThrow();
    expect(() => fromStored({ ...base, missingCitations: { m1: '', m2: '' } }, [])).toThrow();
  });
});

describe('[T12][D9] deterministic ordering', () => {
  it('[T12][D9][NFR-14] labels and suggestions are ordered by citation order, then IRAC, whatever the insertion order', () => {
    const C = ['PROV-Z-003', 'PROV-A-001', 'PROV-M-002'];
    const keys = ['conclusion', 'PROV-M-002', 'issue', 'PROV-Z-003', 'PROV-A-001', 'rule'];
    expect(orderKeys(keys, C)).toEqual(['PROV-Z-003', 'PROV-A-001', 'PROV-M-002', 'issue', 'rule', 'conclusion']);
    const r = rng(1203);
    for (let i = 0; i < 200; i++) {
      const CC = cites(`O${i}`, 12);
      const a = randomReview(r, CC);
      const reversed: ReviewFields = { ...a, labels: Object.fromEntries(Object.entries(a.labels).reverse()), suggestions: Object.fromEntries(Object.entries(a.suggestions).reverse()) };
      expect(JSON.stringify(fromStored(toStored(reversed), CC))).toBe(JSON.stringify(fromStored(toStored(a), CC)));
    }
    expect([...IRAC_KEYS]).toEqual(['issue', 'rule', 'application', 'conclusion']);
  });
});

describe('[T12] CSV and export parity with legacy review.js', () => {
  function randomExport(r: () => number, n: number): V1Export {
    return {
      schemaVersion: 1,
      reviewerId: makeText(r, 2) || 'R01',
      corpusFingerprint: 'f'.repeat(64),
      draftVersion: '=draft',
      guidelineVersion: '1',
      reviews: Array.from({ length: n }, (_, i) => {
        const C = cites(`C${i}`, 6);
        return { questionId: `Q${i}`, matterId: makeText(r, 1) || 'M1', ...randomReview(r, C), updatedAt: '2026-12-04T00:00:00.000Z', submittedAt: r() < 0.5 ? null : '2026-12-04T01:02:03.004Z' };
      }),
    };
  }

  it('[T12][FR-042] contract toCsv is byte-identical to legacy toCsv on 500 adversarial exports', () => {
    const r = rng(1204);
    for (let i = 0; i < 500; i++) {
      const data = randomExport(r, 1 + (i % 4));
      expect(toCsv(data)).toBe(legacy.toCsv(data));
    }
  });

  it('[T12][FR-042][NFR-12] formula-injection protection is preserved', () => {
    const data = randomExport(rng(1), 0);
    data.reviews.push({ questionId: 'Q1', matterId: 'M1', verdict: 'Needs changes', statutesOnly: 'No', note: '=cmd|"/c calc"!A1', labels: {}, suggestions: { issue: '+1', rule: '@SUM(1)', application: '-2', conclusion: '﻿=x' }, missing: [{ id: 'm1', citation: '\t=1', reason: ' =HYPERLINK("x")' }], updatedAt: null, submittedAt: null });
    const csv = toCsv(data);
    expect(csv).toBe(legacy.toCsv(data));
    for (const cell of ['"\'=cmd|""/c calc""!A1"', '"\'+1"', '"\'@SUM(1)"', '"\'-2"', '"\'﻿=x"', '"\'\t=1"', '"\' =HYPERLINK(""x"")"']) expect(csv).toContain(cell);
    expect(csv.startsWith('﻿')).toBe(true);
  });

  it('[T12][FR-042][FR-043][D4] exportV1 matches legacy exportData semantically for submitted reviews', () => {
    const r = rng(1205);
    const questions = Array.from({ length: 12 }, (_, i) => ({ id: `QX${i}`, matter: `MX${i % 3}`, citations: cites(`QX${i}`, 1 + (i % 6)) }));
    const reviews: Record<string, ReturnType<typeof randomReview> & { updatedAt: string | null; submittedAt: string | null }> = {};
    const sources: ExportSource[] = [];
    questions.forEach((q, order) => {
      if (r() < 0.2) return;
      const f = randomReview(r, q.citations);
      const submitted = r() < 0.7;
      const ts = { seconds: 1_796_300_000 + order, nanoseconds: 123_456_789 };
      if (submitted) reviews[q.id] = { ...f, updatedAt: isoMillis(ts), submittedAt: isoMillis(ts) };
      sources.push({ questionId: q.id, matterId: q.matter, order, citationIds: q.citations, state: submitted ? 'submitted' : 'draft', revision: 2, stored: toStored(f), updatedAt: ts, submittedAt: submitted ? ts : null });
    });
    const dataset = { fingerprint: 'fp', draftVersion: 'dv', guidelineVersion: '1', questions: questions.map((q) => ({ id: q.id, matter: q.matter })) };
    const expected = legacy.exportData('R07', dataset, reviews);
    const actual = exportV1('R07', { datasetVersion: 'ds', corpusFingerprint: 'fp', draftVersion: 'dv', guidelineVersion: '1' }, sources);
    expect(sortedJson(actual)).toBe(sortedJson(expected));
    // review objects keep legacy top-level key order
    for (const [i, rev] of actual.reviews.entries()) expect(Object.keys(rev)).toEqual(Object.keys(expected.reviews[i] as object));
    // CSV holds the same rows as legacy (row order of labels/suggestions may differ: D9)
    const rows = (s: string) => s.split('\r\n').sort();
    expect(rows(toCsv(actual))).toEqual(rows(legacy.toCsv(expected)));
  });

  it('[T12][FR-034] timestamps: legacy millisecond ISO form and lossless nanosecond form', () => {
    const t = { seconds: 1_796_338_546, nanoseconds: 709_123_456 };
    expect(isoMillis(t)).toBe(new Date(1_796_338_546_709).toISOString());
    expect(isoNanos(t)).toBe('2026-12-03T22:55:46.709123456Z'); // checked independently with Python datetime
    expect(isoMillis(null)).toBeNull();
  });

  it('[T5][NFR-09] contract validation() returns legacy messages for 5,000 random reviews', () => {
    const r = rng(1206);
    for (let i = 0; i < 5000; i++) {
      const C = cites(`V${i}`, [0, 1, 2, 5, 28][i % 5] as number);
      const review = randomReview(r, C);
      expect(validation(review, C.map((id) => ({ id })))).toBe(legacy.validation(review, C.map((id) => ({ id }))));
    }
  });
});
