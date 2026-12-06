// C-A1 to C-A5: administration contract (Phase 08). Pure; no emulator.
import { describe, expect, it } from 'vitest';
import {
  auditDocSchema,
  auditIds,
  normaliseReviewerId,
  parseAssignmentId,
  parseQuestionIds,
  suggestReviewerId,
} from '../src/index.ts';

describe('[C-A1][FR-004] reviewer pseudonym suggestion', () => {
  it('suggests R01 when nothing is in use', () => {
    expect(suggestReviewerId([])).toBe('R01');
  });

  it('suggests one more than the highest R-number and never reuses a gap', () => {
    expect(suggestReviewerId(['R01', 'R03', 'A01', 'X-9'])).toBe('R04');
    expect(suggestReviewerId(['R09'])).toBe('R10');
    expect(suggestReviewerId(['R99'])).toBe('R100');
  });

  it('normalises typed IDs and rejects what the rules would reject', () => {
    expect(normaliseReviewerId(' r08 ')).toEqual({ ok: true, id: 'R08' });
    expect(normaliseReviewerId('').ok).toBe(false);
    expect(normaliseReviewerId('R 8').ok).toBe(false);
    expect(normaliseReviewerId('R_8').ok).toBe(false);
    expect(normaliseReviewerId('R'.repeat(17)).ok).toBe(false);
  });
});

describe('[C-A2][FR-040] pasted question IDs', () => {
  it('splits on commas, spaces, semicolons and new lines, keeping first-seen order', () => {
    expect(parseQuestionIds('M001-Q01, M012-Q03\nM001-Q01;M999-Q01  ')).toEqual({
      ids: ['M001-Q01', 'M012-Q03', 'M999-Q01'],
      invalid: [],
      duplicates: 1,
    });
  });

  it('reports tokens that are not valid IDs instead of sending them', () => {
    const r = parseQuestionIds('M001-Q01 ../etc <b> M002-Q01');
    expect(r.ids).toEqual(['M001-Q01', 'M002-Q01']);
    expect(r.invalid).toEqual(['../etc', '<b>']);
  });

  it('is empty for blank input', () => {
    expect(parseQuestionIds('  \n ')).toEqual({ ids: [], invalid: [], duplicates: 0 });
  });
});

describe('[C-A3][FR-046] deterministic audit event IDs', () => {
  it('matches DATABASE_DESIGN.md section 2', () => {
    expect(auditIds.submit('v__q__u')).toBe('submit__v__q__u');
    expect(auditIds.assign('v__q__u')).toBe('assign__v__q__u');
    expect(auditIds.revoke('v__q__u')).toBe('revoke__v__q__u');
    expect(auditIds.user('uid-1', 4)).toBe('user__uid-1__4');
  });
});

describe('[C-A4] assignment ID parsing', () => {
  it('splits dataset version, question and uid, and keeps "__" inside the uid', () => {
    expect(parseAssignmentId('sqa1-abc-def-g1__M001-Q01__demo-reviewer-1')).toEqual({
      datasetVersion: 'sqa1-abc-def-g1',
      questionId: 'M001-Q01',
      uid: 'demo-reviewer-1',
    });
    expect(parseAssignmentId('v__q__a__b')?.uid).toBe('a__b');
  });

  it('is null for IDs without three parts', () => {
    expect(parseAssignmentId('user__x')).toBeNull();
    expect(parseAssignmentId('a____b')).toBeNull();
  });
});

describe('[C-A5][FR-046] audit document schema', () => {
  it('accepts client and operator events, with an optional account-change detail', () => {
    expect(auditDocSchema.safeParse({ actor: 'u', action: 'submit', target: 'a', at: {} }).success).toBe(true);
    expect(auditDocSchema.safeParse({ actor: 'operator', action: 'admin-grant', target: 'u', at: {} }).success).toBe(true);
    expect(
      auditDocSchema.safeParse({ actor: 'u', action: 'user', target: 't', at: {}, detail: { from: 'active', to: 'suspended', reason: 'r' } }).success,
    ).toBe(true);
  });

  it('rejects unknown actions and extra fields', () => {
    expect(auditDocSchema.safeParse({ actor: 'u', action: 'delete', target: 't', at: {} }).success).toBe(false);
    expect(auditDocSchema.safeParse({ actor: 'u', action: 'user', target: 't', at: {}, note: 'x' }).success).toBe(false);
    expect(auditDocSchema.safeParse({ actor: 'u', action: 'user', target: 't', at: {}, detail: { from: 'a', to: 'b', x: 1 } }).success).toBe(false);
  });
});
