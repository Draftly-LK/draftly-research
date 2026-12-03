// Conversion between the legacy review fields and the Firestore representation
// (DATABASE_DESIGN.md 3.6). Both directions are lossless for review content.
import { isBlank, orderedRecord, type MissingAuthority, type ReviewFields } from './review.ts';

/** Review body as stored in Firestore `reviews/{aid}` (identity, state and timestamps excluded). */
export interface StoredReviewBody {
  verdict: string;
  statutesOnly: string;
  note: string;
  labels: Record<string, string>;
  /** Non-blank suggestions only (VAL-02/VAL-04 rely on this). */
  suggestions: Record<string, string>;
  /** Empty or whitespace-only suggestions, kept verbatim for the legacy JSON export (D4). */
  blankSuggestions: Record<string, string>;
  missingOrder: string[];
  missingReasons: Record<string, string>;
  missingCitations: Record<string, string>;
}

export const STORED_BODY_KEYS = [
  'verdict', 'statutesOnly', 'note', 'labels', 'suggestions', 'blankSuggestions',
  'missingOrder', 'missingReasons', 'missingCitations',
] as const;

export function toStored(r: ReviewFields): StoredReviewBody {
  const suggestions: Record<string, string> = {};
  const blankSuggestions: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.suggestions)) (isBlank(v) ? blankSuggestions : suggestions)[k] = v;
  return {
    verdict: r.verdict,
    statutesOnly: r.statutesOnly,
    note: r.note,
    labels: { ...r.labels },
    suggestions,
    blankSuggestions,
    missingOrder: r.missing.map((m) => m.id),
    missingReasons: Object.fromEntries(r.missing.map((m) => [m.id, m.reason])),
    missingCitations: Object.fromEntries(r.missing.map((m) => [m.id, m.citation])),
  };
}

export class StoredReviewError extends Error {}

/**
 * Rebuild legacy review fields. Labels and suggestions follow the deterministic
 * D9 order; missing authorities keep their stored order exactly.
 */
export function fromStored(s: StoredReviewBody, citationIds: readonly string[]): ReviewFields {
  const overlap = Object.keys(s.suggestions).filter((k) => k in s.blankSuggestions);
  if (overlap.length) throw new StoredReviewError(`suggestion keys stored twice: ${overlap.join(', ')}`);
  const missing: MissingAuthority[] = s.missingOrder.map((id) => {
    const reason = s.missingReasons[id];
    const citation = s.missingCitations[id];
    if (reason === undefined || citation === undefined) throw new StoredReviewError(`missing authority ${id} is incomplete`);
    return { id, citation, reason };
  });
  if (Object.keys(s.missingReasons).length !== missing.length || Object.keys(s.missingCitations).length !== missing.length) {
    throw new StoredReviewError('missing authority maps do not match missingOrder');
  }
  return {
    verdict: s.verdict,
    statutesOnly: s.statutesOnly,
    note: s.note,
    labels: orderedRecord(s.labels, citationIds),
    suggestions: orderedRecord({ ...s.suggestions, ...s.blankSuggestions }, citationIds),
    missing,
  };
}
