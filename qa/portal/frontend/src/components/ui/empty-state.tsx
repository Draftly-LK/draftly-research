import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** ST-D2: a reason and the next step, with an optional action. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  headingLevel = 2,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-8">
      <Icon aria-hidden="true" className="size-6 text-muted-ink" strokeWidth={1.5} />
      <Heading className="text-lg font-semibold text-ink">{title}</Heading>
      {children ? <div className="max-w-[var(--reading-measure)] text-sm text-muted-ink">{children}</div> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
