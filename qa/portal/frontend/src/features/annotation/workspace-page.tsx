// P06 annotation workspace `/review/:datasetVersion/:questionId` (UI_UX_SPECIFICATION.md P06 to
// P08; FR-010 to FR-016, FR-020 to FR-025, FR-030 to FR-038).
// Data: the question from TanStack Query (immutable, usually already cached by the dashboard), the
// review and assignment from the two live listeners (no extra reads), statute sources from the
// corpus source. Edits go through the ReviewEditor (autosave D3, conflicts F4, submit F3).
import { limitProblem, type QuestionDoc, type ReviewFields, type ValidationProblem } from "@draftly-portal/contract";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  ListOrdered,
  Lock,
  Quote,
  Save,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";
import { useReviewerData } from "@/app/reviewer-data/reviewer-data-provider";
import { useSession } from "@/app/session/session-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { errorCode, problemOf } from "@/lib/errors";
import { questionQuery } from "@/lib/firestore/datasets-repo";
import { setLastQuestion } from "@/lib/firestore/reviewer-backend";
import { formatServerTime } from "@/lib/format";
import {
  buildRows,
  parseStatusFilter,
  questionPath,
  type QuestionText,
  type StatusFilter,
} from "@/lib/reviewer-data/queue";
import { useMediaQuery } from "@/lib/use-media-query";
import { ConflictDialog, GuideDialog, LeaveDialog, ShortcutsDialog, SubmitDialog } from "./dialogs";
import { CitationList, SourceViewer } from "./evidence-panel";
import { LostAccessView } from "./lost-access";
import { hasUnsavedWork, type ServerReview } from "./model/review-editor";
import { QuestionPanel } from "./question-panel";
import { QueuePanel } from "./queue-panel";
import { DecisionFields, MissingAuthorities, type FormProps } from "./review-form";
import { failureText, SaveStatus } from "./save-status";
import { useReviewEditor } from "./use-review-editor";
import { useSidebarInset } from "@/components/layout/sidebar";

