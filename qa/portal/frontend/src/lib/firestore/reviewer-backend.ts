// Live reviewer data (ADR-011 section 13.3): one listener on the caller's own assignments and one
// on the caller's own reviews. Queries are filtered by uid, as the rules require (T2).
import { collection, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import type { ReviewerDataBackend } from "@/lib/reviewer-data/reviewer-data-store";
import { convertAll, toAssignment, toReviewStatus } from "./model";
import { readMeter } from "./read-meter";

function watchOwn<T>(
  kind: string,
  path: string,
  uid: string,
  convert: (id: string, data: unknown, pending: boolean) => T | null,
  next: (result: { items: T[]; malformed: number }) => void,
  fail: (code: string) => void,
) {
  let initial = true;
  return onSnapshot(
    query(collection(firestore(), path), where("uid", "==", uid)),
    (snap) => {
      readMeter.countSnapshot(kind, snap.docChanges().length, initial);
      initial = false;
      next(
        convertAll(
          snap.docs.map((d) => ({ id: d.id, data: d.data(), pending: d.metadata.hasPendingWrites })),
          convert,
        ),
      );
    },
    (error) => fail(error.code),
  );
}

export const firebaseReviewerBackend: ReviewerDataBackend = {
  watchAssignments: (uid, next, fail) => watchOwn("assignments", "assignments", uid, toAssignment, next, fail),
  watchReviews: (uid, next, fail) => watchOwn("reviews", "reviews", uid, toReviewStatus, next, fail),
};

/** Remember the last opened question (FR-016). The only owner-writable field of `users/{uid}`. */
export async function setLastQuestion(uid: string, datasetVersion: string, questionId: string): Promise<void> {
  await updateDoc(doc(firestore(), "users", uid), { lastQuestion: { datasetVersion, questionId } });
}
