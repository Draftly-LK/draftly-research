// Text wordmark used until D10 (logo reuse) is approved: DESIGN_SYSTEM.md section 7.4.
import { cn } from "@/lib/cn";

export function Wordmark({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className={cn("font-display text-xl font-semibold", dark ? "text-on-dark" : "text-ink")}>Draftly</span>{" "}
      <span
        aria-hidden="true"
        className={cn("h-4 w-px self-center", dark ? "bg-border-on-dark" : "bg-border-strong")}
      />
      <span className={cn("text-sm font-medium", dark ? "text-on-dark-muted" : "text-muted-ink")}>Research</span>
    </span>
  );
}
