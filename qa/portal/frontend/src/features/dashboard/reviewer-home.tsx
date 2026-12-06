// P05 reviewer dashboard (UI_UX_SPECIFICATION.md; FR-010, FR-011, FR-016, NFR-11).
// Status comes from the two live listeners; question text from the assigned question documents,
// read once per session through TanStack Query and reused by the workspace (P05-7).
import { useQueries } from "@tanstack/react-query";
import {
  ArrowRight,
  CircleCheck,
  CircleDashed,
  ClipboardList,
  CloudOff,
  Gauge,
  Pencil,
  RefreshCw,
  SearchX,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useReviewerData, useReviewerDataStore } from "@/app/reviewer-data/reviewer-data-provider";
import { useSession } from "@/app/session/session-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Progress } from "@/components/ui/progress";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorCode, problemOf } from "@/lib/errors";
import { questionQuery } from "@/lib/firestore/datasets-repo";
import {
  buildRows,
  continueTarget,
  currentDatasetVersion,
  datasetVersionsOf,
  filterRows,
  parseStatusFilter,
  progressOf,
  questionPath,
  STATUS_FILTERS,
  type QueueRow,
  type QuestionText,
  type RowStatus,
  type StatusFilter,
} from "./model";

const STILL_LOADING_MS = 10_000;

const FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  "not-started": "Not started",
  draft: "Draft",
  submitted: "Submitted",
};

const dateTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatServerTime(ms: number | null): string {
  return ms === null ? "—" : dateTime.format(ms);
}

export function RowStatusBadge({ status }: { status: RowStatus }) {
  if (status === "submitted")
    return (
      <StatusBadge icon={CircleCheck} tone="success">
        Submitted
      </StatusBadge>
    );
  if (status === "draft")
    return (
      <StatusBadge icon={Pencil} tone="info">
        Draft
      </StatusBadge>
    );
  return <StatusBadge icon={CircleDashed}>Not started</StatusBadge>;
}

