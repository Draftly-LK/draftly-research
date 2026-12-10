// Workspace dialogs: submit confirmation (P08), conflict compare (F4), leaving with unsaved work
// (3.4), keyboard shortcuts (6) and the guide (P10 as a dialog).
import { fromStored, IRAC_KEYS, type QuestionDoc, type ReviewFields } from "@draftly-portal/contract";
import { TriangleAlert } from "lucide-react";
import { GuideContent, guideFor } from "@/components/guide/guide-content";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatServerTime } from "@/lib/format";
import type { ServerReview } from "./model/review-editor";

export function SubmitDialog({
  open,
  question,
  draft,
  submitting,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  question: QuestionDoc;
  draft: ReviewFields;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const labelled = question.citations.filter((c) => draft.labels[c.id]).length;
  const suggestions = Object.values(draft.suggestions).filter((t) => t.trim()).length;
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="Submit this review?"
      footer={
        <>
          <Button data-initial-focus onClick={onCancel} disabled={submitting}>
            Keep editing
          </Button>
          <Button variant="primary" loading={submitting} onClick={onConfirm}>
            Submit review
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-base text-ink">
        <p className="font-semibold">{question.id}</p>
        <p>
          Verdict: {draft.verdict} · Statutes alone: {draft.statutesOnly}
        </p>
        <p>
          Citations labelled: {labelled} of {question.citations.length} · Suggestions: {suggestions} · Missing:{" "}
          {draft.missing.length}
        </p>
        <p className="mt-2 flex items-start gap-2 text-amber-text">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
          Submitted reviews can&apos;t be changed or withdrawn.
        </p>
      </div>
    </Dialog>
  );
}

/** Fields that differ between two versions, with legacy labels (F4 Compare). */
export function differences(question: QuestionDoc, mine: ReviewFields, latest: ReviewFields) {
  const rows: Array<{ field: string; mine: string; latest: string }> = [];
  const add = (field: string, a: string | undefined, b: string | undefined) => {
    if ((a ?? "") !== (b ?? "")) rows.push({ field, mine: a ?? "", latest: b ?? "" });
  };
  add("Can statutes alone answer the question?", mine.statutesOnly, latest.statutesOnly);
  add("Verdict", mine.verdict, latest.verdict);
  add("Suggestion or unresolved issue", mine.note, latest.note);
  for (const c of question.citations) add(`Label for ${c.citation}`, mine.labels[c.id], latest.labels[c.id]);
  for (const k of IRAC_KEYS) add(`Suggestion for ${k}`, mine.suggestions[k], latest.suggestions[k]);
  for (const c of question.citations)
    add(`Suggestion for ${c.citation}`, mine.suggestions[c.id], latest.suggestions[c.id]);
  const list = (f: ReviewFields) =>
    f.missing.map((m, i) => `${i + 1}. ${m.citation || "(no citation)"}: ${m.reason}`).join("\n");
  add("Missing authorities", list(mine), list(latest));
  return rows;
}

export function ConflictDialog({
  open,
  question,
  mine,
  latest,
  onClose,
}: {
  open: boolean;
  question: QuestionDoc;
  mine: ReviewFields;
  latest: ServerReview;
  onClose: () => void;
}) {
  const rows = differences(
    question,
    mine,
    fromStored(
      latest.body,
      question.citations.map((c) => c.id),
    ),
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Compare your changes with the latest version"
      className="w-[min(56rem,calc(100vw-2rem))]"
    >
      <p className="mb-3 text-sm text-muted-ink">
        Latest version saved {formatServerTime(latest.updatedAtMs)}
        {latest.state === "submitted" ? " and submitted" : ""}. Copy anything you want to keep before choosing.
      </p>
      {rows.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse text-center text-sm">
            <thead>
              <tr className="text-center text-muted-ink">
                <th scope="col" className="border-b border-border py-2 pr-3">
                  Field
                </th>
                <th scope="col" className="border-b border-border py-2 pr-3">
                  Yours (not saved)
                </th>
                <th scope="col" className="border-b border-border py-2">
                  Latest
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.field} className="align-top">
                  <th scope="row" className="border-b border-border py-2 pr-3 text-center font-medium text-ink">
                    {r.field}
                  </th>
                  <td className="border-b border-border py-2 pr-3 text-left whitespace-pre-wrap text-ink">
                    {r.mine || "—"}
                  </td>
                  <td className="border-b border-border py-2 text-left whitespace-pre-wrap text-ink">
                    {r.latest || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-ink">The content is the same; only the saved revision differs.</p>
      )}
    </Dialog>
  );
}

export function LeaveDialog({
  open,
  reason,
  onStay,
  onLeave,
  leaveLabel = "Leave without saving",
}: {
  open: boolean;
  reason: string;
  onStay: () => void;
  onLeave: () => void;
  leaveLabel?: string;
}) {
  return (
    <Dialog
      open={open}
      onClose={onStay}
      title="Your changes are not saved"
      dismissible={false}
      footer={
        <>
          <Button data-initial-focus onClick={onStay}>
            Stay and retry
          </Button>
          <Button variant="destructive" onClick={onLeave}>
            {leaveLabel}
          </Button>
        </>
      }
    >
      <p className="text-base text-ink">{reason}</p>
      <p className="mt-2 text-base text-ink">If you leave now, the changes made since the last save are lost.</p>
    </Dialog>
  );
}

const SHORTCUTS: Array<[string, string]> = [
  ["F6 / Shift+F6", "Move between the question list, the question and the citations"],
  ["Alt+↓ / Alt+↑", "Next or previous question (saves first)"],
  ["Ctrl+S / ⌘+S", "Save now"],
  ["Esc", "Close a dialog or drawer; from a statute source, back to citations"],
  ["?", "Show these shortcuts (not while typing)"],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt className="font-mono text-ink">{keys}</dt>
            <dd className="text-ink">{action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

export function GuideDialog({ open, version, onClose }: { open: boolean; version: string; onClose: () => void }) {
  const guide = guideFor(version);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="How to review"
      footer={
        <a href="/guide" target="_blank" rel="noopener" className="text-sm font-medium text-ink underline">
          Open the printable guide
        </a>
      }
    >
      {guide ? (
        <>
          <p className="mb-3 text-compact text-muted-ink">Guideline version {guide.version}</p>
          <GuideContent guide={guide} />
        </>
      ) : (
        <p className="text-base text-ink">Guideline version {version} is not available in this portal version.</p>
      )}
    </Dialog>
  );
}
