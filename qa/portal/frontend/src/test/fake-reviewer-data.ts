// Controllable ReviewerDataBackend for unit and component tests.
import { blankFields, toStored } from "@draftly-portal/contract";
import type { Assignment, ReviewStatus } from "@/lib/firestore/model";
import type { ReviewerDataBackend } from "@/lib/reviewer-data/reviewer-data-store";

type Next<T> = (r: { items: T[]; malformed: number }) => void;

type Initial = { assignments?: Assignment[]; reviews?: ReviewStatus[] } | null;

/** `initial` is emitted on subscribe (null: stay loading); a function gives each account its own data. */
export function fakeReviewerBackend(initialOrByUid: Initial | ((uid: string) => Initial) = {}) {
  const initialFor = (uid: string) => (typeof initialOrByUid === "function" ? initialOrByUid(uid) : initialOrByUid);
  const assignmentListeners = new Set<{ next: Next<Assignment>; fail: (code: string) => void }>();
  const reviewListeners = new Set<{ next: Next<ReviewStatus>; fail: (code: string) => void }>();
  const log: string[] = [];
  const backend: ReviewerDataBackend = {
    watchAssignments(uid, next, fail) {
      const l = { next, fail };
      assignmentListeners.add(l);
      log.push(`watch-assignments:${uid}`);
      const initial = initialFor(uid);
      if (initial) queueMicrotask(() => next({ items: initial.assignments ?? [], malformed: 0 }));
      return () => {
        assignmentListeners.delete(l);
        log.push(`close-assignments:${uid}`);
      };
    },
    watchReviews(uid, next, fail) {
      const l = { next, fail };
      reviewListeners.add(l);
      log.push(`watch-reviews:${uid}`);
      const initial = initialFor(uid);
      if (initial) queueMicrotask(() => next({ items: initial.reviews ?? [], malformed: 0 }));
      return () => {
        reviewListeners.delete(l);
        log.push(`close-reviews:${uid}`);
      };
    },
  };
  return {
    backend,
    log,
    get open() {
      return assignmentListeners.size + reviewListeners.size;
    },
    emitAssignments(items: Assignment[], malformed = 0) {
      for (const l of assignmentListeners) l.next({ items, malformed });
    },
    emitReviews(items: ReviewStatus[], malformed = 0) {
      for (const l of reviewListeners) l.next({ items, malformed });
    },
    failAssignments(code: string) {
      for (const l of assignmentListeners) l.fail(code);
    },
  };
}

export const V = "sqa1-46b358e129bd-f119236b806f-g1";

export function assignment(questionId: string, extra: Partial<Assignment> = {}): Assignment {
  return {
    id: `${V}__${questionId}__user-a`,
    datasetVersion: V,
    questionId,
    guidelineVersion: "1",
    active: true,
    assignedAtMs: 1_700_000_000_000,
    citationIds: [],
    ...extra,
  };
}

export function review(
  questionId: string,
  state: "draft" | "submitted",
  at = 1_765_000_000_000,
  extra: Partial<ReviewStatus> = {},
): ReviewStatus {
  return {
    id: `${V}__${questionId}__user-a`,
    datasetVersion: V,
    questionId,
    guidelineVersion: "1",
    state,
    revision: 2,
    updatedAtMs: at,
    submittedAtMs: state === "submitted" ? at : null,
    body: toStored(blankFields()),
    pending: false,
    ...extra,
  };
}
