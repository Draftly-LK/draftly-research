import { TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** ST-D3 and P04 pages: heading, plain cause, optional reference code and one main action. */
export function ErrorState({
  title,
  children,
  code,
  action,
  icon: Icon = TriangleAlert,
}: {
  title: string;
  children?: ReactNode;
  code?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <section aria-labelledby="error-title" className="flex flex-col items-start gap-3">
      <Icon aria-hidden="true" className="size-6 text-muted-ink" strokeWidth={1.5} />
      <h1 id="error-title" className="text-2xl font-semibold text-ink">
        {title}
      </h1>
      {children ? <div className="text-base text-muted-ink">{children}</div> : null}
      {code ? <p className="text-xs text-muted-ink">Reference: {code}</p> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </section>
  );
}
