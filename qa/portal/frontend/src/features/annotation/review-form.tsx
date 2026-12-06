// Review form controls (P06; FR-030, FR-031). Labels and wording are the legacy ones (app.js).
// Values live in the ReviewEditor; every field flushes on blur (D3).
import { LABELS, STATUTES_ONLY, VERDICTS, type ReviewFields } from "@draftly-portal/contract";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export interface FormProps {
  draft: ReviewFields;
  readOnly: boolean;
  edit: (update: (f: ReviewFields) => ReviewFields) => void;
  onBlur: () => void;
  /** Field keys named by the current validation problem (VAL-04, VAL-05 markers). */
  problems: ReadonlySet<string>;
}

export const fieldClass =
  "w-full rounded-ui border border-border-control bg-surface px-3 py-2 text-base text-ink disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-ink aria-invalid:border-red";

/** DOM id of a suggestion textarea (legacy `suggestion-<key>`). */
export const suggestionId = (key: string) => `suggestion-${key}`;

export function ProblemNote({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-1.5 text-sm text-red">
      <CircleAlert aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
      {children}
    </p>
  );
}

/**
 * "Suggest a change" button plus its box. The box shows when it holds text or once opened; the
 * button stays available so a keyboard user can always reach the box.
 */
export function SuggestionBox({
  suggestionKey,
  label,
  draft,
  readOnly,
  edit,
  onBlur,
  heading,
}: FormProps & { suggestionKey: string; label: string; heading?: ReactNode }) {
  const value = draft.suggestions[suggestionKey];
  const [open, setOpen] = useState(false);
  const shown = open || value !== undefined;
  const id = suggestionId(suggestionKey);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {heading}
        <Button
          size="sm"
          variant="ghost"
          disabled={readOnly}
          aria-expanded={shown}
          aria-controls={id}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => document.getElementById(id)?.focus());
          }}
        >
          Suggest a change
        </Button>
      </div>
      {shown ? (
        <div className="mt-2 flex flex-col gap-1">
          <label htmlFor={id} className="text-sm font-medium text-ink">
            {label}
          </label>
          <textarea
            id={id}
            rows={3}
            className={fieldClass}
            value={value ?? ""}
            disabled={readOnly}
            onBlur={onBlur}
            onChange={(e) => {
              const text = e.target.value;
              edit((f) => ({ ...f, suggestions: { ...f.suggestions, [suggestionKey]: text } }));
            }}
          />
        </div>
      ) : null}
    </>
  );
}

/** Missing authorities (legacy drawMissing): citation optional, reason required on submit (VAL-05). */
export function MissingAuthorities(props: FormProps) {
  const { draft, readOnly, edit, onBlur, problems } = props;
  const setField = (id: string, field: "citation" | "reason", text: string) =>
    edit((f) => ({ ...f, missing: f.missing.map((m) => (m.id === id ? { ...m, [field]: text } : m)) }));
  return (
    <section aria-labelledby="missing-title" className="flex flex-col gap-4">
      <h2 id="missing-title" className="text-xl font-semibold text-ink">
        Missing authorities
      </h2>
      {draft.missing.map((m, i) => {
        const flagged = problems.has(`missing:${m.id}`);
        const noteId = `missing-problem-${m.id}`;
        return (
          <div
            key={m.id}
            data-missing={m.id}
            className={cn("flex flex-col gap-2 rounded-ui border border-border p-4", flagged && "border-red")}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-ink">Missing source</h3>
              <Button
                size="sm"
                variant="ghost"
                disabled={readOnly}
                aria-label={`Remove missing source ${i + 1}`}
                onClick={() => {
                  edit((f) => ({ ...f, missing: f.missing.filter((x) => x.id !== m.id) }));
                  requestAnimationFrame(() => document.getElementById("add-missing")?.focus());
                }}
              >
                <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.5} />
                Remove
              </Button>
            </div>
            <label htmlFor={`citation-${m.id}`} className="text-sm font-medium text-ink">
              Citation, if known
            </label>
            <input
              id={`citation-${m.id}`}
              className={fieldClass}
              value={m.citation}
              disabled={readOnly}
              onBlur={onBlur}
              onChange={(e) => setField(m.id, "citation", e.target.value)}
            />
            <label htmlFor={`reason-${m.id}`} className="text-sm font-medium text-ink">
              What does it support?
            </label>
            <textarea
              id={`reason-${m.id}`}
              rows={3}
              className={fieldClass}
              value={m.reason}
              disabled={readOnly}
              aria-invalid={flagged || undefined}
              aria-describedby={flagged ? noteId : undefined}
              onBlur={onBlur}
              onChange={(e) => setField(m.id, "reason", e.target.value)}
            />
            {flagged ? (
              <ProblemNote id={noteId}>Explain what this authority supports, or remove it.</ProblemNote>
            ) : null}
          </div>
        );
      })}
      <div>
        <Button
          id="add-missing"
          disabled={readOnly}
          onClick={() => {
            const id = crypto.randomUUID();
            edit((f) => ({ ...f, missing: [...f.missing, { id, citation: "", reason: "" }] }));
            requestAnimationFrame(() => document.getElementById(`citation-${id}`)?.focus());
          }}
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={1.5} />
          Add missing authority
        </Button>
      </div>
    </section>
  );
}

/** Review decision (legacy renderQuestion): statutes-only, verdict, conditional note. */
export function DecisionFields(props: FormProps) {
  const { draft, readOnly, edit, onBlur, problems } = props;
  const showNote = Boolean(draft.note) || draft.verdict === "Needs changes" || draft.verdict === "Unsure";
  const select = (
    key: "statutesOnly" | "verdict",
    id: string,
    label: string,
    empty: string,
    options: readonly string[],
  ) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        className={cn(fieldClass, "max-w-xs")}
        value={draft[key]}
        disabled={readOnly}
        aria-invalid={problems.has(key) || undefined}
        onBlur={onBlur}
        onChange={(e) => {
          const value = e.target.value;
          edit((f) => ({ ...f, [key]: value }));
        }}
      >
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {select(
        "statutesOnly",
        "statutes-only",
        "Can statutes alone answer the question?",
        "Choose an answer",
        STATUTES_ONLY,
      )}
      {select("verdict", "verdict", "Verdict", "Choose a verdict", VERDICTS)}
      {showNote ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="review-note" className="text-sm font-medium text-ink">
            Suggestion or unresolved issue
          </label>
          <textarea
            id="review-note"
            rows={4}
            className={fieldClass}
            value={draft.note}
            disabled={readOnly}
            aria-invalid={problems.has("note") || undefined}
            onBlur={onBlur}
            onChange={(e) => {
              const text = e.target.value;
              edit((f) => ({ ...f, note: text }));
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Label toggle group: pressing the chosen label again clears it (legacy). */
export function LabelToggles({
  citationId,
  citation,
  draft,
  readOnly,
  edit,
  flagged,
}: Pick<FormProps, "draft" | "readOnly" | "edit"> & { citationId: string; citation: string; flagged: boolean }) {
  const current = draft.labels[citationId];
  return (
    <div role="group" aria-label={`Label for ${citation}`} className="flex flex-wrap gap-2" data-labels={citationId}>
      {LABELS.map((label) => (
        <Button
          key={label}
          size="sm"
          aria-pressed={current === label}
          disabled={readOnly}
          className={cn(flagged && "border-red")}
          onClick={() =>
            edit((f) => {
              const labels = { ...f.labels };
              if (labels[citationId] === label) delete labels[citationId];
              else labels[citationId] = label;
              return { ...f, labels };
            })
          }
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
