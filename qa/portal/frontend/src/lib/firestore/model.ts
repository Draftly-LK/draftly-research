// Client view models for live reviewer data, converted from Firestore documents with the
// contract schemas (ADR-011 section 13.4). Timestamps become epoch milliseconds so features
// never handle Firebase types. Pure: no Firebase import.
import { assignmentDocSchema, reviewStatusSchema } from "@draftly-portal/contract";

export interface Assignment {
  id: string;
  datasetVersion: string;
  questionId: string;
  active: boolean;
  assignedAtMs: number | null;
  citationIds: string[];
}

export interface ReviewStatus {
  id: string;
  datasetVersion: string;
  questionId: string;
  state: "draft" | "submitted";
  revision: number;
  updatedAtMs: number | null;
  submittedAtMs: number | null;
}

/** A live collection: loading, ready (with the number of documents that failed the schema), or failed. */
export type LiveList<T> =
  { state: "loading" } | { state: "ready"; items: T[]; malformed: number } | { state: "error"; code: string };

/** Epoch milliseconds from a Firestore Timestamp (anything with toMillis), else null. */
export function millisOf(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
    const ms: unknown = value.toMillis();
    return typeof ms === "number" && Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function toAssignment(id: string, data: unknown): Assignment | null {
  const r = assignmentDocSchema.safeParse(data);
  if (!r.success) return null;
  const d = r.data;
  return {
    id,
    datasetVersion: d.datasetVersion,
    questionId: d.questionId,
    active: d.active,
    assignedAtMs: millisOf(d.assignedAt),
    citationIds: d.citationIds,
  };
}

export function toReviewStatus(id: string, data: unknown): ReviewStatus | null {
  const r = reviewStatusSchema.safeParse(data);
  if (!r.success) return null;
  const d = r.data;
  return {
    id,
    datasetVersion: d.datasetVersion,
    questionId: d.questionId,
    state: d.state,
    revision: d.revision,
    updatedAtMs: millisOf(d.updatedAt),
    submittedAtMs: millisOf(d.submittedAt),
  };
}

/** Convert a batch of documents; malformed ones are counted, never thrown (ST-D6). */
export function convertAll<T>(
  docs: ReadonlyArray<{ id: string; data: unknown }>,
  convert: (id: string, data: unknown) => T | null,
): { items: T[]; malformed: number } {
  const items: T[] = [];
  let malformed = 0;
  for (const d of docs) {
    const item = convert(d.id, d.data);
    if (item) items.push(item);
    else malformed++;
  }
  return { items, malformed };
}
