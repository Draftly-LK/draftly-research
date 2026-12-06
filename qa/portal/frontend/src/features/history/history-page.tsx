// P09 Review history `/history` (FR-016, FR-038; P09-1, P09-2). Only the user's own reviews, from
// the existing live listener: no extra reads. Reviews whose assignment was revoked are shown
// read-only and labelled; their question text is not readable any more (rules), so only the
// review itself is shown.
import { fromStored, IRAC_KEYS } from "@draftly-portal/contract";
import { CircleCheck, History, Lock, Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useReviewerData, useReviewerDataStore } from "@/app/reviewer-data/reviewer-data-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import type { ReviewStatus } from "@/lib/firestore/model";
import { formatServerTime } from "@/lib/format";
import { questionPath } from "@/lib/reviewer-data/queue";

type Filter = "all" | "draft" | "submitted" | "revoked";
const FILTERS: Array<[Filter, string]> = [
  ["all", "All"],
  ["draft", "Drafts"],
  ["submitted", "Submitted"],
  ["revoked", "No longer assigned"],
];

export function HistoryPage() {
  const { assignments, reviews } = useReviewerData();
  const store = useReviewerDataStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [viewing, setViewing] = useState<ReviewStatus | null>(null);
  const activeKeys = useMemo(
    () =>
      new Set(
        assignments.state === "ready"
          ? assignments.items.filter((a) => a.active).map((a) => `${a.datasetVersion}/${a.questionId}`)
          : [],
      ),
    [assignments],
  );
  const versions = useMemo(
    () => (reviews.state === "ready" ? [...new Set(reviews.items.map((r) => r.datasetVersion))].sort() : []),
    [reviews],
  );
  const [version, setVersion] = useState<string | null>(null);
  const current = version && versions.includes(version) ? version : (versions.at(-1) ?? null);

  if (assignments.state === "loading" || reviews.state === "loading") {
    return (
      <div role="status" className="mx-auto flex max-w-[1240px] flex-col gap-3 px-4 py-10 sm:px-6">
        <span className="sr-only">Loading your review history…</span>
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (assignments.state === "error" || reviews.state === "error") {
    const code =
      assignments.state === "error" ? assignments.code : reviews.state === "error" ? reviews.code : "unknown";
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
        <ErrorState
          title="Your review history could not be loaded"
          code={code}
          action={<Button onClick={() => store?.retry()}>Try again</Button>}
        />
      </div>
    );
  }

  const assigned = (r: ReviewStatus) => activeKeys.has(`${r.datasetVersion}/${r.questionId}`);
  const rows = reviews.items
    .filter((r) => r.datasetVersion === current)
    .filter((r) => (filter === "all" ? true : filter === "revoked" ? !assigned(r) : r.state === filter && assigned(r)))
    .sort((a, b) => (a.questionId < b.questionId ? -1 : 1));

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-ink">Review history</h1>
      {reviews.items.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={History} title="No reviews yet">
            Reviews appear here once you save a draft or submit a question.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-4">
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1 text-sm font-medium text-ink">Show</legend>
              {FILTERS.map(([f, label]) => (
                <Button key={f} size="sm" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {label}
                </Button>
              ))}
            </fieldset>
            {versions.length > 1 ? (
              <div className="flex flex-col gap-1">
                <label htmlFor="history-dataset" className="text-sm font-medium text-ink">
                  Dataset
                </label>
                <select
                  id="history-dataset"
                  className="min-h-10 rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
                  value={current ?? ""}
                  onChange={(e) => setVersion(e.target.value)}
                >
                  {versions.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="mt-4 overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-muted-ink">
                  <th scope="col" className="px-4 py-3 font-medium">
                    ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Verdict
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Submitted
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 text-left font-semibold text-ink">
                      {r.questionId}
                    </th>
                    <td className="px-4 py-3 text-ink">{r.body.verdict || "—"}</td>
                    <td className="px-4 py-3">
                      {!assigned(r) ? (
                        <StatusBadge icon={Lock} tone="warning">
                          {r.state === "submitted"
                            ? "No longer assigned (submitted)"
                            : "No longer assigned (draft kept)"}
                        </StatusBadge>
                      ) : r.state === "submitted" ? (
                        <StatusBadge icon={CircleCheck} tone="success">
                          Submitted
                        </StatusBadge>
                      ) : (
                        <StatusBadge icon={Pencil} tone="info">
                          Draft
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink tabular-nums">{formatServerTime(r.submittedAtMs)}</td>
                    <td className="px-4 py-3 text-right">
                      {assigned(r) ? (
                        <Link
                          to={questionPath(r)}
                          className={buttonClass("secondary", "sm")}
                          aria-label={`Open ${r.questionId}`}
                        >
                          Open
                        </Link>
                      ) : (
                        <Button size="sm" onClick={() => setViewing(r)} aria-label={`View ${r.questionId}`}>
                          View
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-ink">No reviews match this filter.</p>
            ) : null}
          </div>
        </>
      )}
      {viewing ? <ReviewView review={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

/** Read-only view of a stored review whose question is no longer readable (P09-2). */
function ReviewView({ review, onClose }: { review: ReviewStatus; onClose: () => void }) {
  const f = fromStored(review.body, Object.keys(review.body.labels));
  const rows: Array<[string, string]> = [
    ["Status", review.state === "submitted" ? `Submitted ${formatServerTime(review.submittedAtMs)}` : "Draft (kept)"],
    ["Can statutes alone answer the question?", f.statutesOnly || "—"],
    ["Verdict", f.verdict || "—"],
    ["Suggestion or unresolved issue", f.note || "—"],
    ...Object.entries(f.labels).map(([id, label]): [string, string] => [`Label for ${id}`, label]),
    ...IRAC_KEYS.filter((k) => f.suggestions[k]?.trim()).map((k): [string, string] => [
      `Suggestion for ${k}`,
      f.suggestions[k] ?? "",
    ]),
    ...Object.entries(f.suggestions)
      .filter(([k, t]) => !(IRAC_KEYS as readonly string[]).includes(k) && t.trim())
      .map(([k, t]): [string, string] => [`Suggestion for ${k}`, t]),
    ...f.missing.map((m, i): [string, string] => [
      `Missing source ${i + 1}`,
      `${m.citation || "(no citation)"}: ${m.reason}`,
    ]),
  ];
  return (
    <Dialog open onClose={onClose} title={`${review.questionId} (read-only)`}>
      <p className="mb-3 text-sm text-muted-ink">
        This question is no longer assigned to you. Your saved work is kept and cannot be changed here.
      </p>
      <dl className="flex flex-col divide-y divide-border">
        {rows.map(([k, val]) => (
          <div key={k} className="grid gap-1 py-2 sm:grid-cols-3">
            <dt className="text-sm text-muted-ink">{k}</dt>
            <dd className="text-sm whitespace-pre-wrap text-ink sm:col-span-2">{val}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
