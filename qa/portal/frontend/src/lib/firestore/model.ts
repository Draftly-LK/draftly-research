// Client view models for live reviewer data, converted from Firestore documents with the
// contract schemas (ADR-011 section 13.4). Timestamps become epoch milliseconds so features
// never handle Firebase types. Pure: no Firebase import.
import { assignmentDocSchema, bodyOf, reviewDocSchema, type StoredReviewBody } from "@draftly-portal/contract";

export interface Assignment {
  id: string;
  datasetVersion: string;
  questionId: string;
  guidelineVersion: string;
  active: boolean;
  assignedAtMs: number | null;
  citationIds: string[];
  /** The question's matter and dataset position, copied at assignment (Phase 09; older assignments lack them). */
  matter?: string;
  order?: number;
}

export interface ReviewStatus {
  id: string;
  datasetVersion: string;
  questionId: string;
  guidelineVersion: string;
  state: "draft" | "submitted";
  revision: number;
  updatedAtMs: number | null;
  submittedAtMs: number | null;
  /** The stored review content (DATABASE_DESIGN.md 3.6), for the editor and history. */
  body: StoredReviewBody;
  /**
   * True while this client's own write is not yet acknowledged (latency-compensated snapshot).
   * The editor ignores such snapshots: they are never another tab's change.
   */
  pending: boolean;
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
    guidelineVersion: d.guidelineVersion,
    active: d.active,
    assignedAtMs: millisOf(d.assignedAt),
    citationIds: d.citationIds,
    ...(d.matter !== undefined ? { matter: d.matter } : {}),
    ...(d.order !== undefined ? { order: d.order } : {}),
  };
}

export function toReviewStatus(id: string, data: unknown, pending = false): ReviewStatus | null {
  const r = reviewDocSchema.safeParse(data);
  if (!r.success) return null;
  const d = r.data;
  return {
    id,
    datasetVersion: d.datasetVersion,
    questionId: d.questionId,
    guidelineVersion: d.guidelineVersion,
    state: d.state,
    revision: d.revision,
    updatedAtMs: millisOf(d.updatedAt),
    submittedAtMs: millisOf(d.submittedAt),
    body: bodyOf(d),
    pending,
  };
}

/** Convert a batch of documents; malformed ones are counted, never thrown (ST-D6). */
export function convertAll<T>(
  docs: ReadonlyArray<{ id: string; data: unknown; pending?: boolean }>,
  convert: (id: string, data: unknown, pending: boolean) => T | null,
): { items: T[]; malformed: number } {
  const items: T[] = [];
  let malformed = 0;
  for (const d of docs) {
    const item = convert(d.id, d.data, d.pending ?? false);
    if (item) items.push(item);
    else malformed++;
  }
  return { items, malformed };
}
