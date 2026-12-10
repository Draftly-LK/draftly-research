// Dates in the user's locale with an unambiguous format, e.g. "2 Dec 2026, 14:32" (UI_UX 8).
const dateTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

/** A server timestamp, or "—" when not known. */
export function formatServerTime(ms: number | null): string {
  return ms === null ? "—" : dateTime.format(ms);
}

/** Time of day only, for the save status ("Saved 14:32"). */
export function formatTimeOfDay(ms: number): string {
  return time.format(ms);
}

/** Short form of a dataset version for tight layouts (the full value stays available as a title). */
export function shortVersion(v: string): string {
  return v.length > 24 ? `${v.slice(0, 12)}…${v.slice(-6)}` : v;
}
