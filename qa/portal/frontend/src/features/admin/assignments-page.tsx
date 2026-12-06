// P14 Assignments `/admin/assignments` (FR-040, FR-046; P14-1 to P14-4; F7).
// Choose a dataset and a reviewer, paste question IDs or pick them, preview (new, already
// assigned, revoked earlier, unknown), then assign one batch per question with a progress bar and
// a final summary. Revoking asks for confirmation and keeps the reviewer's draft or submission.
// Question picking shows ID, matter and number of citations only: never research status or agent
// labels (LQ-02, FR-025).
import { MAX_ASSIGN_BATCH, parseQuestionIds } from "@draftly-portal/contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, ClipboardList, Lock, Pencil, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  previewSummary,
  runSequential,
  type AssignmentRow,
  type DatasetSummary,
  type PreviewItem,
  type QuestionSummary,
  type RunSummary,
} from "@/lib/admin/model";
import { errorCode } from "@/lib/errors";
import { formatServerTime } from "@/lib/format";
import {
  adminKeys,
  DataTable,
  DatasetSelect,
  failureHint,
  PageHeader,
  QueryProblem,
  rowClass,
  TableSkeleton,
  td,
  th,
  useAdminUid,
  useChosenDataset,
  useDatasets,
  useUsers,
} from "./common";

const KIND_TEXT: Record<PreviewItem["kind"], string> = {
  new: "New",
  assigned: "Already assigned (skipped)",
  revoked: "Revoked earlier (cannot be reassigned, LQ-07)",
  unknown: "Unknown ID (not in this dataset)",
};

export function AssignmentsPage() {
  const datasets = useDatasets();
  const users = useUsers();
  const { chosen, choose } = useChosenDataset(datasets.data);
  const [params, setParams] = useSearchParams();
  const reviewers = (users.data ?? [])
    .filter((u) => u.status === "active" && u.reviewerId !== null && !u.adminRole)
    .sort((a, b) => (a.reviewerId ?? "").localeCompare(b.reviewerId ?? ""));
  const reviewerUid = params.get("reviewer") ?? "";
  const reviewer = (users.data ?? []).find((u) => u.uid === reviewerUid) ?? null;
  const selectId = useId();

  const header = (
    <PageHeader title="Assignments">
      Give reviewers questions from one dataset version, and revoke them. Each assignment is recorded in the audit
      history. Revoking never deletes a reviewer&apos;s draft or submitted review.
    </PageHeader>
  );
  if (datasets.isPending || users.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <TableSkeleton label="Loading datasets and reviewers…" />
      </div>
    );
  }
  if (datasets.isError || users.isError) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryProblem
          title="Assignments could not be loaded"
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
        <EmptyState icon={ClipboardList} title="No dataset has been imported">
          Questions can be assigned once the operator has imported a dataset.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {header}
      <div className="flex flex-wrap items-end gap-4">
        <DatasetSelect datasets={datasets.data} value={chosen.datasetVersion} onChange={choose} />
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="text-sm font-medium text-ink">
            Reviewer
          </label>
          <select
            id={selectId}
            className="min-h-10 min-w-56 rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
            value={reviewerUid}
            onChange={(e) =>
              setParams(
                (p) => {
                  if (e.target.value) p.set("reviewer", e.target.value);
                  else p.delete("reviewer");
                  return p;
                },
                { replace: true },
              )
            }
          >
            <option value="">Choose a reviewer…</option>
            {reviewers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.reviewerId} · {u.email}
              </option>
            ))}
            {reviewer && !reviewers.includes(reviewer) ? (
              <option value={reviewer.uid}>
                {reviewer.reviewerId ?? "—"} · {reviewer.email} ({reviewer.status})
              </option>
            ) : null}
          </select>
        </div>
      </div>

      {chosen.state !== "active" ? (
        <p className="rounded-ui border border-amber/40 bg-amber-bg px-4 py-3 text-sm text-ink">
          This dataset version is {chosen.state}. Only active versions can receive new assignments.
        </p>
      ) : null}

      {!reviewer ? (
        <EmptyState icon={UserRound} title="Choose a reviewer" headingLevel={2}>
          {reviewers.length === 0
            ? "There are no active reviewers yet. Approve accounts on the Reviewers page first."
            : "Pick a reviewer to see and change their assignments in this dataset version."}
        </EmptyState>
      ) : (
        <>
          {chosen.state === "active" && reviewer.status === "active" ? (
            <AddQuestions key={`${chosen.datasetVersion}/${reviewer.uid}`} dataset={chosen} uid={reviewer.uid} />
          ) : reviewer.status !== "active" ? (
            <p className="text-sm text-muted-ink">
              {reviewer.email} is {reviewer.status}; new questions can be assigned only to active reviewers.
            </p>
          ) : null}
          <CurrentAssignments
            datasetVersion={chosen.datasetVersion}
            uid={reviewer.uid}
            label={reviewer.reviewerId ?? reviewer.email}
          />
        </>
      )}
    </div>
  );
}

