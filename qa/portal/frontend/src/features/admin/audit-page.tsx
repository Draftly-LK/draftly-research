// P17 Audit history `/admin/audit` (FR-046; Phase 08). Append-only events, newest first, 50 at a
// time, optionally filtered by action. The rules make every event immutable and undeletable, so
// this page only reads. People are shown by pseudonym and email; operator events say "Operator".
import { AUDIT_ACTIONS } from "@draftly-portal/contract";
import { useInfiniteQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useId, useState } from "react";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { AUDIT_ACTION_LABELS, describeAudit } from "@/lib/admin/model";
import { formatServerTime } from "@/lib/format";
import {
  adminKeys,
  DataTable,
  PageHeader,
  QueryProblem,
  RefreshButton,
  rowClass,
  TableSkeleton,
  td,
  tdText,
  th,
  usersById,
  useUsers,
} from "./common";

export function AuditPage() {
  const backend = useAdminBackend();
  const users = useUsers();
  const [action, setAction] = useState("");
  const filterId = useId();
  const events = useInfiniteQuery({
    queryKey: adminKeys.audit(action),
    queryFn: ({ pageParam }) => backend.auditPage(action || null, pageParam),
    initialPageParam: null as unknown,
    getNextPageParam: (last) => last.next ?? undefined,
  });
  const names = usersById(users.data);
  const items = events.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audit history"
        actions={
          <RefreshButton
            busy={events.isFetching && !events.isFetchingNextPage}
            updatedAtMs={events.dataUpdatedAt || null}
            onClick={() => void events.refetch()}
          />
        }
      >
        Every approval, suspension, assignment, revocation, submission and operator change of administrator rights.
        Events are written in the same atomic step as the action and cannot be edited or deleted.
      </PageHeader>
      <div className="flex flex-col gap-1">
        <label htmlFor={filterId} className="text-sm font-medium text-ink">
          Show
        </label>
        <select
          id={filterId}
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="min-h-10 w-64 rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
        >
          <option value="">All events</option>
          {AUDIT_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {AUDIT_ACTION_LABELS[a]}
            </option>
          ))}
        </select>
      </div>
      {events.isPending ? (
        <TableSkeleton label="Loading audit history…" />
      ) : events.isError ? (
        <QueryProblem
          title="The audit history could not be loaded"
          error={events.error}
          onRetry={() => void events.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState icon={History} title="No events yet" />
      ) : (
        <>
          <DataTable
            caption="Audit events, newest first"
            head={
              <>
                <th scope="col" className={th}>
                  Time
                </th>
                <th scope="col" className={th}>
                  Event
                </th>
                <th scope="col" className={th}>
                  By
                </th>
                <th scope="col" className={th}>
                  Concerning
                </th>
                <th scope="col" className={th}>
                  Detail
                </th>
              </>
            }
          >
            {items.map((e) => {
              const d = describeAudit(e, names);
              return (
                <tr key={e.id} className={`${rowClass} align-top`}>
                  <td className={`${td} whitespace-nowrap text-muted-ink tabular-nums`}>{formatServerTime(e.atMs)}</td>
                  <th scope="row" className={`${td} font-medium whitespace-nowrap`}>
                    {d.action}
                  </th>
                  <td className={`${td} min-w-56 [overflow-wrap:anywhere]`}>{d.actor}</td>
                  <td className={`${tdText} min-w-56 [overflow-wrap:anywhere]`}>{d.target}</td>
                  <td className={`${tdText} min-w-32`}>{d.detail || "—"}</td>
                </tr>
              );
            })}
          </DataTable>
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-ink">{items.length} events shown.</p>
            {events.hasNextPage ? (
              <Button size="sm" loading={events.isFetchingNextPage} onClick={() => void events.fetchNextPage()}>
                Load 50 more
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
