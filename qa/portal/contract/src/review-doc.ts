// `reviews/{aid}` as the client reads and writes it (DATABASE_DESIGN.md 3.6, firestore.rules
// wellFormed()). The rules stay the trusted check; this schema keeps malformed documents out of
// the editor (ST-D6) and the limits let the client explain a refusal before the rules give one.
import { z } from 'zod';
import { LABELS, STATUTES_ONLY, VERDICTS, type ReviewFields } from './review.ts';
import { toStored, type StoredReviewBody } from './storage.ts';

const text = z.string();
const textMap = z.record(z.string(), text);

export const REVIEW_STATES = ['draft', 'submitted'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

/** Stored review body (identity, state and timestamps excluded). */
export const storedReviewBodySchema = z.strictObject({
  verdict: z.enum(['', ...VERDICTS]),
  statutesOnly: z.enum(['', ...STATUTES_ONLY]),
  note: text,
  labels: z.record(z.string(), z.enum(LABELS)),
  suggestions: textMap,
  blankSuggestions: textMap,
  missingOrder: z.array(z.string()),
  missingReasons: textMap,
  missingCitations: textMap,
});

/** The whole `reviews/{aid}` document. Timestamps come from the SDK and are left untyped. */
export const reviewDocSchema = storedReviewBodySchema.extend({
  uid: z.string().min(1),
  datasetVersion: z.string().min(1),
  questionId: z.string().min(1),
  guidelineVersion: z.string(),
  state: z.enum(REVIEW_STATES),
  revision: z.number().int().positive(),
  createdAt: z.unknown(),
  updatedAt: z.unknown(),
  submittedAt: z.unknown(),
});
export type ReviewDoc = z.infer<typeof reviewDocSchema>;

export function bodyOf(d: ReviewDoc): StoredReviewBody {
  return {
    verdict: d.verdict,
    statutesOnly: d.statutesOnly,
    note: d.note,
    labels: d.labels,
    suggestions: d.suggestions,
    blankSuggestions: d.blankSuggestions,
    missingOrder: d.missingOrder,
    missingReasons: d.missingReasons,
    missingCitations: d.missingCitations,
  };
}

/**
 * Size bounds (decision D2). Units are UTF-16 code units, which the rules' String.size() and
 * JavaScript .length both count. The rules enforce the joined totals; the client checks the same.
 */
export const REVIEW_LIMITS = {
  note: 10_000,
  suggestionsJoined: 60_000,
  missingEntries: 20,
  missingJoined: 40_000,
} as const;

/** A plain explanation when a review exceeds D2, else ''. Technical safeguard, not a legal rule. */
export function limitProblem(fields: ReviewFields): string {
  const stored = toStored(fields);
  const joined = (m: Record<string, string>) => Object.values(m).join('').length;
  if (fields.note.length > REVIEW_LIMITS.note) {
    return `The overall note is too long to save (${fields.note.length.toLocaleString('en')} of ${REVIEW_LIMITS.note.toLocaleString('en')} characters).`;
  }
  if (joined(stored.suggestions) + joined(stored.blankSuggestions) > REVIEW_LIMITS.suggestionsJoined) {
    return `The suggestions together are too long to save (limit ${REVIEW_LIMITS.suggestionsJoined.toLocaleString('en')} characters).`;
  }
  if (fields.missing.length > REVIEW_LIMITS.missingEntries) {
    return `A review can list at most ${REVIEW_LIMITS.missingEntries} missing authorities.`;
  }
  if (joined(stored.missingReasons) + joined(stored.missingCitations) > REVIEW_LIMITS.missingJoined) {
    return `The missing authorities together are too long to save (limit ${REVIEW_LIMITS.missingJoined.toLocaleString('en')} characters).`;
  }
  return '';
}

/** True when two stored bodies hold the same review content (key order ignored). */
export function sameBody(a: StoredReviewBody, b: StoredReviewBody): boolean {
  const norm = (x: StoredReviewBody) =>
    JSON.stringify(x, (_k, v: unknown) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0)))
        : v,
    );
  return norm(a) === norm(b);
}
