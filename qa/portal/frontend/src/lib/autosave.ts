// Autosave timing (decision D3; UI_UX_SPECIFICATION.md 3.3, F2; ARCHITECTURE.md 13.1). Pure.
// - An automatic save waits for 2 s without edits (debounce),
// - and starts at most once per 15 s (minimum interval between automatic saves).
// - Blur, navigation, the Save button, Ctrl/Cmd+S and submit flush at once, ignoring both.
// - A failed save retries after 2, 4, 8, 16 and 30 s, then every 30 s (SV-3).

export const AUTOSAVE = {
  debounceMs: 2_000,
  minIntervalMs: 15_000,
  backoffMs: [2_000, 4_000, 8_000, 16_000, 30_000],
} as const;

/** When the next automatic save may start, given the last edit and the last automatic save start. */
export function nextAutosaveAt(lastEditMs: number, lastAutoSaveStartMs: number | null): number {
  const debounced = lastEditMs + AUTOSAVE.debounceMs;
  return lastAutoSaveStartMs === null ? debounced : Math.max(debounced, lastAutoSaveStartMs + AUTOSAVE.minIntervalMs);
}

/** Delay before retry number `attempt` (1-based). */
export function retryDelayMs(attempt: number): number {
  const steps = AUTOSAVE.backoffMs;
  return steps[Math.min(Math.max(attempt, 1), steps.length) - 1] as number;
}

/** Errors worth retrying automatically. Refusals (permission, auth, invalid data) are not. */
export function isTransient(code: string): boolean {
  return [
    "unavailable",
    "deadline-exceeded",
    "resource-exhausted",
    "aborted",
    "internal",
    "unknown",
    "cancelled",
  ].includes(code);
}
