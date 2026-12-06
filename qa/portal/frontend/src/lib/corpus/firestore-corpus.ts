// CorpusSource backed by `datasets/{v}/instruments/{actId}` and its `sections` subcollection
// (ADR-005 fallback while D1 is open). One billed read per document, cached for the session.
import { doc, getDoc } from "firebase/firestore";
import { datasetPaths, instrumentDocSchema, sectionDocSchema } from "@draftly-portal/contract";
import { firestore } from "@/lib/firebase";
import { DataError } from "@/lib/errors";
import { readMeter } from "@/lib/firestore/read-meter";
import type { CorpusSource } from "./corpus-source";

async function read<T>(kind: string, path: string, parse: (v: unknown) => T | null): Promise<T> {
  const snap = await getDoc(doc(firestore(), path));
  readMeter.count(kind, 1);
  if (!snap.exists()) throw new DataError("not-found");
  const value = parse(snap.data());
  if (value === null) throw new DataError("malformed-data");
  return value;
}

export const firestoreCorpus: CorpusSource = {
  kind: "firestore",
  getInstrument: (v, actId) =>
    read("instrument", datasetPaths.instrument(v, actId), (d) => {
      const r = instrumentDocSchema.safeParse(d);
      return r.success ? r.data : null;
    }),
  getSection: (v, sectionId) =>
    read("section", datasetPaths.section(v, sectionId), (d) => {
      const r = sectionDocSchema.safeParse(d);
      return r.success && r.data.id === sectionId ? r.data : null;
    }),
};
