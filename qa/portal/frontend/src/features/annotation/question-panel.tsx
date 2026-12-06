// Original research content (P06-1; FR-012, FR-013): scenario, question, added facts, the IRAC
// answer exactly as drafted, and claims with their citation links. Nothing here is editable.
// BG-<n> fact labels are shown as labels only: they have no record in the dataset (LQ-11).
import { BACKGROUND_FACT_PREFIX, IRAC_KEYS, type QuestionDoc } from "@draftly-portal/contract";
import { ChevronRight } from "lucide-react";
import { SuggestionBox, type FormProps } from "./review-form";

const SECTION_TITLES: Record<(typeof IRAC_KEYS)[number], string> = {
  issue: "Issue",
  rule: "Rule",
  application: "Application",
  conclusion: "Conclusion",
};

export const factAnchor = (id: string) => `fact-${id}`;

export function QuestionPanel({
  question,
  form,
  onOpenCitation,
}: {
  question: QuestionDoc;
  form: FormProps;
  onOpenCitation: (citationId: string, origin: HTMLElement) => void;
}) {
  const citations = new Map(question.citations.map((c) => [c.id, c]));
  const factIds = new Set(question.facts.map((f) => f.id));
  return (
    <article aria-label="Question and proposed answer" className="flex max-w-[var(--reading-measure)] flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="text-compact text-muted-ink">
          {question.id} · {question.date || question.session}
        </p>
        <h1 id="scenario-heading" tabIndex={-1} className="font-display text-3xl font-semibold text-ink">
          Scenario
        </h1>
        <p className="text-base whitespace-pre-wrap text-ink">{question.background}</p>
      </header>

      <section aria-labelledby="question-title">
        <h2 id="question-title" className="text-xl font-semibold text-ink">
          Question
        </h2>
        <p className="mt-2 text-base whitespace-pre-wrap text-ink">{question.question}</p>
      </section>

      {question.facts.length ? (
        <section aria-labelledby="facts-title">
          <h2 id="facts-title" className="text-xl font-semibold text-ink">
            Facts added by the research team
          </h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-6 text-base text-ink">
            {question.facts.map((f) => (
              <li key={f.id} id={factAnchor(f.id)}>
                {f.text} <span className="text-compact text-muted-ink">({f.id})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="answer-title" className="flex flex-col gap-6">
        <h2 id="answer-title" className="text-xl font-semibold text-ink">
          Proposed answer
        </h2>
        {IRAC_KEYS.map((key) => {
          const claims = question.claims.filter((c) => c.type === key);
          return (
            <section
              key={key}
              aria-labelledby={`answer-${key}`}
              className="flex flex-col gap-2 border-t border-border pt-4"
            >
              <SuggestionBox
                {...form}
                suggestionKey={key}
                label={`Suggestion for ${SECTION_TITLES[key].toLowerCase()}`}
                heading={
                  <h3 id={`answer-${key}`} className="text-lg font-semibold text-ink">
                    {SECTION_TITLES[key]}
                  </h3>
                }
              />
              <p className="text-base whitespace-pre-wrap text-ink">{question.answer[key]}</p>
              {claims.length ? (
                <details className="group rounded-ui border border-border">
                  <summary className="flex cursor-pointer items-center gap-1 rounded-ui px-3 py-2 text-sm font-medium text-ink hover:bg-hover-bg">
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                      strokeWidth={1.5}
                    />
                    Claims and citations ({claims.length})
                  </summary>
                  <ul className="flex flex-col gap-3 px-3 pt-1 pb-3">
                    {claims.map((claim) => (
                      <li key={claim.id} className="flex flex-col gap-1.5 text-base text-ink">
                        <div>{claim.text}</div>
                        <div className="flex flex-wrap gap-2">
                          {claim.citations.map((id) => {
                            const c = citations.get(id);
                            return c ? (
                              <button
                                key={id}
                                type="button"
                                data-citation-link={id}
                                className="rounded-ui text-sm font-medium text-teal underline underline-offset-2 hover:text-ink"
                                onClick={(e) => onOpenCitation(id, e.currentTarget)}
                              >
                                {c.citation}
                              </button>
                            ) : null;
                          })}
                        </div>
                        {claim.facts.length ? (
                          <p className="text-compact text-muted-ink">
                            Facts relied on:{" "}
                            {claim.facts.map((f, i) => (
                              <span key={f}>
                                {i ? ", " : ""}
                                {factIds.has(f) ? (
                                  <a href={`#${factAnchor(f)}`} className="underline underline-offset-2">
                                    {f}
                                  </a>
                                ) : f.startsWith(BACKGROUND_FACT_PREFIX) ? (
                                  <span title="Background fact label from the research draft. It has no separate record.">
                                    {f} <span className="sr-only">(background fact label, no separate record)</span>
                                  </span>
                                ) : (
                                  f
                                )}
                              </span>
                            ))}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </section>
          );
        })}
      </section>
    </article>
  );
}
