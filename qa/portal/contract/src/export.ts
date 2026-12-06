// Research exports (FR-042, FR-043, SRS 6.1).
// - v1: legacy-compatible envelope and CSV, byte-compatible with review.js toCsv().
// - v2: canonical, lossless (full-precision timestamps, state, revision, dataset version).
import type { LegacyReview } from './review.ts';
import { fromStored, type StoredReviewBody } from './storage.ts';

export interface DatasetMeta {
  datasetVersion: string;
  corpusFingerprint: string;
  draftVersion: string;
  guidelineVersion: string;
}

/** A Firestore timestamp in the form both SDKs expose. */
export interface TimestampLike {
  seconds: number;
  nanoseconds: number;
}

export interface ExportSource {
  questionId: string;
  matterId: string;
  /** Position of the question in the dataset (legacy export order). */
  order: number;
  citationIds: readonly string[];
  state: 'draft' | 'submitted';
  revision: number;
  stored: StoredReviewBody;
  updatedAt: TimestampLike | null;
  submittedAt: TimestampLike | null;
}

export interface V1Review extends LegacyReview {
  questionId: string;
  matterId: string;
}

export interface V1Export {
  schemaVersion: 1;
  reviewerId: string;
  corpusFingerprint: string;
  draftVersion: string;
  guidelineVersion: string;
  reviews: V1Review[];
}

/** Legacy timestamps come from Date.toISOString(): millisecond precision, UTC. */
export function isoMillis(t: TimestampLike | null): string | null {
  if (!t) return null;
  return new Date(t.seconds * 1000 + Math.floor(t.nanoseconds / 1e6)).toISOString();
}

/** Lossless RFC 3339 form with nanoseconds, for the canonical export. */
export function isoNanos(t: TimestampLike | null): string | null {
  if (!t) return null;
  const base = new Date(t.seconds * 1000).toISOString().slice(0, 19);
  return `${base}.${String(t.nanoseconds).padStart(9, '0')}Z`;
}

const byOrder = (a: ExportSource, b: ExportSource) => a.order - b.order || (a.questionId < b.questionId ? -1 : 1);

/** v1 envelope for one reviewer. Drafts are included only when asked (FR-043). */
export function exportV1(reviewerId: string, dataset: DatasetMeta, sources: readonly ExportSource[], includeDrafts = false): V1Export {
  const reviews = [...sources]
    .filter((s) => includeDrafts || s.state === 'submitted')
    .sort(byOrder)
    .map((s): V1Review => {
      const f = fromStored(s.stored, s.citationIds);
      // Key order matches legacy: {questionId, matterId, ...blankReview fields}.
      return {
        questionId: s.questionId,
        matterId: s.matterId,
        verdict: f.verdict,
        statutesOnly: f.statutesOnly,
        note: f.note,
        labels: f.labels,
        suggestions: f.suggestions,
        missing: f.missing,
        updatedAt: isoMillis(s.updatedAt),
        submittedAt: s.state === 'submitted' ? isoMillis(s.submittedAt) : null,
      };
    });
  return {
    schemaVersion: 1,
    reviewerId,
    corpusFingerprint: dataset.corpusFingerprint,
    draftVersion: dataset.draftVersion,
    guidelineVersion: dataset.guidelineVersion,
    reviews,
  };
}

export interface V2Review extends V1Review {
  reviewerId: string;
  state: 'draft' | 'submitted';
  revision: number;
  updatedAtExact: string | null;
  submittedAtExact: string | null;
}

export interface V2Export {
  schemaVersion: 2;
  datasetVersion: string;
  corpusFingerprint: string;
  draftVersion: string;
  guidelineVersion: string;
  includeDrafts: boolean;
  reviews: V2Review[];
}

/** Canonical multi-reviewer export. Independent reviews are kept, never merged. */
export function exportV2(dataset: DatasetMeta, byReviewer: ReadonlyMap<string, readonly ExportSource[]>, includeDrafts = false): V2Export {
  const rows: Array<{ s: ExportSource; reviewerId: string }> = [];
  for (const [reviewerId, sources] of byReviewer) for (const s of sources) rows.push({ s, reviewerId });
  rows.sort((a, b) => byOrder(a.s, b.s) || (a.reviewerId < b.reviewerId ? -1 : a.reviewerId > b.reviewerId ? 1 : 0));
  const reviews: V2Review[] = [];
  for (const { s, reviewerId } of rows) {
    if (!includeDrafts && s.state !== 'submitted') continue;
    const v1 = exportV1(reviewerId, dataset, [s], true).reviews[0] as V1Review;
    reviews.push({
      ...v1,
      reviewerId,
      state: s.state,
      revision: s.revision,
      updatedAtExact: isoNanos(s.updatedAt),
      submittedAtExact: s.state === 'submitted' ? isoNanos(s.submittedAt) : null,
    });
  }
  return { schemaVersion: 2, ...dataset, includeDrafts, reviews };
}

// ---------- CSV: exact port of review.js csvCell() and toCsv() ----------

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export const CSV_HEADER = [
  'reviewer_id', 'question_id', 'matter_id', 'corpus_fingerprint', 'draft_version', 'guideline_version',
  'submitted_at', 'type', 'record_id', 'decision', 'statutes_only', 'citation', 'note',
] as const;

export function toCsv(data: V1Export): string {
  const rows: unknown[][] = [[...CSV_HEADER]];
  for (const r of data.reviews) {
    const base = [data.reviewerId, r.questionId, r.matterId, data.corpusFingerprint, data.draftVersion, data.guidelineVersion, r.submittedAt];
    rows.push([...base, 'question', r.questionId, r.verdict, r.statutesOnly, '', r.note]);
    for (const [id, label] of Object.entries(r.labels)) rows.push([...base, 'provision', id, label, '', '', '']);
    for (const [id, note] of Object.entries(r.suggestions)) {
      if (note.trim()) rows.push([...base, 'suggestion', id, '', '', '', note]);
    }
    for (const m of r.missing) rows.push([...base, 'missing_authority', m.id, '', '', m.citation, m.reason]);
  }
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Legacy download file name: draftly-review-<reviewer>.<format>. */
export function legacyFileName(reviewerId: string, format: 'json' | 'csv'): string {
  return `draftly-review-${reviewerId.replace(/[^a-z\d_-]/gi, '-')}.${format}`;
}

/** Legacy JSON download: JSON.stringify(data, null, 2). */
export const toJson = (data: V1Export | V2Export): string => JSON.stringify(data, null, 2);
