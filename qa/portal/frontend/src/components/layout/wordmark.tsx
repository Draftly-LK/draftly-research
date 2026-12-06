// Text wordmark used until D10 (logo reuse) is approved: DESIGN_SYSTEM.md section 7.4.
export function Wordmark() {
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className="font-display text-xl font-semibold text-ink">Draftly</span>
      <span aria-hidden="true" className="h-4 w-px self-center bg-border-strong" />
      <span className="text-sm font-medium text-muted-ink">Research</span>
    </span>
  );
}
