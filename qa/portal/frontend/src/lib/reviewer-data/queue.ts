// Assigned-question queue model, shared by the dashboard (P05) and the workspace queue (P06)
// (FR-010, FR-011, FR-016). Pure functions, unit-tested without React or Firebase.
import type { Assignment, ReviewStatus } from "@/lib/firestore/model";

export type RowStatus = "not-started" | "draft" | "submitted";
export const STATUS_FILTERS = ["all", "not-started", "draft", "submitted"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export type QuestionText =
  { state: "loading" } | { state: "ready"; question: string; matter: string } | { state: "error"; code: string };

export interface QueueRow {
  assignmentId: string;
  datasetVersion: string;
  questionId: string;
  status: RowStatus;
  /** Server time of the last save (draft) or of the submission. */
  updatedAtMs: number | null;
  text: QuestionText;
}

export interface Progress {
  total: number;
  submitted: number;
  drafts: number;
  notStarted: number;
}

/** Dataset versions with at least one active assignment, newest assignment first. */
export function datasetVersionsOf(assignments: readonly Assignment[]): string[] {
  const latest = new Map<string, number>();
  for (const a of assignments) {
    if (!a.active) continue;
    latest.set(a.datasetVersion, Math.max(latest.get(a.datasetVersion) ?? 0, a.assignedAtMs ?? 0));
  }
  return [...latest.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([v]) => v);
}

/** The requested version if it has active assignments, else the most recently assigned one. */
export function currentDatasetVersion(assignments: readonly Assignment[], requested: string | null): string | null {
  const versions = datasetVersionsOf(assignments);
  return requested && versions.includes(requested) ? requested : (versions[0] ?? null);
}

/** Active assignments of one dataset version, with review status, in question ID order (legacy order). */
export function buildRows(
  assignments: readonly Assignment[],
  reviews: readonly ReviewStatus[],
  datasetVersion: string,
  textOf: (questionId: string) => QuestionText,
): QueueRow[] {
  const byQuestion = new Map(
    reviews.filter((r) => r.datasetVersion === datasetVersion).map((r) => [r.questionId, r] as const),
  );
  return assignments
    .filter((a) => a.active && a.datasetVersion === datasetVersion)
    .map((a): QueueRow => {
      const review = byQuestion.get(a.questionId);
      const status: RowStatus = !review ? "not-started" : review.state === "submitted" ? "submitted" : "draft";
      return {
        assignmentId: a.id,
        datasetVersion: a.datasetVersion,
        questionId: a.questionId,
        status,
        updatedAtMs: review ? (review.state === "submitted" ? review.submittedAtMs : review.updatedAtMs) : null,
        text: textOf(a.questionId),
      };
    })
    .sort((x, y) => (x.questionId < y.questionId ? -1 : x.questionId > y.questionId ? 1 : 0));
}

export function progressOf(rows: readonly QueueRow[]): Progress {
  const count = (s: RowStatus) => rows.filter((r) => r.status === s).length;
  return {
    total: rows.length,
    submitted: count("submitted"),
    drafts: count("draft"),
    notStarted: count("not-started"),
  };
}

/** Legacy search: `${id} ${question}`, lower-cased, contains the trimmed query (qa/application/app.js). */
export function matchesSearch(row: QueueRow, search: string): boolean {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  const question = row.text.state === "ready" ? row.text.question : "";
  return `${row.questionId} ${question}`.toLowerCase().includes(query);
}

export function filterRows(rows: readonly QueueRow[], status: StatusFilter, search: string): QueueRow[] {
  return rows.filter((r) => (status === "all" || r.status === status) && matchesSearch(r, search));
}

export function parseStatusFilter(value: string | null): StatusFilter {
  return (STATUS_FILTERS as readonly string[]).includes(value ?? "") ? (value as StatusFilter) : "all";
}

/**
 * P05-4: resume the last opened question if it is still an active, unsubmitted assignment;
 * otherwise the first unsubmitted assignment. Null when everything is submitted.
 */
export function continueTarget(
  rows: readonly QueueRow[],
  lastQuestion: { datasetVersion: string; questionId: string } | null | undefined,
): QueueRow | null {
  const last = lastQuestion
    ? rows.find(
        (r) =>
          r.datasetVersion === lastQuestion.datasetVersion &&
          r.questionId === lastQuestion.questionId &&
          r.status !== "submitted",
      )
    : undefined;
  return last ?? rows.find((r) => r.status !== "submitted") ?? null;
}

export const questionPath = (row: Pick<QueueRow, "datasetVersion" | "questionId">): string =>
  `/review/${encodeURIComponent(row.datasetVersion)}/${encodeURIComponent(row.questionId)}`;