/** Where the focus goes for each validation field key (P06-7: focus the first offending control). */
function focusTarget(field: string): HTMLElement | null {
  if (field === "statutesOnly") return document.getElementById("statutes-only");
  if (field === "verdict") return document.getElementById("verdict");
  if (field === "note") return document.getElementById("review-note");
  if (field.startsWith("citation:")) {
    const id = field.slice("citation:".length);
    return document.querySelector<HTMLElement>(`[data-labels="${CSS.escape(id)}"] button`);
  }
  if (field.startsWith("missing:")) return document.getElementById(`reason-${field.slice("missing:".length)}`);
  return null;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/** Route component. The queue's search and filter survive question changes; everything else is per question. */
export function WorkspacePage() {
  const { datasetVersion: v = "", questionId: qid = "" } = useParams();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(parseStatusFilter(null));
  return (
    <Workspace
      key={`${v}/${qid}`}
      v={v}
      qid={qid}
      search={search}
      statusFilter={statusFilter}
      onSearch={setSearch}
      onStatusFilter={setStatusFilter}
    />
  );
}

function Workspace({
  v,
  qid,
  search,
  statusFilter,
  onSearch: setSearch,
  onStatusFilter: setStatusFilter,
}: {
  v: string;
  qid: string;
  search: string;
  statusFilter: StatusFilter;
  onSearch: (value: string) => void;
  onStatusFilter: (value: StatusFilter) => void;
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const session = useSession();
  const { assignments, reviews } = useReviewerData();
  const uid = session.status === "signed-in" ? session.user.uid : null;
  const profile = session.status === "signed-in" && session.profile.state === "ready" ? session.profile : null;
  const sessionActive = profile?.status === "active";

  // ---------- live data ----------
  const assignmentItems = useMemo(() => (assignments.state === "ready" ? assignments.items : []), [assignments]);
  const reviewItems = useMemo(() => (reviews.state === "ready" ? reviews.items : []), [reviews]);
  const assignment = assignmentItems.find((a) => a.datasetVersion === v && a.questionId === qid);
  const reviewItem = reviewItems.find((r) => r.datasetVersion === v && r.questionId === qid);
  const activeHere = useMemo(
    () => assignmentItems.filter((a) => a.active && a.datasetVersion === v),
    [assignmentItems, v],
  );
  // Lost access (Phase 08): the assignment was revoked or the account suspended. Restricted
  // content is no longer requested, and AccessCleanup has removed what was loaded.
  // The assignment listener was refused (S30: e.g. suspended while offline, refused on reconnect):
  // access can no longer be confirmed, so the open review is treated the same way.
  const accessUnconfirmed = assignments.state === "error";
  const accessLost = (assignment !== undefined && !assignment.active) || !sessionActive || accessUnconfirmed;
  const lostKind = !sessionActive
    ? "suspended"
    : assignment !== undefined && !assignment.active
      ? "revoked"
      : "unconfirmed";
  const questions = useQueries({
    queries: activeHere.map((a) => ({ ...questionQuery(a.datasetVersion, a.questionId), enabled: sessionActive })),
  });
  const question = useQuery({ ...questionQuery(v, qid), enabled: Boolean(assignment) && !accessLost });
  const textOf = (id: string): QuestionText => {
    const q = questions[activeHere.findIndex((a) => a.questionId === id)];
    if (!q || q.isPending) return { state: "loading" };
    if (q.isError) return { state: "error", code: errorCode(q.error) };
    return { state: "ready", question: q.data.question, matter: q.data.matter };
  };
  const rows = buildRows(assignmentItems, reviewItems, v, textOf);
  const index = rows.findIndex((r) => r.questionId === qid);
  const prev = index > 0 ? rows[index - 1] : undefined;
  const next = index >= 0 && index < rows.length - 1 ? rows[index + 1] : undefined;

  // ---------- editor ----------
  const liveMeta = useMemo(
    () =>
      assignment && uid && question.data && reviews.state === "ready"
        ? {
            aid: assignment.id,
            uid,
            datasetVersion: v,
            questionId: qid,
            guidelineVersion: assignment.guidelineVersion,
            citationIds: assignment.citationIds,
          }
        : null,
    [assignment, uid, question.data, reviews.state, v, qid],
  );
  // Keep the editor (and the reviewer's unsaved input) when access is lost and the question and
  // live data go away; it is locked by then, so nothing more can be written.
  const [heldMeta, setHeldMeta] = useState<typeof liveMeta>(null);
  if (liveMeta && heldMeta?.aid !== liveMeta.aid) setHeldMeta(liveMeta);
  const meta = liveMeta ?? (accessLost ? heldMeta : null);
  const server = useMemo<ServerReview | null>(
    () =>
      reviewItem
        ? {
            revision: reviewItem.revision,
            state: reviewItem.state,
            body: reviewItem.body,
            updatedAtMs: reviewItem.updatedAtMs,
            submittedAtMs: reviewItem.submittedAtMs,
          }
        : null,
    [reviewItem],
  );
  const { editor, snapshot } = useReviewEditor({
    meta,
    server,
    pending: reviewItem?.pending ?? false,
    assignmentActive: accessUnconfirmed ? false : (assignment?.active ?? true),
    sessionActive,
  });

  // ---------- layout ----------
  // Breakpoints apply to the space beside the app sidebar, so the panes keep their widths whether
  // the sidebar is expanded, collapsed or a drawer (inset 0 outside the shell, e.g. in tests).
  const inset = useSidebarInset();
  const queueInline = useMediaQuery(`(min-width: ${1280 + inset}px)`);
  const evidenceInline = useMediaQuery(`(min-width: ${1040 + inset}px)`);
  const [queueOpen, setQueueOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const queueRef = useRef<HTMLElement>(null);
  const readingRef = useRef<HTMLElement>(null);
  const evidenceRef = useRef<HTMLElement>(null);

  // ---------- dialogs and messages ----------
  const [shownProblem, setShownProblem] = useState<{ draft: ReviewFields; problem: ValidationProblem } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  // Legacy: any edit clears the validation message and markers (the message belongs to one draft).
  const problem = shownProblem && shownProblem.draft === snapshot?.draft ? shownProblem.problem : null;

  // A new question (this component is keyed per question): focus the Scenario heading (legacy navigate()).
  const loaded = question.isSuccess;
  useEffect(() => {
    if (!loaded) return;
    readingRef.current?.scrollTo?.({ top: 0 });
    document.getElementById("scenario-heading")?.focus({ preventScroll: true });
  }, [qid, loaded]);

  // FR-016: remember the last opened question; one write only when it changes.
  const last = profile?.lastQuestion;
  useEffect(() => {
    if (!uid || !loaded || !sessionActive) return;
    if (last?.datasetVersion === v && last.questionId === qid) return;
    setLastQuestion(uid, v, qid).catch(() => undefined);
  }, [uid, loaded, sessionActive, last?.datasetVersion, last?.questionId, v, qid]);

  // ---------- leaving (3.4): flush first, then ask ----------
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && editor !== null && hasUnsavedWork(editor.getSnapshot()),
  );
  const blockerState = blocker.state;
  useEffect(() => {
    if (blockerState !== "blocked" || !editor) return;
    let cancelled = false;
    void editor.flush().then((ok) => {
      if (cancelled) return;
      if (ok && !hasUnsavedWork(editor.getSnapshot())) blocker.proceed?.();
      else setLeaveOpen(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockerState, editor]);

  // ---------- statute source in the URL (P07-7) ----------
  const sourceTarget = params.get("source");
  const sourceCite = params.get("cite");
  const origin = useRef<{ element: HTMLElement | null; citationId: string | null }>({
    element: null,
    citationId: null,
  });
  const openCitation = useCallback(
    (citationId: string, element: HTMLElement) => {
      const c = question.data?.citations.find((x) => x.id === citationId);
      if (!c) return;
      origin.current = { element: element.closest("[data-citation]") ? null : element, citationId };
      if (!evidenceInline) setEvidenceOpen(true);
      setParams((p) => {
        p.set("source", c.sectionId);
        p.set("cite", c.id);
        return p;
      });
    },
    [question.data, evidenceInline, setParams],
  );
  const navigateSource = useCallback(
    (target: string) =>
      setParams((p) => {
        p.set("source", target);
        p.delete("cite");
        return p;
      }),
    [setParams],
  );
  const backToCitations = useCallback(() => {
    setParams((p) => {
      p.delete("source");
      p.delete("cite");
      return p;
    });
    requestAnimationFrame(() => {
      const { element, citationId } = origin.current;
      if (element?.isConnected && element.getClientRects().length && !evidenceOpen) element.focus();
      else if (citationId)
        document
          .querySelector<HTMLElement>(`[data-citation="${CSS.escape(citationId)}"] [data-citation-link]`)
          ?.focus();
    });
  }, [setParams, evidenceOpen]);

  // ---------- actions ----------
  const goTo = useCallback(
    (row: { datasetVersion: string; questionId: string } | undefined) => {
      if (row) navigate(questionPath(row));
    },
    [navigate],
  );

  const startSubmit = () => {
    if (!editor || !snapshot) return;
    const p = editor.validate();
    if (p) {
      setShownProblem({ draft: snapshot.draft, problem: p });
      const first = p.fields[0];
      if (first?.startsWith("citation:") && !evidenceInline) setEvidenceOpen(true);
      if (first?.startsWith("citation:") && sourceTarget) backToCitations();
      requestAnimationFrame(() => requestAnimationFrame(() => (first ? focusTarget(first)?.focus() : undefined)));
      return;
    }
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    if (!editor) return;
    const ok = await editor.submit();
    setConfirmOpen(false);
    setAnnouncement(ok ? "Review submitted." : "");
  };

  // ---------- keyboard (UI_UX_SPECIFICATION.md 6) ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dialogOpen = Boolean(document.querySelector("dialog[open]"));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void editor?.flush();
        return;
      }
      if (dialogOpen) return;
      if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        goTo(e.key === "ArrowDown" ? next : prev);
        return;
      }
      if (e.key === "F6") {
        e.preventDefault();
        const panes = [
          queueInline ? queueRef.current : null,
          readingRef.current,
          evidenceInline ? evidenceRef.current : null,
        ].filter((p): p is HTMLElement => p !== null);
        const at = panes.findIndex((p) => p.contains(document.activeElement));
        const to = panes[(at + (e.shiftKey ? panes.length - 1 : 1) + panes.length) % panes.length];
        to?.focus();
        return;
      }
      if (e.key === "Escape" && sourceTarget) {
        backToCitations();
        return;
      }
      if (e.key === "?" && !isTyping(e.target)) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor, goTo, next, prev, queueInline, evidenceInline, sourceTarget, backToCitations]);

  // ---------- lost access with the review open (ST-A3, ST-A6; Phase 08) ----------
  if (accessLost && editor && snapshot) {
    return (
      <LostAccessView
        kind={lostKind}
        questionId={qid}
        snapshot={snapshot}
        status={<SaveStatus snapshot={snapshot} onRetry={() => undefined} />}
      >
        <LeaveDialog
          open={leaveOpen}
          reason={
            lostKind === "suspended"
              ? "Your access has been paused, so your latest changes cannot be saved."
              : lostKind === "revoked"
                ? "This question is no longer assigned to you, so your latest changes cannot be saved."
                : "Your access to this question could not be confirmed, so your latest changes cannot be saved."
          }
          onStay={() => {
            setLeaveOpen(false);
            blocker.reset?.();
          }}
          onLeave={() => {
            setLeaveOpen(false);
            blocker.proceed?.();
          }}
        />
      </LostAccessView>
    );
  }

  // ---------- states before the editor ----------
  if (
    assignments.state === "loading" ||
    reviews.state === "loading" ||
    (assignment && !accessLost && question.isPending)
  ) {
    return (
      <div role="status" className="mx-auto flex max-w-[var(--reading-measure)] flex-col gap-3 px-4 py-10">
        <span className="sr-only">Loading the question…</span>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-28" />
        <Skeleton className="h-16" />
      </div>
    );
  }
  if (assignments.state === "error" || reviews.state === "error" || question.isError || !assignment || !question.data) {
    const code =
      assignments.state === "error"
        ? assignments.code
        : reviews.state === "error"
          ? reviews.code
          : question.isError
            ? errorCode(question.error)
            : "not-found";
    const revoked = assignment && !assignment.active;
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
        <ErrorState
          icon={revoked ? Lock : TriangleAlert}
          title={
            revoked
              ? "This question is no longer assigned to you"
              : problemOf(code) === "permission"
                ? "You don't have access to this question"
                : "The question could not be loaded"
          }
          code={revoked ? undefined : code}
          action={
            <div className="flex gap-2">
              {!revoked ? <Button onClick={() => void question.refetch()}>Try again</Button> : null}
              <Link to="/review" className={buttonClass("secondary")}>
                Your reviews
              </Link>
            </div>
          }
        >
          {revoked ? "Your saved work is kept." : null}
        </ErrorState>
      </div>
    );
  }

  const q: QuestionDoc = question.data;
  const s = snapshot;
  const readOnly = !s || s.lock !== null || s.submit.kind === "submitting";
  const form: FormProps = {
    draft: s?.draft ?? { verdict: "", statutesOnly: "", note: "", labels: {}, suggestions: {}, missing: [] },
    readOnly,
    edit: (u) => editor?.edit(u),
    onBlur: () => void editor?.flush(),
    problems: new Set(problem?.fields ?? []),
  };
  const tooLarge = s?.status.kind === "failed" && s.status.code === "too-large" ? limitProblem(s.draft) : "";

  const queue = (
    <QueuePanel
      rows={rows}
      currentId={qid}
      search={search}
      status={statusFilter}
      onSearch={setSearch}
      onStatus={setStatusFilter}
      onPick={() => setQueueOpen(false)}
    />
  );
  const evidence = (
    <div className="flex flex-col gap-4 p-4">
      <h2 className="text-lg font-semibold text-ink">
        {sourceTarget ? "Statute source" : `Cited provisions (${q.citations.length})`}
      </h2>
      {sourceTarget ? (
        <SourceViewer
          question={q}
          datasetVersion={v}
          source={{ target: sourceTarget, citationId: sourceCite }}
          onNavigate={navigateSource}
          onBack={backToCitations}
        />
      ) : (
        <CitationList question={q} form={form} onOpenCitation={openCitation} />
      )}
    </div>
  );

  return (
    <div className="flex flex-col bg-canvas min-[700px]:h-[calc(100dvh-3.5rem)]">
      {/* Toolbar */}
      {/* Toolbar. Sticky from 700 px; on a phone it scrolls away so it does not cover the form. */}
      <div className="z-20 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 min-[700px]:sticky min-[700px]:top-0">
        {!queueInline && !evidenceInline ? (
          <Button size="sm" onClick={() => setQueueOpen(true)}>
            <ListOrdered aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Questions
          </Button>
        ) : null}
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" variant="ghost" disabled={!prev} onClick={() => goTo(prev)} aria-label="Previous question">
            <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
            <span aria-hidden="true" className="max-[479px]:hidden">
              Previous
            </span>
          </Button>
          <span className="text-sm whitespace-nowrap text-muted-ink tabular-nums">
            {index >= 0 ? `Question ${index + 1} of ${rows.length}` : qid}
          </span>
          <Button size="sm" variant="ghost" disabled={!next} onClick={() => goTo(next)} aria-label="Next question">
            <span aria-hidden="true" className="max-[479px]:hidden">
              Next
            </span>
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </Button>
        </div>
        {!evidenceInline ? (
          <Button size="sm" onClick={() => setEvidenceOpen(true)}>
            <Quote aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Citations
          </Button>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {s ? <SaveStatus snapshot={s} onRetry={() => editor?.retryNow()} /> : null}
          <Button size="sm" disabled={readOnly || !s?.dirty} onClick={() => void editor?.flush()}>
            <Save aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setGuideOpen(true)} aria-label="How to review">
            <BookOpen aria-hidden="true" className="size-4" strokeWidth={1.5} />
            <span aria-hidden="true" className="max-[699px]:hidden">
              How to review
            </span>
          </Button>
          {/* Shortcuts need a physical keyboard, so the button is hidden on phone widths. */}
          <Button
            size="sm"
            variant="ghost"
            aria-label="Keyboard shortcuts"
            className="max-[699px]:hidden"
            onClick={() => setShortcutsOpen(true)}
          >
            <Keyboard aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {!queueInline && evidenceInline ? (
          // 1040 to 1279 px (UI_UX P06, Phase 09): the queue collapses to a 56 px rail that opens it.
          <nav
            aria-label="Question list"
            className="flex w-14 shrink-0 flex-col items-center gap-2 border-r border-border bg-surface py-3"
          >
            <Button
              size="sm"
              variant="ghost"
              aria-label="Questions"
              aria-haspopup="dialog"
              aria-expanded={queueOpen}
              onClick={() => setQueueOpen(true)}
              className="size-10 p-0"
            >
              <ListOrdered aria-hidden="true" className="size-5" strokeWidth={1.5} />
            </Button>
            <span className="text-xs text-muted-ink tabular-nums" title="Submitted of assigned">
              {rows.filter((r) => r.status === "submitted").length}/{rows.length}
            </span>
          </nav>
        ) : null}
        {queueInline ? (
          <aside
            ref={queueRef}
            tabIndex={-1}
            aria-label="Question list"
            className="relative w-[280px] shrink-0 overflow-y-auto border-r border-border bg-surface"
          >
            {queue}
          </aside>
        ) : null}

        <section
          ref={readingRef}
          tabIndex={-1}
          aria-label="Question and review"
          className="relative min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8"
        >
          <div className="mx-auto flex max-w-[var(--reading-measure)] flex-col gap-6">
            {s ? (
              <Banners
                snapshot={s}
                onCompare={() => setCompareOpen(true)}
                onUseLatest={() => editor?.useLatest()}
                onKeepMine={() => editor?.keepMine()}
              />
            ) : null}
            <QuestionPanel question={q} form={form} onOpenCitation={openCitation} />
            <MissingAuthorities {...form} />
            <section aria-labelledby="decision-title" className="flex flex-col gap-4 border-t border-border pt-6">
              <h2 id="decision-title" className="text-xl font-semibold text-ink">
                Review decision
              </h2>
              <DecisionFields {...form} />
              <p role="status" className="text-sm font-medium text-red" data-testid="submit-message">
                {problem?.message ?? ""}
              </p>
              {tooLarge ? <p className="text-sm text-red">{tooLarge}</p> : null}
              {s?.submit.kind === "failed" ? (
                <p role="alert" className="text-sm text-red">
                  The review was not submitted. {failureText(s.submit.code)} Reference: {s.submit.code}
                </p>
              ) : null}
              <p role="status" className="sr-only">
                {announcement}
              </p>
              {s?.lock === "submitted" ? (
                <p className="text-sm text-muted-ink">
                  Review submitted. Research notes are not shown in this study phase.
                </p>
              ) : (
                <div>
                  <Button
                    variant="primary"
                    disabled={!s || s.lock !== null || s.status.kind === "conflict"}
                    loading={s?.submit.kind === "submitting"}
                    onClick={startSubmit}
                  >
                    Submit review
                  </Button>
                </div>
              )}
            </section>
          </div>
        </section>

        {evidenceInline ? (
          <aside
            ref={evidenceRef}
            tabIndex={-1}
            aria-label="Citations and sources"
            className="relative w-[440px] shrink-0 overflow-y-auto border-l border-border bg-canvas"
          >
            {evidence}
          </aside>
        ) : null}
      </div>

      {!queueInline ? (
        <Dialog open={queueOpen} onClose={() => setQueueOpen(false)} title="Question list" side="left">
          {queue}
        </Dialog>
      ) : null}
      {!evidenceInline ? (
        <Dialog open={evidenceOpen} onClose={() => setEvidenceOpen(false)} title="Citations and sources" side="right">
          {evidence}
        </Dialog>
      ) : null}

      {s ? (
        <SubmitDialog
          open={confirmOpen}
          question={q}
          draft={s.draft}
          submitting={s.submit.kind === "submitting"}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void confirmSubmit()}
        />
      ) : null}
      {s?.conflict ? (
        <ConflictDialog
          open={compareOpen}
          question={q}
          mine={s.draft}
          latest={s.conflict}
          onClose={() => setCompareOpen(false)}
        />
      ) : null}
      <GuideDialog open={guideOpen} version={assignment.guidelineVersion} onClose={() => setGuideOpen(false)} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <LeaveDialog
        open={leaveOpen}
        reason={
          s?.lock === "revoked"
            ? "This question is no longer assigned to you, so your latest changes cannot be saved."
            : s?.lock === "suspended"
              ? "Your access has been paused, so your latest changes cannot be saved."
              : s?.status.kind === "conflict"
                ? "This review was changed elsewhere. Your changes are not saved until you resolve the conflict."
                : s?.status.kind === "offline"
                  ? "You're offline. Your changes will save when the connection returns."
                  : "Your latest changes could not be saved."
        }
        onStay={() => {
          setLeaveOpen(false);
          blocker.reset?.();
          editor?.retryNow();
        }}
        onLeave={() => {
          setLeaveOpen(false);
          blocker.proceed?.();
        }}
      />
    </div>
  );
}