export function ReviewerHome() {
  const session = useSession();
  const { assignments, reviews } = useReviewerData();
  const store = useReviewerDataStore();
  const [params, setParams] = useSearchParams();
  const profile = session.status === "signed-in" && session.profile.state === "ready" ? session.profile : null;

  const assignmentItems = useMemo(() => (assignments.state === "ready" ? assignments.items : []), [assignments]);
  const reviewItems = useMemo(() => (reviews.state === "ready" ? reviews.items : []), [reviews]);
  const versions = datasetVersionsOf(assignmentItems);
  const version = currentDatasetVersion(assignmentItems, params.get("dataset"));
  const active = useMemo(
    () => assignmentItems.filter((a) => a.active && a.datasetVersion === version),
    [assignmentItems, version],
  );

  const questions = useQueries({
    queries: active.map((a) => ({ ...questionQuery(a.datasetVersion, a.questionId), enabled: version !== null })),
  });
  const textOf = (questionId: string): QuestionText => {
    const i = active.findIndex((a) => a.questionId === questionId);
    const q = questions[i];
    if (!q || q.isPending) return { state: "loading" };
    if (q.isError) return { state: "error", code: errorCode(q.error) };
    return { state: "ready", question: q.data.question, matter: q.data.matter };
  };

  const rows = version ? buildRows(assignmentItems, reviewItems, version, textOf) : [];
  const status = parseStatusFilter(params.get("status"));
  const search = params.get("q") ?? "";
  const visible = filterRows(rows, status, search);
  const progress = progressOf(rows);
  const target = continueTarget(rows, profile?.lastQuestion);

  const setParam = (key: string, value: string | null) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const loading = assignments.state === "loading" || reviews.state === "loading";
  const failure = assignments.state === "error" ? assignments.code : reviews.state === "error" ? reviews.code : null;
  const malformed =
    (assignments.state === "ready" ? assignments.malformed : 0) + (reviews.state === "ready" ? reviews.malformed : 0);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Your reviews</h1>
          <p className="mt-2 text-base text-muted-ink">Reviewer {profile?.reviewerId ?? "—"}</p>
        </div>
        {version ? (
          <DatasetLabel versions={versions} version={version} onChange={(v) => setParam("dataset", v)} />
        ) : null}
      </div>

      <div className="mt-8">
        {failure ? (
          <DashboardError code={failure} onRetry={() => store?.retry()} />
        ) : loading ? (
          <DashboardSkeleton onRetry={() => store?.retry()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No questions are assigned to you yet">
            The research team will assign them. Assigned questions appear here as soon as they are assigned; you
            don&apos;t need to reload the page.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 md:grid-cols-2">
              <section aria-labelledby="progress-title" className="rounded-card border border-border bg-surface p-6">
                <h2 id="progress-title" className="text-sm font-medium text-muted-ink">
                  Progress
                </h2>
                <div className="mt-2">
                  <Progress
                    value={progress.submitted}
                    max={progress.total}
                    label={`${progress.submitted} / ${progress.total} submitted`}
                  />
                </div>
                <p className="mt-3 text-sm text-muted-ink tabular-nums">
                  {progress.drafts} {progress.drafts === 1 ? "draft" : "drafts"} · {progress.notStarted} not started
                </p>
              </section>
              <ContinueCard target={target} />
            </div>

            {malformed > 0 ? (
              <p
                role="status"
                className="flex items-center gap-2 rounded-ui border border-amber/40 bg-amber-bg px-4 py-3 text-sm text-amber-text"
              >
                <TriangleAlert aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
                {malformed === 1 ? "One record" : `${malformed} records`} could not be shown because the data is not in
                the expected format. Reference: malformed-data
              </p>
            ) : null}

            <section aria-labelledby="queue-title" className="flex flex-col gap-4">
              <h2 id="queue-title" className="text-xl font-semibold text-ink">
                Assigned questions
              </h2>
              <div className="flex flex-wrap items-end gap-4">
                <SearchInput
                  label="Find a question"
                  placeholder="Search by ID or question text"
                  className="w-full max-w-sm"
                  value={search}
                  onChange={(e) => setParam("q", e.target.value || null)}
                />
                <StatusFilterGroup value={status} onChange={(v) => setParam("status", v === "all" ? null : v)} />
              </div>
              <p role="status" className="sr-only">
                {visible.length} of {rows.length} questions shown
              </p>
              {visible.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title="No questions match"
                  headingLevel={3}
                  action={
                    <Button
                      onClick={() =>
                        setParams(
                          (prev) => {
                            const next = new URLSearchParams(prev);
                            next.delete("q");
                            next.delete("status");
                            return next;
                          },
                          { replace: true },
                        )
                      }
                    >
                      Clear search and filter
                    </Button>
                  }
                >
                  Try another ID or phrase, or show all statuses.
                </EmptyState>
              ) : (
                <QueueTable rows={visible} />
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function DatasetLabel({
  versions,
  version,
  onChange,
}: {
  versions: string[];
  version: string;
  onChange: (v: string) => void;
}) {
  if (versions.length <= 1) {
    return (
      <p className="text-compact text-muted-ink">
        Dataset <span className="font-medium break-all text-ink">{version}</span>
      </p>
    );
  }
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      Dataset
      <select
        value={version}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-10 rounded-control border border-border-control bg-surface px-3 text-sm"
      >
        {versions.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

function ContinueCard({ target }: { target: QueueRow | null }) {
  return (
    <section aria-labelledby="continue-title" className="rounded-card border border-border bg-surface p-6">
      <h2 id="continue-title" className="text-sm font-medium text-muted-ink">
        Continue
      </h2>
      {target ? (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
            {target.questionId}
            <RowStatusBadge status={target.status} />
          </p>
          <p className="mt-1 text-sm text-muted-ink">
            {target.status === "draft" ? `Saved ${formatServerTime(target.updatedAtMs)}` : "Not started yet"}
          </p>
          <Link to={questionPath(target)} className={`${buttonClass("primary")} mt-4`}>
            {target.status === "draft" ? "Resume review" : "Start review"}
            <ArrowRight aria-hidden="true" strokeWidth={1.5} />
          </Link>
        </>
      ) : (
        <p className="mt-2 flex items-center gap-2 text-base text-ink">
          <CircleCheck aria-hidden="true" className="size-5 text-success" strokeWidth={1.5} />
          All assigned questions are submitted.
        </p>
      )}
    </section>
  );
}

function StatusFilterGroup({ value, onChange }: { value: StatusFilter; onChange: (v: StatusFilter) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium text-ink">Show</legend>
      <div className="flex flex-wrap gap-1">
        {STATUS_FILTERS.map((f) => (
          <label
            key={f}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-control border border-border-control bg-surface px-3 text-sm font-medium text-ink select-none hover:bg-hover-bg has-checked:border-2 has-checked:border-forest has-checked:bg-selected-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name="status-filter"
              value={f}
              checked={value === f}
              onChange={() => onChange(f)}
              className="sr-only"
            />
            {value === f ? <CircleCheck aria-hidden="true" className="size-4" strokeWidth={1.5} /> : null}
            {FILTER_LABELS[f]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function QueueTable({ rows }: { rows: QueueRow[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Your assigned questions with review status</caption>
        <thead className="border-b border-border text-muted-ink">
          <tr>
            <th scope="col" className="h-11 px-4 font-medium">
              ID
            </th>
            <th scope="col" className="h-11 px-4 font-medium">
              Question
            </th>
            <th scope="col" className="h-11 px-4 font-medium">
              Status
            </th>
            <th scope="col" className="h-11 px-4 font-medium">
              Updated
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.assignmentId} className="border-b border-border last:border-b-0 hover:bg-hover-bg">
              <th scope="row" className="h-11 px-4 font-medium whitespace-nowrap">
                <Link to={questionPath(row)} className="rounded-ui text-ink underline-offset-4 hover:underline">
                  {row.questionId}
                </Link>
              </th>
              <td className="w-full max-w-0 min-w-56 px-4 py-2">
                <QuestionCell text={row.text} />
              </td>
              <td className="px-4 py-2">
                <RowStatusBadge status={row.status} />
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-muted-ink tabular-nums">
                {formatServerTime(row.updatedAtMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuestionCell({ text }: { text: QuestionText }) {
  if (text.state === "loading") {
    return (
      <span className="flex items-center gap-2">
        <Skeleton className="h-4 w-64" />
        <span className="sr-only">Loading question text</span>
      </span>
    );
  }
  if (text.state === "error") {
    return <span className="text-muted-ink">Question text unavailable. Reference: {text.code}</span>;
  }
  return <span className="block truncate text-ink">{text.question}</span>;
}

function DashboardSkeleton({ onRetry }: { onRetry: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), STILL_LOADING_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading your assigned questions…</span>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
      <Skeleton className="h-10 w-full max-w-sm" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-11" />
        ))}
      </div>
      {slow ? (
        <p className="flex items-center gap-3 text-sm text-muted-ink">
          Still loading…
          <Button size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Retry
          </Button>
        </p>
      ) : null}
    </div>
  );
}

function DashboardError({ code, onRetry }: { code: string; onRetry: () => void }) {
  const retry = <Button onClick={onRetry}>Try again</Button>;
  switch (problemOf(code)) {
    case "permission":
      return (
        <ErrorState title="We couldn't confirm your access" code={code} icon={ShieldAlert} action={retry}>
          Your account may have been suspended or changed. If this continues, contact the research team.
        </ErrorState>
      );
    case "offline":
      return (
        <ErrorState title="You're offline" code={code} icon={CloudOff} action={retry}>
          Your assigned questions will load when the connection returns.
        </ErrorState>
      );
    case "quota":
      return (
        <ErrorState title="The review service has reached its daily limit" code={code} icon={Gauge} action={retry}>
          Please try again later. Nothing you have saved is affected.
        </ErrorState>
      );
    default:
      return (
        <ErrorState title="Your assigned questions could not be loaded" code={code} action={retry}>
          Try again. If this continues, contact the research team and quote the reference.
        </ErrorState>
      );
  }
}
