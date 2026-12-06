// P12 Admin overview `/admin` (FR-041; P12-1 to P12-5). Totals and per-reviewer figures come from
// Firestore count() aggregation queries, loaded on demand (Refresh), never from live listeners.
// Question coverage loads only when asked, 50 questions at a time. No agent assessments or
// research status are shown (FR-025, LQ-02).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Database } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { derivedTotals, type CoverageRow } from "@/lib/admin/model";
import { errorCode } from "@/lib/errors";
import { formatServerTime } from "@/lib/format";
import {
  adminKeys,
  DataTable,
  DatasetSelect,
  PageHeader,
  QueryProblem,
  RefreshButton,
  rowClass,
  TableSkeleton,
  td,
  th,
  useChosenDataset,
  useDatasets,
  useUsers,
} from "./common";

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-border bg-surface p-4">
      <dt className="text-sm text-muted-ink">{label}</dt>
      <dd className="text-2xl font-semibold text-ink tabular-nums">{value}</dd>
      {hint ? <dd className="text-xs text-muted-ink">{hint}</dd> : null}
    </div>
  );
}

export function OverviewPage() {
  const backend = useAdminBackend();
  const client = useQueryClient();
  const datasets = useDatasets();
  const users = useUsers();
  const { chosen, choose } = useChosenDataset(datasets.data);
  const v = chosen?.datasetVersion ?? "";
  const progress = useQuery({
    queryKey: adminKeys.progress(v),
    queryFn: () => backend.progress(v, users.data ?? []),
    enabled: Boolean(v) && users.isSuccess,
  });

  const header = (
    <PageHeader
      title="Administration"
      actions={
        chosen && datasets.data ? (
          <>
            <DatasetSelect datasets={datasets.data} value={v} onChange={choose} />
            <RefreshButton
              busy={progress.isFetching || users.isFetching}
              updatedAtMs={progress.data?.refreshedAtMs ?? null}
              onClick={() => {
                void client.invalidateQueries({ queryKey: adminKeys.users });
                void client.invalidateQueries({ queryKey: adminKeys.progress(v) });
              }}
            />
          </>
        ) : null
      }
    >
      Research progress for one dataset version. Figures are counted on the server when the page opens or when you
      refresh; they do not update by themselves. All research content is unverified.
    </PageHeader>
  );

  if (datasets.isPending || users.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <TableSkeleton label="Loading research progress…" />
      </div>
    );
  }
  if (datasets.isError || users.isError) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryProblem
          title="Research progress could not be loaded"
          error={datasets.error ?? users.error}
          onRetry={() => {
            void datasets.refetch();
            void users.refetch();
          }}
        />
      </div>
    );
  }
  if (!chosen) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState icon={Database} title="No dataset has been imported">
          The operator imports research datasets with the dataset import command. Progress appears here once a dataset
          is active.
        </EmptyState>
      </div>
    );
  }

  const report = progress.data;
  const derived = report ? derivedTotals(report.totals) : null;
  return (
    <div className="flex flex-col gap-8">
      {header}
      <section aria-labelledby="progress-title" className="flex flex-col gap-4">
        <h2 id="progress-title" className="text-xl font-semibold text-ink">
          Research progress
        </h2>
        {progress.isError ? (
          <QueryProblem
            title="The counts could not be loaded"
            error={progress.error}
            onRetry={() => void progress.refetch()}
          />
        ) : !report || !derived ? (
          <TableSkeleton label="Counting assignments and reviews…" />
        ) : (
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Tile label="Active assignments" value={report.totals.activeAssignments} />
            <Tile label="Submitted reviews" value={report.totals.submitted} />
            <Tile label="Drafts" value={report.totals.drafts} />
            <Tile
              label="No review yet"
              value={derived.noReview}
              hint="Assignments, active or revoked, with no draft or submission"
            />
            <Tile label="Revoked assignments" value={derived.revoked} hint="Their reviews are kept" />
            <Tile label="Pending approvals" value={report.totals.pendingApprovals} hint="All datasets" />
          </dl>
        )}
        {report && report.totals.pendingApprovals > 0 ? (
          <p className="text-sm text-ink">
            <Link to="/admin/reviewers" className="font-medium underline underline-offset-4">
              Review {report.totals.pendingApprovals} pending{" "}
              {report.totals.pendingApprovals === 1 ? "account" : "accounts"}
            </Link>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="by-reviewer-title" className="flex flex-col gap-4">
        <h2 id="by-reviewer-title" className="text-xl font-semibold text-ink">
          By reviewer
        </h2>
        {!report ? (
          progress.isError ? null : (
            <TableSkeleton label="Loading reviewer progress…" />
          )
        ) : report.reviewers.length === 0 ? (
          <EmptyState icon={BarChart3} title="No approved reviewers yet" headingLevel={3}>
            Approve accounts on the Reviewers page, then assign questions to them.
          </EmptyState>
        ) : (
          <DataTable
            caption="Progress by reviewer for this dataset version"
            head={
              <>
                <th scope="col" className={th}>
                  Reviewer
                </th>
                <th scope="col" className={th}>
                  Account
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Active assignments
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Submitted
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Drafts
                </th>
                <th scope="col" className={th}>
                  Last activity
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {report.reviewers.map((r) => (
              <tr key={r.uid} className={rowClass}>
                <th scope="row" className={`${td} font-medium`}>
                  {r.reviewerId}
                </th>
                <td className={td}>{r.status === "active" ? "Active" : "Suspended"}</td>
                <td className={`${td} text-right tabular-nums`}>{r.activeAssignments}</td>
                <td className={`${td} text-right tabular-nums`}>{r.submitted}</td>
                <td className={`${td} text-right tabular-nums`}>{r.drafts}</td>
                <td className={`${td} whitespace-nowrap text-muted-ink tabular-nums`}>
                  {formatServerTime(r.lastActivityMs)}
                </td>
                <td className={td}>
                  <Link
                    to={`/admin/assignments?dataset=${encodeURIComponent(v)}&reviewer=${encodeURIComponent(r.uid)}`}
                    className={buttonClass("ghost", "sm")}
                    aria-label={`View assignments of ${r.reviewerId ?? "reviewer"}`}
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <Coverage key={v} datasetVersion={v} />
    </div>
  );
}

/** P12-3: on demand, 50 questions per page; two count() queries per question. */
function Coverage({ datasetVersion }: { datasetVersion: string }) {
  const backend = useAdminBackend();
  const [rows, setRows] = useState<CoverageRow[]>([]);
  const [next, setNext] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const started = next !== undefined;
  const load = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const page = await backend.coverage(datasetVersion, started ? next : null);
      setRows((r) => [...r, ...page.items]);
      setNext(page.next);
    } catch (error) {
      setProblem(errorCode(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="coverage-title" className="flex flex-col gap-4">
      <h2 id="coverage-title" className="text-xl font-semibold text-ink">
        By question
      </h2>
      {!started ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-ink">
            Shows how many reviewers hold each question and how many submitted it. Loads 50 questions at a time (about
            150 document reads per page).
          </p>
          <Button onClick={() => void load()} loading={busy}>
            Load question coverage
          </Button>
        </div>
      ) : (
        <>
          <DataTable
            caption="Assignments and submitted reviews per question"
            head={
              <>
                <th scope="col" className={th}>
                  Question
                </th>
                <th scope="col" className={th}>
                  Matter
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Citations
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Active assignments
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Submitted
                </th>
              </>
            }
          >
            {rows.map((q) => (
              <tr key={q.id} className={rowClass}>
                <th scope="row" className={`${td} font-medium`}>
                  {q.id}
                </th>
                <td className={td}>{q.matter}</td>
                <td className={`${td} text-right tabular-nums`}>{q.citationIds.length}</td>
                <td className={`${td} text-right tabular-nums`}>{q.activeAssignments}</td>
                <td className={`${td} text-right tabular-nums`}>{q.submitted}</td>
              </tr>
            ))}
          </DataTable>
          <p className="text-sm text-muted-ink">{rows.length} questions shown.</p>
          {next ? (
            <div>
              <Button onClick={() => void load()} loading={busy}>
                Load 50 more
              </Button>
            </div>
          ) : null}
        </>
      )}
      {problem ? (
        <p role="alert" className="text-sm text-red">
          Question coverage could not be loaded. Reference: {problem}
        </p>
      ) : null}
    </section>
  );
}