function Banners({
  snapshot: s,
  onCompare,
  onUseLatest,
  onKeepMine,
}: {
  snapshot: NonNullable<ReturnType<typeof useReviewEditor>["snapshot"]>;
  onCompare: () => void;
  onUseLatest: () => void;
  onKeepMine: () => void;
}) {
  const items: ReactNode[] = [];
  if (s.lock === "submitted") {
    items.push(
      <Banner key="submitted" icon={Lock}>
        Submitted {formatServerTime(s.base?.submittedAtMs ?? s.savedAtMs)}. This review is final.
      </Banner>,
    );
  }
  if (s.lock === "revoked") {
    items.push(
      <Banner key="revoked" icon={Lock} tone="warning">
        This question is no longer assigned to you. Your saved work is kept.
        {s.dirty ? " Your latest changes were not saved; copy any text you need before leaving." : ""}
      </Banner>,
    );
  }
  if (s.lock === "suspended") {
    items.push(
      <Banner key="suspended" icon={Lock} tone="warning">
        Your access has been paused. Nothing more can be saved.
        {s.dirty ? " Copy any unsaved text you need, then " : " "}
        <Link to="/access" className="font-medium underline">
          see your account status
        </Link>
        .
      </Banner>,
    );
  }
  if (s.conflict) {
    items.push(
      <Banner key="conflict" icon={TriangleAlert} tone="warning">
        <span>
          This review was changed in another tab or device at {formatServerTime(s.conflict.updatedAtMs)}.
          {s.conflict.state === "submitted" ? " It has been submitted there." : ""}
        </span>
        <span className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" onClick={onCompare}>
            Compare
          </Button>
          <Button size="sm" onClick={onUseLatest}>
            Use latest
          </Button>
          {s.conflict.state !== "submitted" ? (
            <Button size="sm" onClick={onKeepMine}>
              Keep mine
            </Button>
          ) : null}
        </span>
      </Banner>,
    );
  }
  if (s.overrode && !s.conflict && s.lock === null) {
    items.push(
      <Banner key="overrode" icon={TriangleAlert}>
        You kept your version over a newer one saved elsewhere.
      </Banner>,
    );
  }
  if (s.status.kind === "offline") {
    items.push(
      <Banner key="offline" icon={TriangleAlert} tone="warning">
        You&apos;re offline. Changes will save when the connection returns.
      </Banner>,
    );
  }
  if ((s.status.kind === "retrying" || s.status.kind === "failed") && s.status.code !== "too-large" && !s.lock) {
    items.push(
      <Banner key="failed" icon={TriangleAlert} tone="danger">
        {failureText(s.status.code)} Reference: {s.status.code}
      </Banner>,
    );
  }
  return items.length ? <div className="flex flex-col gap-2">{items}</div> : null;
}

function Banner({
  icon: Icon,
  tone = "neutral",
  children,
}: {
  icon: typeof Lock;
  tone?: "neutral" | "warning" | "danger";
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-ui border px-4 py-3 text-sm text-ink",
        tone === "warning" && "border-amber/40 bg-amber-bg",
        tone === "danger" && "border-red/30 bg-red-bg",
        tone === "neutral" && "border-border bg-surface",
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
      <div className="flex flex-col">{children}</div>
    </div>
  );
}