function AddQuestions({ dataset, uid }: { dataset: DatasetSummary; uid: string }) {
  const backend = useAdminBackend();
  const client = useQueryClient();
  const me = useAdminUid();
  const fieldId = useId();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<PreviewItem[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [picking, setPicking] = useState(false);
  const stop = useRef(false);
  const parsed = parseQuestionIds(text);
  const running = progress !== null && summary === null;

  const check = async () => {
    setProblem("");
    setSummary(null);
    if (parsed.ids.length === 0) return setProblem("Enter at least one question ID.");
    if (parsed.ids.length > MAX_ASSIGN_BATCH) {
      return setProblem(`Assign at most ${MAX_ASSIGN_BATCH} questions at a time.`);
    }
    setChecking(true);
    try {
      setPreview(await backend.preview(dataset.datasetVersion, uid, parsed.ids));
    } catch (error) {
      setProblem(`The questions could not be checked. ${failureHint(errorCode(error))} Reference: ${errorCode(error)}`);
    } finally {
      setChecking(false);
    }
  };

  const toAssign = (preview ?? []).filter((p) => p.kind === "new" && p.question);
  const assign = async () => {
    stop.current = false;
    setSummary(null);
    setProgress({ done: 0, total: toAssign.length });
    const result = await runSequential(
      toAssign.map((p) => ({ id: p.questionId, question: p.question as QuestionSummary })),
      (item) => backend.assign(me, dataset, uid, item.question),
      (done, total) => setProgress({ done, total }),
      () => stop.current,
    );
    setSummary(result);
    setPreview(null);
    if (result.failed.length === 0) setText("");
    else setText(result.failed.map((f) => f.id).join("\n"));
    void client.invalidateQueries({ queryKey: adminKeys.assignments(dataset.datasetVersion, uid) });
    void client.invalidateQueries({ queryKey: ["admin", "progress"] });
  };

  const counts = preview ? previewSummary(preview) : null;
  return (
    <section aria-labelledby="add-title" className="flex flex-col gap-4">
      <h2 id="add-title" className="text-xl font-semibold text-ink">
        Add questions
      </h2>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          Question IDs
        </label>
        <textarea
          id={fieldId}
          rows={3}
          value={text}
          disabled={running}
          onChange={(e) => {
            setText(e.target.value);
            setPreview(null);
          }}
          placeholder="M001-Q01, M012-Q03"
          aria-describedby={`${fieldId}-hint`}
          className="w-full max-w-2xl rounded-control border border-border-control bg-surface p-2 font-mono text-sm"
        />
        <p id={`${fieldId}-hint`} className="text-xs text-muted-ink">
          Separate IDs with commas, spaces or new lines.
          {parsed.duplicates ? ` ${parsed.duplicates} repeated ID(s) ignored.` : ""}
          {parsed.invalid.length ? ` Not valid IDs: ${parsed.invalid.join(", ")}.` : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setPicking(true)} disabled={running}>
          Choose from list
        </Button>
        <Button onClick={() => void check()} loading={checking} disabled={running}>
          Check {parsed.ids.length || ""} {parsed.ids.length === 1 ? "question" : "questions"}
        </Button>
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-red">
          {problem}
        </p>
      ) : null}

      {preview && counts ? (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm text-ink">
            Preview: {counts.new} new · {counts.assigned} already assigned · {counts.revoked} revoked earlier ·{" "}
            {counts.unknown} unknown
          </p>
          <DataTable
            caption="Preview of the questions to assign"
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
                <th scope="col" className={th}>
                  Result
                </th>
              </>
            }
          >
            {preview.map((p) => (
              <tr key={p.questionId} className={rowClass}>
                <th scope="row" className={`${td} font-medium`}>
                  {p.questionId}
                </th>
                <td className={td}>{p.question?.matter ?? "—"}</td>
                <td className={`${td} text-right tabular-nums`}>{p.question?.citationIds.length ?? "—"}</td>
                <td className={td}>{KIND_TEXT[p.kind]}</td>
              </tr>
            ))}
          </DataTable>
          <div>
            <Button variant="primary" disabled={toAssign.length === 0} onClick={() => void assign()}>
              Assign {toAssign.length} {toAssign.length === 1 ? "question" : "questions"}
            </Button>
          </div>
        </div>
      ) : null}

      {progress ? (
        <div className="flex max-w-xl flex-col gap-2">
          <Progress
            value={progress.done}
            max={progress.total}
            label={`${progress.done} of ${progress.total} assigned`}
          />
          {running ? (
            <div>
              <Button size="sm" onClick={() => (stop.current = true)}>
                Stop after the current question
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {summary ? <SummaryNote summary={summary} /> : null}
      {picking ? (
        <PickDialog
          datasetVersion={dataset.datasetVersion}
          already={new Set(parsed.ids)}
          onClose={() => setPicking(false)}
          onAdd={(ids) => {
            setPicking(false);
            setPreview(null);
            setText((t) => [t.trim(), ...ids].filter(Boolean).join("\n"));
          }}
        />
      ) : null}
    </section>
  );
}

function SummaryNote({ summary }: { summary: RunSummary }) {
  return (
    <div role="status" className="flex max-w-2xl flex-col gap-1 rounded-ui border border-border bg-surface p-4 text-sm">
      <p className="font-medium text-ink">
        {summary.created.length} assigned · {summary.skipped.length} skipped · {summary.failed.length} failed
      </p>
      {summary.skipped.map((s) => (
        <p key={s.id} className="text-muted-ink">
          {s.id}: {s.reason}
        </p>
      ))}
      {summary.failed.map((f) => (
        <p key={f.id} className="text-red">
          {f.id}: not assigned (reference {f.code}). The ID is back in the box so you can try again.
        </p>
      ))}
    </div>
  );
}

function PickDialog({
  datasetVersion,
  already,
  onClose,
  onAdd,
}: {
  datasetVersion: string;
  already: ReadonlySet<string>;
  onClose: () => void;
  onAdd: (ids: string[]) => void;
}) {
  const backend = useAdminBackend();
  const [pages, setPages] = useState<QuestionSummary[]>([]);
  const [next, setNext] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const load = async () => {
    setBusy(true);
    setProblem("");
    try {
      const page = await backend.questionPage(datasetVersion, next ?? null);
      setPages((p) => [...p, ...page.items]);
      setNext(page.next);
    } catch (error) {
      setProblem(`Questions could not be loaded. ${failureHint(errorCode(error))} Reference: ${errorCode(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    void load(); // first page when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Choose questions"
      className="w-[min(48rem,calc(100vw-2rem))]"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={picked.size === 0} onClick={() => onAdd([...picked])}>
            Add {picked.size} {picked.size === 1 ? "question" : "questions"}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted-ink">
        Questions in dataset order. Only the ID, matter and number of citations are shown.
      </p>
      <fieldset className="flex flex-col">
        <legend className="sr-only">Questions</legend>
        {pages.map((q) => {
          const disabled = already.has(q.id);
          return (
            <label
              key={q.id}
              className="flex min-h-10 items-center gap-3 border-b border-border px-1 text-sm last:border-b-0"
            >
              <input
                type="checkbox"
                className="size-4"
                disabled={disabled}
                checked={disabled || picked.has(q.id)}
                onChange={(e) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(q.id);
                    else n.delete(q.id);
                    return n;
                  })
                }
              />
              <span className="w-28 font-medium">{q.id}</span>
              <span className="w-24 text-muted-ink">{q.matter}</span>
              <span className="text-muted-ink tabular-nums">{q.citationIds.length} citations</span>
            </label>
          );
        })}
      </fieldset>
      {busy ? <p className="mt-2 text-sm text-muted-ink">Loading…</p> : null}
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-red">
          {problem}
        </p>
      ) : null}
      {next && !busy ? (
        <div className="mt-3">
          <Button size="sm" onClick={() => void load()}>
            Load 50 more
          </Button>
        </div>
      ) : null}
    </Dialog>
  );
}

const REVIEW_BADGE = {
  none: { icon: ClipboardList, tone: "neutral", label: "Not started" },
  draft: { icon: Pencil, tone: "warning", label: "Draft" },
  submitted: { icon: CircleCheck, tone: "success", label: "Submitted" },
} as const;

function CurrentAssignments({ datasetVersion, uid, label }: { datasetVersion: string; uid: string; label: string }) {
  const backend = useAdminBackend();
  const client = useQueryClient();
  const me = useAdminUid();
  const rows = useQuery({
    queryKey: adminKeys.assignments(datasetVersion, uid),
    queryFn: () => backend.assignmentsOf(datasetVersion, uid),
  });
  const [revoking, setRevoking] = useState<AssignmentRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const revoke = async (row: AssignmentRow) => {
    setBusy(true);
    const outcome = await backend
      .revoke(me, row.id)
      .catch((e: unknown) => ({ kind: "failed" as const, code: errorCode(e) }));
    setBusy(false);
    setRevoking(null);
    setMessage(
      outcome.kind === "created"
        ? `${row.questionId} revoked for ${label}. Their saved work is kept.`
        : outcome.kind === "skipped"
          ? `${row.questionId} was ${outcome.reason}.`
          : `${row.questionId} could not be revoked. ${failureHint(outcome.code)} Reference: ${outcome.code}`,
    );
    void client.invalidateQueries({ queryKey: adminKeys.assignments(datasetVersion, uid) });
    void client.invalidateQueries({ queryKey: ["admin", "progress"] });
  };

  const active = rows.data?.filter((r) => r.active).length ?? 0;
  return (
    <section aria-labelledby="current-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="current-title" className="text-xl font-semibold text-ink">
          Assignments of {label}
          {rows.data ? (
            <span className="ml-2 text-base font-normal text-muted-ink">
              {active} active, {rows.data.length - active} revoked
            </span>
          ) : null}
        </h2>
        <Button size="sm" loading={rows.isFetching} onClick={() => void rows.refetch()}>
          Refresh
        </Button>
      </div>
      <p role="status" className="text-sm text-ink">
        {message}
      </p>
      {rows.isPending ? (
        <TableSkeleton label="Loading assignments…" />
      ) : rows.isError ? (
        <QueryProblem title="Assignments could not be loaded" error={rows.error} onRetry={() => void rows.refetch()} />
      ) : rows.data.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No assignments in this dataset version" headingLevel={3} />
      ) : (
        <DataTable
          caption={`Assignments of ${label}`}
          head={
            <>
              <th scope="col" className={th}>
                Question
              </th>
              <th scope="col" className={th}>
                Assignment
              </th>
              <th scope="col" className={th}>
                Review
              </th>
              <th scope="col" className={th}>
                Assigned
              </th>
              <th scope="col" className={th}>
                Review updated
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </>
          }
        >
          {rows.data.map((r) => {
            const badge = REVIEW_BADGE[r.reviewState];
            return (
              <tr key={r.id} className={rowClass}>
                <th scope="row" className={`${td} font-medium`}>
                  {r.questionId}
                </th>
                <td className={td}>
                  {r.active ? (
                    "Active"
                  ) : (
                    <StatusBadge icon={Lock} tone="neutral">
                      Revoked
                    </StatusBadge>
                  )}
                </td>
                <td className={td}>
                  <StatusBadge icon={badge.icon} tone={badge.tone}>
                    {badge.label}
                  </StatusBadge>
                </td>
                <td className={`${td} whitespace-nowrap text-muted-ink tabular-nums`}>
                  {formatServerTime(r.assignedAtMs)}
                </td>
                <td className={`${td} whitespace-nowrap text-muted-ink tabular-nums`}>
                  {formatServerTime(r.reviewUpdatedAtMs)}
                </td>
                <td className={td}>
                  {r.active ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Revoke ${r.questionId}`}
                      onClick={() => {
                        setMessage("");
                        setRevoking(r);
                      }}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
      {revoking ? (
        <Dialog
          open
          onClose={() => setRevoking(null)}
          title={`Revoke ${revoking.questionId}?`}
          footer={
            <>
              <Button data-initial-focus onClick={() => setRevoking(null)} disabled={busy}>
                Keep assignment
              </Button>
              <Button variant="destructive" loading={busy} onClick={() => void revoke(revoking)}>
                Revoke
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">
            {label} loses access to {revoking.questionId} at once; an open page becomes read-only and the question text
            is removed from it. Their{" "}
            {revoking.reviewState === "none" ? "future work" : `${revoking.reviewState} review`} is kept. A revoked
            question cannot be assigned to the same reviewer again (LQ-07).
          </p>
        </Dialog>
      ) : null}
    </section>
  );
}
