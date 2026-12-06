// A reviewer's own export (P09-3, FR-038; Phase 08). The same contract functions as the operator
// export (exportV1, toCsv, legacyFileName), over the reviewer's own submitted reviews only, so the
// files match the legacy download format. Pure: the page supplies the reviews, assignments,
// questions and dataset metadata it already holds.
import {
  exportV1,
  legacyFileName,
  toCsv,
  toJson,
  type DatasetMeta,
  type ExportSource,
  type TimestampLike,
} from "@draftly-portal/contract";
import type { Assignment, ReviewStatus } from "@/lib/firestore/model";

/** Server time in milliseconds as the export's timestamp shape (v1 keeps millisecond precision). */
export function timestampOf(ms: number | null): TimestampLike | null {
  if (ms === null) return null;
  const seconds = Math.floor(ms / 1000);
  return { seconds, nanoseconds: (ms - seconds * 1000) * 1_000_000 };
}

export interface OwnExportInput {
  reviewerId: string;
  dataset: DatasetMeta;
  reviews: readonly ReviewStatus[];
  assignments: readonly Assignment[];
  /** Matter and dataset position of each question the reviewer can still read. */
  questions: ReadonlyMap<string, { matter: string; order: number }>;
}

export interface OwnExport {
  json: { name: string; text: string };
  csv: { name: string; text: string };
  included: number;
  /**
   * Submitted reviews left out: the assignment was revoked and was created before Phase 09, so it
   * does not carry the question's matter and position, and the question itself is no longer readable.
   */
  leftOut: number;
}

export function buildOwnExport(input: OwnExportInput): OwnExport {
  const v = input.dataset.datasetVersion;
  // Every own assignment of this version, active or revoked: a revoked one still belongs to the
  // reviewer (the rules let them read it), and their submitted review stays theirs (Phase 09).
  const own = new Map(input.assignments.filter((a) => a.datasetVersion === v).map((a) => [a.questionId, a]));
  const submitted = input.reviews.filter((r) => r.datasetVersion === v && r.state === "submitted" && !r.pending);
  const sources: ExportSource[] = [];
  let leftOut = 0;
  for (const r of submitted) {
    const a = own.get(r.questionId);
    const q =
      a?.matter !== undefined && a.order !== undefined
        ? { matter: a.matter, order: a.order }
        : a?.active
          ? input.questions.get(r.questionId)
          : undefined;
    if (!a || !q) {
      leftOut++;
      continue;
    }
    sources.push({
      questionId: r.questionId,
      matterId: q.matter,
      order: q.order,
      citationIds: a.citationIds,
      state: "submitted",
      revision: r.revision,
      stored: r.body,
      updatedAt: timestampOf(r.updatedAtMs),
      submittedAt: timestampOf(r.submittedAtMs),
    });
  }
  const data = exportV1(input.reviewerId, input.dataset, sources, false);
  return {
    json: { name: legacyFileName(input.reviewerId, "json"), text: toJson(data) },
    csv: { name: legacyFileName(input.reviewerId, "csv"), text: toCsv(data) },
    included: sources.length,
    leftOut,
  };
}
