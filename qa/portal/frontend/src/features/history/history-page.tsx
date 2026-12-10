// P09 Review history `/history` (FR-016, FR-038; P09-1, P09-2). Only the user's own reviews, from
// the existing live listener: no extra reads. Reviews whose assignment was revoked are shown
// read-only and labelled; their question text is not readable any more (rules), so only the
// review itself is shown.
import { fromStored, IRAC_KEYS } from "@draftly-portal/contract";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Download, History, Lock, Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useReviewerData, useReviewerDataStore } from "@/app/reviewer-data/reviewer-data-provider";
import { useSession } from "@/app/session/session-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorCode } from "@/lib/errors";
import { datasetQuery, questionQuery } from "@/lib/firestore/datasets-repo";
import type { Assignment, ReviewStatus } from "@/lib/firestore/model";
import { formatServerTime, shortVersion } from "@/lib/format";
import { buildOwnExport } from "@/lib/reviewer-data/own-export";
import { questionPath } from "@/lib/reviewer-data/queue";

type Filter = "all" | "draft" | "submitted" | "revoked";
const FILTERS: Array<[Filter, string]> = [
  ["all", "All"],
  ["draft", "Draft"],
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
            <div className="flex flex-col gap-1">
              <label htmlFor="history-status" className="text-sm font-medium text-ink">
                Show
              </label>
              <select
                id="history-status"
                className="min-h-10 rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
                value={filter}
                onChange={(e) => {
                  const next = FILTERS.find(([f]) => f === e.target.value);
                  if (next) setFilter(next[0]);
                }}
              >
                {FILTERS.map(([f, label]) => (
                  <option key={f} value={f}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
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
                    <option key={v} value={v} title={v}>
                      {shortVersion(v)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="relative mt-4 overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full border-collapse text-center text-sm">
              <thead>
                <tr className="text-center text-muted-ink">
                  <th scope="col" className="px-4 py-3 font-medium">
                    ID
                  </th>
                  <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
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
                    <th scope="row" className="px-4 py-3 text-center font-semibold whitespace-nowrap text-ink">
                      {r.questionId}
                    </th>
                    <td className="hidden px-4 py-3 text-ink sm:table-cell">{r.body.verdict || "—"}</td>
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
                    <td className="px-4 py-3 whitespace-nowrap text-ink tabular-nums">
                      {formatServerTime(r.submittedAtMs)}
                    </td>
                    <td className="px-4 py-3">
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
          {current ? (
            <OwnExport key={current} datasetVersion={current} reviews={reviews.items} assignments={assignments.items} />
          ) : null}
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

/**
 * P09-3: download the user's own submitted reviews in the legacy JSON or CSV format. Since Phase 09
 * an assignment carries its question's matter and position, so reviews on revoked assignments are
 * included without reading the question (which the rules deny). Only revoked assignments created
 * before that change cannot be placed; they are counted and left out. Nothing is stored in the browser.
 */
function OwnExport({
  datasetVersion,
  reviews,
  assignments,
}: {
  datasetVersion: string;
  reviews: readonly ReviewStatus[];
  assignments: readonly Assignment[];
}) {
  const session = useSession();
  const client = useQueryClient();
  const [busy, setBusy] = useState<"" | "json" | "csv">("");
  const [message, setMessage] = useState("");
  const reviewerId =
    session.status === "signed-in" && session.profile.state === "ready" ? session.profile.reviewerId : null;
  const submitted = reviews.filter((r) => r.datasetVersion === datasetVersion && r.state === "submitted");
  if (!reviewerId || submitted.length === 0) return null;

  const download = async (format: "json" | "csv") => {
    setBusy(format);
    setMessage("");
    try {
      // Read a question only when its assignment is active and does not carry the placement itself.
      const needsQuestion = assignments.filter(
        (a) => a.active && a.datasetVersion === datasetVersion && (a.matter === undefined || a.order === undefined),
      );
      const wanted = submitted.filter((r) => needsQuestion.some((a) => a.questionId === r.questionId));
      const [meta, ...questions] = await Promise.all([
        client.fetchQuery(datasetQuery(datasetVersion)),
        ...wanted.map((r) => client.fetchQuery(questionQuery(datasetVersion, r.questionId))),
      ]);
      const out = buildOwnExport({
        reviewerId,
        dataset: {
          datasetVersion,
          corpusFingerprint: meta.corpusFingerprint,
          draftVersion: meta.draftVersion,
          guidelineVersion: meta.guidelineVersion,
        },
        reviews,
        assignments,
        questions: new Map(questions.map((q) => [q.id, { matter: q.matter, order: q.order }])),
      });
      const file = out[format];
      const url = URL.createObjectURL(
        new Blob([file.text], { type: format === "json" ? "application/json" : "text/csv;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setMessage(
        `Downloaded ${file.name} with ${out.included} submitted ${out.included === 1 ? "review" : "reviews"}.` +
          (out.leftOut
            ? ` ${out.leftOut} submitted ${out.leftOut === 1 ? "review is" : "reviews are"} left out because they come from an older assignment that is no longer yours; the research team's export still includes ${out.leftOut === 1 ? "it" : "them"}.`
            : ""),
      );
    } catch (error) {
      setMessage(`The download could not be prepared. Reference: ${errorCode(error)}`);
    } finally {
      setBusy("");
    }
  };

  return (
    <section aria-labelledby="own-export-title" className="mt-8 flex flex-col gap-3">
      <h2 id="own-export-title" className="text-xl font-semibold text-ink">
        Download my submitted reviews
      </h2>
      <p className="max-w-[var(--reading-measure)] text-sm text-muted-ink">
        Your own submitted reviews for this dataset version, in the same JSON and CSV formats as the earlier review
        tool. Drafts are not included. Keep the file private: it contains unpublished research work.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void download("json")} loading={busy === "json"} disabled={busy !== ""}>
          <Download aria-hidden="true" className="size-4" strokeWidth={1.5} />
          JSON
        </Button>
        <Button onClick={() => void download("csv")} loading={busy === "csv"} disabled={busy !== ""}>
          <Download aria-hidden="true" className="size-4" strokeWidth={1.5} />
          CSV
        </Button>
      </div>
      <p role="status" className="text-sm text-ink">
        {message}
      </p>
    </section>
  );
}
