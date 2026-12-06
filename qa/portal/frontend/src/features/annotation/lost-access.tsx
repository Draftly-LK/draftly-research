// Lost access while a question is open (Phase 08 security review; UI_UX_SPECIFICATION.md ST-A3,
// ST-A6; SECURITY.md S30). The assignment was revoked, the account suspended, or access could no
// longer be confirmed (the assignment listener was refused):
// - nothing more can be saved or submitted (the editor is locked, and the rules deny it anyway);
// - restricted research content (scenario, facts, claims, citations, statute text, the question
//   list) is removed from the page and from memory (AccessCleanup);
// - the reviewer's own input stays, read-only, with a plain-text copy of anything unsaved.
import { Copy, Lock } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, buttonClass } from "@/components/ui/button";
import type { EditorSnapshot } from "./model/review-editor";
import { unsavedReviewText } from "./model/unsaved-text";
import { DecisionFields, MissingAuthorities, type FormProps } from "./review-form";

export function LostAccessView({
  kind,
  questionId,
  snapshot,
  status,
  children,
}: {
  kind: "revoked" | "suspended" | "unconfirmed";
  questionId: string;
  snapshot: EditorSnapshot;
  status: ReactNode;
  /** Dialogs that must stay mounted (the leave confirmation). */
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState<"" | "copied" | "failed">("");
  const unsaved = snapshot.dirty;
  const text = unsaved ? unsavedReviewText(questionId, snapshot.draft) : "";
  const form: FormProps = {
    draft: snapshot.draft,
    readOnly: true,
    edit: () => undefined,
    onBlur: () => undefined,
    problems: new Set(),
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="flex flex-col bg-canvas">
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2">
        <span className="text-sm text-muted-ink">{questionId}</span>
        <div className="ml-auto flex items-center gap-2">{status}</div>
      </div>
      <div className="mx-auto flex w-full max-w-[var(--reading-measure)] flex-col gap-6 px-4 py-8 sm:px-8">
        <div className="flex items-start gap-2 rounded-ui border border-amber/40 bg-amber-bg px-4 py-3 text-sm text-ink">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-1">
            {kind === "revoked" ? (
              <p>This question is no longer assigned to you. Your saved work is kept.</p>
            ) : kind === "suspended" ? (
              <p>Your access has been paused. Nothing more can be saved.</p>
            ) : (
              <p>Your access to this question could not be confirmed. Nothing more can be saved here.</p>
            )}
            <p>
              The question, its facts and its sources are no longer shown.
              {unsaved
                ? " Your latest changes were not saved: copy them below before you leave this page, because they are not kept anywhere else."
                : ""}
            </p>
          </div>
        </div>

        <h1 className="font-display text-2xl font-semibold text-ink">Your review of {questionId}</h1>

        {unsaved ? (
          <section aria-labelledby="unsaved-title" className="flex flex-col gap-3">
            <h2 id="unsaved-title" className="text-xl font-semibold text-ink">
              Your unsaved changes
            </h2>
            <label htmlFor="unsaved-text" className="text-sm text-muted-ink">
              Everything you entered, as plain text
            </label>
            <textarea
              id="unsaved-text"
              readOnly
              value={text}
              rows={Math.min(16, text.split("\n").length + 1)}
              className="w-full rounded-control border border-border-control bg-surface p-3 font-mono text-sm text-ink"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void copy()}>
                <Copy aria-hidden="true" className="size-4" strokeWidth={1.5} />
                Copy unsaved changes
              </Button>
              <p role="status" className="text-sm text-muted-ink">
                {copied === "copied"
                  ? "Copied."
                  : copied === "failed"
                    ? "Copying is blocked here. Select the text and copy it instead."
                    : ""}
              </p>
            </div>
          </section>
        ) : null}

        <MissingAuthorities {...form} />
        <section aria-labelledby="decision-title" className="flex flex-col gap-4 border-t border-border pt-6">
          <h2 id="decision-title" className="text-xl font-semibold text-ink">
            Review decision
          </h2>
          <DecisionFields {...form} />
          <div>
            <Button variant="primary" disabled>
              Submit review
            </Button>
          </div>
        </section>

        <div>
          <Link to={kind === "suspended" ? "/access" : "/review"} className={buttonClass("secondary")}>
            {kind === "suspended" ? "See your account status" : "Back to your reviews"}
          </Link>
        </div>
      </div>
      {children}
    </div>
  );
}
