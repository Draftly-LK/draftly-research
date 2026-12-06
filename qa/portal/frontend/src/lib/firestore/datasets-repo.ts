// Immutable, versioned research data (ADR-011 section 13.3): read once, cached by TanStack Query
// for the session (staleTime Infinity), cleared on sign-out. Every document is checked with the
// contract schema; a strict schema means nothing unexpected can enter the cache (FR-025).
import { doc, getDoc } from "firebase/firestore";
import {
  datasetDocSchema,
  datasetPaths,
  questionDocSchema,
  type DatasetDoc,
  type QuestionDoc,
} from "@draftly-portal/contract";
import { firestore } from "@/lib/firebase";
import { DataError } from "@/lib/errors";
import { readMeter } from "./read-meter";

async function read<T>(
  kind: string,
  path: string,
  schema: { safeParse(v: unknown): { success: boolean; data?: T } },
): Promise<T> {
  const snap = await getDoc(doc(firestore(), path));
  readMeter.count(kind, 1);
  if (!snap.exists()) throw new DataError("not-found");
  const parsed = schema.safeParse(snap.data());
  if (!parsed.success || parsed.data === undefined) throw new DataError("malformed-data");
  return parsed.data;
}

export function getQuestion(datasetVersion: string, questionId: string): Promise<QuestionDoc> {
  return read("question", datasetPaths.question(datasetVersion, questionId), questionDocSchema);
}

export function getDataset(datasetVersion: string): Promise<DatasetDoc> {
  return read("dataset", datasetPaths.dataset(datasetVersion), datasetDocSchema);
}

export const questionQuery = (datasetVersion: string, questionId: string) => ({
  queryKey: ["question", datasetVersion, questionId] as const,
  queryFn: () => getQuestion(datasetVersion, questionId),
});

export const datasetQuery = (datasetVersion: string) => ({
  queryKey: ["dataset", datasetVersion] as const,
  queryFn: () => getDataset(datasetVersion),
});
