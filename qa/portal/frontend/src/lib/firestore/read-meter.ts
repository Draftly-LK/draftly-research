// Counts Firestore document reads as Firestore bills them, from the client's side (NFR-11):
// one per document returned by a get, one per document added or changed in a listener
// snapshot, and one for a query that returns nothing. Rule lookups (get() in rules) are billed
// too but are not visible to the client; PHASE_06_REPORT.md adds them from the rules.
export interface ReadCounts {
  total: number;
  byKind: Record<string, number>;
}

let counts: ReadCounts = { total: 0, byKind: {} };

export const readMeter = {
  count(kind: string, documents: number): void {
    const n = Math.max(1, documents);
    counts = { total: counts.total + n, byKind: { ...counts.byKind, [kind]: (counts.byKind[kind] ?? 0) + n } };
  },
  /** Snapshot listener: initial load bills every document; later snapshots bill changed ones. */
  countSnapshot(kind: string, changes: number, initial: boolean): void {
    if (changes > 0 || initial) this.count(kind, changes);
  },
  snapshot(): ReadCounts {
    return counts;
  },
  reset(): void {
    counts = { total: 0, byKind: {} };
  },
};

/** Document writes as Firestore bills them: one per document in a write or batch (NFR-11). */
let writes: ReadCounts = { total: 0, byKind: {} };

export const writeMeter = {
  count(kind: string, documents: number): void {
    writes = {
      total: writes.total + documents,
      byKind: { ...writes.byKind, [kind]: (writes.byKind[kind] ?? 0) + documents },
    };
  },
  snapshot(): ReadCounts {
    return writes;
  },
  reset(): void {
    writes = { total: 0, byKind: {} };
  },
};
