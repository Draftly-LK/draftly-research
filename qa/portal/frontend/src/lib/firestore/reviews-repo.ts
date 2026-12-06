// Review writes (ARCHITECTURE.md ADR-011 13.4 `reviewsRepo`; DATABASE_DESIGN.md 3.6, 5).
// Documents are built only from contract functions, so the client writes exactly what the rules
// and the exports expect. Every promise resolves on server acknowledgement (memory cache only).
import {
  doc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { bodyOf, reviewDocSchema, type StoredReviewBody } from "@draftly-portal/contract";
import { firestore } from "@/lib/firebase";
import { DataError } from "@/lib/errors";
import { millisOf } from "./model";
import { readMeter, writeMeter } from "./read-meter";

export interface ReviewKey {
  aid: string;
  uid: string;
  datasetVersion: string;
  questionId: string;
  guidelineVersion: string;
}

export interface StoredReview {
  revision: number;
  state: "draft" | "submitted";
  body: StoredReviewBody;
  updatedAtMs: number | null;
  submittedAtMs: number | null;
}

const ref = (k: ReviewKey): DocumentReference => doc(firestore(), "reviews", k.aid);

function newDocument(k: ReviewKey, body: StoredReviewBody, state: "draft" | "submitted") {
  return {
    uid: k.uid,
    datasetVersion: k.datasetVersion,
    questionId: k.questionId,
    guidelineVersion: k.guidelineVersion,
    state,
    revision: 1,
    ...body,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    submittedAt: state === "submitted" ? serverTimestamp() : null,
  };
}

/** Save a draft: create revision 1, or update to `revision` (= known revision + 1, FR-036). */
export async function saveDraft(
  k: ReviewKey,
  body: StoredReviewBody,
  revision: number,
  create: boolean,
): Promise<void> {
  if (create) await setDoc(ref(k), newDocument(k, body, "draft"));
  else await updateDoc(ref(k), { state: "draft", revision, ...body, updatedAt: serverTimestamp() });
  writeMeter.count("review-draft", 1);
}

/**
 * Submit: the review and `audit/submit__{aid}` in one atomic batch (FR-034, FR-046). The rules
 * check VAL-01 to VAL-06, the revision, the server time and the audit event together.
 */
export async function submitReview(
  k: ReviewKey,
  body: StoredReviewBody,
  revision: number,
  create: boolean,
): Promise<void> {
  const db = firestore();
  const batch = writeBatch(db);
  if (create) batch.set(ref(k), newDocument(k, body, "submitted"));
  else {
    batch.update(ref(k), {
      state: "submitted",
      revision,
      ...body,
      updatedAt: serverTimestamp(),
      submittedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, "audit", `submit__${k.aid}`), {
    actor: k.uid,
    action: "submit",
    target: k.aid,
    at: serverTimestamp(),
  });
  await batch.commit();
  writeMeter.count("review-submit", 2);
}

/** Read the review from the server, never from cache (idempotent submit check, F3). */
export async function readReviewFromServer(k: ReviewKey): Promise<StoredReview | null> {
  const snap = await getDocFromServer(ref(k));
  readMeter.count("review-check", 1);
  if (!snap.exists()) return null;
  const parsed = reviewDocSchema.safeParse(snap.data());
  if (!parsed.success) throw new DataError("malformed-data");
  const d = parsed.data;
  return {
    revision: d.revision,
    state: d.state,
    body: bodyOf(d),
    updatedAtMs: millisOf(d.updatedAt),
    submittedAtMs: millisOf(d.submittedAt),
  };
}
