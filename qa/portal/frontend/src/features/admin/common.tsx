// Shared parts of the admin pages (Phase 08): page header, dataset choice in the URL, data hooks
// and table shells. All admin data lives under the ["admin", ...] query key, which AccessCleanup
// removes the moment admin rights end.
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { useSession } from "@/app/session/session-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminUser, DatasetSummary } from "@/lib/admin/model";
import { errorCode, problemOf } from "@/lib/errors";
import { formatServerTime, shortVersion } from "@/lib/format";

export const adminKeys = {
  users: ["admin", "users"] as const,
  datasets: ["admin", "datasets"] as const,
  progress: (v: string) => ["admin", "progress", v] as const,
  coverage: (v: string) => ["admin", "coverage", v] as const,
  questions: (v: string) => ["admin", "questions", v] as const,
  assignments: (v: string, uid: string) => ["admin", "assignments", v, uid] as const,
  audit: (action: string) => ["admin", "audit", action] as const,
};

export function useAdminUid(): string {
  const session = useSession();
  return session.status === "signed-in" ? session.user.uid : "";
}

export function useUsers() {
  const backend = useAdminBackend();
  return useQuery({ queryKey: adminKeys.users, queryFn: () => backend.listUsers() });
}

export function useDatasets() {
  const backend = useAdminBackend();
  return useQuery({ queryKey: adminKeys.datasets, queryFn: () => backend.listDatasets() });
}

/** The dataset chosen in `?dataset=`, else the most recent active one. */
export function useChosenDataset(datasets: readonly DatasetSummary[] | undefined) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("dataset");
  const list = datasets ?? [];
  const chosen =
    list.find((d) => d.datasetVersion === wanted) ?? list.find((d) => d.state === "active") ?? list[0] ?? null;
  const choose = (v: string) =>
    setParams(
      (p) => {
        p.set("dataset", v);
        return p;
      },
      { replace: true },
    );
  return { chosen, choose };
}

export function usersById(users: readonly AdminUser[] | undefined): Map<string, AdminUser> {
  return new Map((users ?? []).map((u) => [u.uid, u]));
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
        {children ? <div className="max-w-3xl text-sm text-muted-ink">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-end gap-3">{actions}</div> : null}
    </div>
  );
}

export function DatasetSelect({
  datasets,
  value,
  onChange,
  id = "admin-dataset",
}: {
  datasets: readonly DatasetSummary[];
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Dataset version
      </label>
      <select
        id={id}
        className="min-h-10 max-w-[22rem] rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {datasets.map((d) => (
          <option key={d.datasetVersion} value={d.datasetVersion} title={d.datasetVersion}>
            {shortVersion(d.datasetVersion)}
            {d.state === "active" ? "" : ` (${d.state})`}
          </option>
        ))}
      </select>
    </div>
  );
}

export function RefreshButton({
  onClick,
  busy,
  updatedAtMs,
}: {
  onClick: () => void;
  busy: boolean;
  updatedAtMs: number | null;
}) {
  return (
    <div className="flex items-center gap-3">
      {updatedAtMs !== null ? (
        <span className="text-sm text-muted-ink tabular-nums">Updated {formatServerTime(updatedAtMs)}</span>
      ) : null}
      <Button size="sm" onClick={onClick} loading={busy}>
        <RefreshCw aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Refresh
      </Button>
    </div>
  );
}

/** One plain sentence on what a failure code means and what to do (Phase 09: quota and offline). */
export function failureHint(code: string): string {
  switch (problemOf(code)) {
    case "permission":
      return "Your administrator access was refused. If it was just removed, this page closes by itself.";
    case "quota":
      return "The portal has reached its daily usage limit. Try again later; the limit resets each day and nothing already saved is affected.";
    case "offline":
      return "The connection to the server was lost. Check your connection, then try again.";
    default:
      return "Check your connection, then try again.";
  }
}

export function QueryProblem({ title, error, onRetry }: { title: string; error: unknown; onRetry: () => void }) {
  const code = errorCode(error);
  return (
    <ErrorState title={title} code={code} action={<Button onClick={onRetry}>Try again</Button>}>
      {failureHint(code)}
    </ErrorState>
  );
}

export function TableSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
    </div>
  );
}

// Tables: headers and short values (IDs, statuses, dates, counts, names, actions) are centred;
// running text of several words uses tdText and stays left-aligned so it reads as prose.
export const th = "h-11 px-4 text-center font-medium whitespace-nowrap";
export const td = "px-4 py-2 text-center";
export const tdText = "px-4 py-2 text-left";

export function DataTable({ caption, head, children }: { caption: string; head: ReactNode; children: ReactNode }) {
  return (
    // `relative` makes this scroller the containing block of the sr-only (absolutely positioned)
    // header text, so a wide table scrolls here instead of widening the whole page (Phase 09, F-E44).
    <div className="relative overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full border-collapse text-center text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border text-muted-ink">
          <tr>{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const rowClass = "border-b border-border last:border-b-0";
