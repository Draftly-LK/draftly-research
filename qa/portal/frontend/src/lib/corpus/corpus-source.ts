// Statute evidence data access (ARCHITECTURE.md ADR-005, ADR-011 section 13.4). One interface,
// two possible sources: static files (D1, if publication rights are confirmed) or Firestore
// section documents (the fallback, used now). Phase 07 builds the evidence viewer on this.
import type { InstrumentDoc, SectionDoc } from "@draftly-portal/contract";

export interface CorpusSource {
  readonly kind: "firestore" | "static";
  /** Instrument metadata and its table of contents. */
  getInstrument(datasetVersion: string, actId: string): Promise<InstrumentDoc>;
  /** One section (`{actId}/{local}` ID) with its amendment events and linked sections. */
  getSection(datasetVersion: string, sectionId: string): Promise<SectionDoc>;
}

/** TanStack Query options: corpus data is immutable within a dataset version. */
export const corpusQueries = {
  instrument: (source: CorpusSource, datasetVersion: string, actId: string) => ({
    queryKey: ["instrument", datasetVersion, actId] as const,
    queryFn: () => source.getInstrument(datasetVersion, actId),
  }),
  section: (source: CorpusSource, datasetVersion: string, sectionId: string) => ({
    queryKey: ["section", datasetVersion, sectionId] as const,
    queryFn: () => source.getSection(datasetVersion, sectionId),
  }),
};
