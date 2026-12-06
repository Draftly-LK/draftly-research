// The review writer used by the workspace: Firestore by default, injectable for component tests.
import { createContext, use, type ReactNode } from "react";
import { readReviewFromServer, saveDraft, submitReview } from "@/lib/firestore/reviews-repo";
import type { ReviewWriter } from "./model/review-editor";

export const firestoreReviewWriter: ReviewWriter = {
  save: (meta, body, revision, create) => saveDraft(meta, body, revision, create),
  submit: (meta, body, revision, create) => submitReview(meta, body, revision, create),
  readServer: (meta) => readReviewFromServer(meta),
};

const WriterContext = createContext<ReviewWriter>(firestoreReviewWriter);

export function ReviewWriterProvider({ writer, children }: { writer: ReviewWriter; children: ReactNode }) {
  return <WriterContext value={writer}>{children}</WriterContext>;
}

export const useReviewWriter = (): ReviewWriter => use(WriterContext);
