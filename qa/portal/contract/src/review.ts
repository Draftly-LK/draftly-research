// Review contract, baseline v1. Ported exactly from qa/application/review.js;
// parity is tested against that file (contract/test, firebase/tests/parity).

export const VERDICTS = ['Approve', 'Needs changes', 'Unsure'] as const;
export const STATUTES_ONLY = ['Yes', 'No', 'Unsure'] as const;
export const LABELS = ['Essential', 'Supporting', 'Not needed'] as const;
export const IRAC_KEYS = ['issue', 'rule', 'application', 'conclusion'] as const;

export interface MissingAuthority {
  id: string;
  citation: string;
  reason: string;
}

/** The reviewer-entered fields of a review (legacy `blankReview()` minus timestamps). */
export interface ReviewFields {
  verdict: string;
  statutesOnly: string;
  note: string;
  labels: Record<string, string>;
  suggestions: Record<string, string>;
  missing: MissingAuthority[];
}

/** A review as legacy v1 stores and exports it. Timestamps are ISO 8601 strings. */
export interface LegacyReview extends ReviewFields {
  updatedAt: string | null;
  submittedAt: string | null;
}

export function blankFields(): ReviewFields {
  return { verdict: '', statutesOnly: '', note: '', labels: {}, suggestions: {}, missing: [] };
}

/** Blankness exactly as legacy decides it: JavaScript String.prototype.trim(). */
export const isBlank = (text: string): boolean => text.trim() === '';

/**
 * Legacy submission validation (VAL-01..VAL-06). Returns '' when valid, otherwise
 * the first failing message, in legacy order and wording.
 */
export function validation(review: ReviewFields, citations: ReadonlyArray<{ id: string }>): string {
  if (!review.verdict || !review.statutesOnly) return 'Choose a verdict and say whether statutes alone can answer the question.';
  if (review.verdict === 'Needs changes' && !review.note.trim() && !Object.values(review.suggestions).some((text) => text.trim())) {
    return 'Describe the change in the suggestion box or beside the answer or citation.';
  }
  if (review.verdict === 'Unsure' && !review.note.trim()) return 'Explain what remains unresolved.';
  if (citations.some((c) => !review.labels[c.id] && (review.verdict === 'Approve' || !review.suggestions[c.id]?.trim()))) {
    return 'Label each citation, or leave a note beside any citation you cannot label. An approval needs a label for every citation.';
  }
  if (review.missing.some((m) => !m.reason.trim())) return 'Explain what each missing authority supports, or remove the empty entry.';
  if (review.verdict === 'Approve' && review.missing.length) return 'Use Needs changes or Unsure when the draft still needs an authority.';
  return '';
}

/**
 * Deterministic key order (decision D9, pending research lead confirmation):
 * the question's citation order, then IRAC order, then any other key sorted.
 */
export function orderKeys(keys: Iterable<string>, citationIds: readonly string[]): string[] {
  const cite = new Map(citationIds.map((id, i) => [id, i]));
  const irac = new Map<string, number>(IRAC_KEYS.map((k, i) => [k, i]));
  const rank = (k: string): [number, number, string] =>
    cite.has(k) ? [0, cite.get(k) as number, ''] : irac.has(k) ? [1, irac.get(k) as number, ''] : [2, 0, k];
  return [...keys].sort((a, b) => {
    const [ga, ia, sa] = rank(a);
    const [gb, ib, sb] = rank(b);
    return ga - gb || ia - ib || (sa < sb ? -1 : sa > sb ? 1 : 0);
  });
}

export function orderedRecord(record: Record<string, string>, citationIds: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of orderKeys(Object.keys(record), citationIds)) out[k] = record[k] as string;
  return out;
}
