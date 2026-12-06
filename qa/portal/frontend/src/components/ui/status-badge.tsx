// StatusBadge (DESIGN_SYSTEM.md 6.1 and 8.1): status is never colour alone; icon plus text.
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

const toneClasses: Record<StatusTone, string> = {
  neutral: "border-border bg-surface text-muted-ink",
  success: "border-success/30 bg-success-bg text-ink [&_svg]:text-success",
  warning: "border-amber/40 bg-amber-bg text-amber-text [&_svg]:text-amber-text",
  danger: "border-red/30 bg-red-bg text-ink [&_svg]:text-red",
  info: "border-teal/30 bg-teal-bg text-ink [&_svg]:text-teal",
};

export function StatusBadge({
  icon: Icon,
  tone = "neutral",
  children,
}: {
  icon: LucideIcon;
  tone?: StatusTone;
  children: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-compact font-medium whitespace-nowrap",
        toneClasses[tone],
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
      {children}
    </span>
  );
}
