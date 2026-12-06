// Draftly wordmark: the typewriter mark with "Draftly | Research" (DESIGN_SYSTEM.md section 7.4).
import logoMarkBlue from "@/assets/brand-mark-blue.png";
import logoMarkWhite from "@/assets/brand-mark-white.png";
import { cn } from "@/lib/cn";

export function Wordmark({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <span className="inline-flex items-center gap-2">
      <img
        src={dark ? logoMarkWhite : logoMarkBlue}
        alt=""
        aria-hidden="true"
        className="size-7 shrink-0 object-contain"
      />
      <span className={cn("font-display text-xl font-semibold", dark ? "text-on-dark" : "text-ink")}>Draftly</span>{" "}
      <span aria-hidden="true" className={cn("h-4 w-px", dark ? "bg-border-on-dark" : "bg-border-strong")} />
      <span className={cn("text-sm font-medium", dark ? "text-on-dark-muted" : "text-muted-ink")}>Research</span>
    </span>
  );
}
