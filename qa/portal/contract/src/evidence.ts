// Statute evidence rules kept exactly from legacy qa/application (FR-022, FR-023; P07-3, P07-4).

/**
 * Legacy highlight rule (review.js highlightRange): the first non-blank candidate (pinpoint text,
 * then excerpt), trimmed, highlighted only when it occurs exactly once in the section body.
 * Returns [start, end) or null; null means "show the warning, do not invent a highlight".
 */
export function highlightRange(body: string, texts: ReadonlyArray<string | null | undefined>): [number, number] | null {
  for (const value of texts) {
    if (!value?.trim()) continue;
    const content = value.trim();
    const start = body.indexOf(content);
    if (start >= 0 && body.indexOf(content, start + content.length) < 0) return [start, start + content.length];
  }
  return null;
}

/** Legacy temporal caveat: consolidated editions do not establish the wording in force on a date. */
export const isConsolidatedEdition = (edition: string | null | undefined): boolean => Boolean(edition?.includes('consolidat'));

/** Legacy amendment event label: instrument · year · operation, empty parts dropped. */
export function amendmentLabel(e: { instrument: string | null; year: number | null; operation: string | null }): string {
  return [e.instrument, e.year, e.operation].filter(Boolean).join(' · ');
}

/** Where an amendment event leads: its target section, else the amending Act if the corpus has it. */
export function amendmentTarget(e: { target: string | null; hasAct: boolean; instrument: string | null }): string | null {
  return e.target || (e.hasAct ? e.instrument : null);
}
