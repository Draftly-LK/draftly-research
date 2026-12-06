// Evidence pane (P06 evidence list, P07 statute viewer; FR-020 to FR-024).
// Cited provisions in legacy order with the label toggles and per-citation suggestions; opening a
// citation shows the statute source from the corpus (Firestore fallback while D1 is open).
import {
  amendmentLabel,
  amendmentTarget,
  highlightRange,
  isConsolidatedEdition,
  type QuestionDoc,
} from "@draftly-portal/contract";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, TriangleAlert } from "lucide-react";
import { createContext, use, useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { corpusQueries, type CorpusSource } from "@/lib/corpus/corpus-source";
import { firestoreCorpus } from "@/lib/corpus/firestore-corpus";
import { cn } from "@/lib/cn";
import { errorCode } from "@/lib/errors";
import { LabelToggles, ProblemNote, SuggestionBox, type FormProps } from "./review-form";

const CorpusContext = createContext<CorpusSource>(firestoreCorpus);
export const CorpusProvider = CorpusContext;

export function CitationList({
  question,
  form,
  onOpenCitation,
}: {
  question: QuestionDoc;
  form: FormProps;
  onOpenCitation: (citationId: string, origin: HTMLElement) => void;
}) {
  if (!question.citations.length) {
    return (
      <p className="text-sm text-muted-ink">
        The draft has no cited provisions. Add any missing authority in the question.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {question.citations.map((c) => {
        const flagged = form.problems.has(`citation:${c.id}`);
        return (
          <li
            key={c.id}
            data-citation={c.id}
            className={cn(
              "flex flex-col gap-3 rounded-ui border border-border bg-surface p-4",
              flagged && "border-red",
            )}
          >
            <button
              type="button"
              data-citation-link={c.id}
              className="self-start rounded-ui text-left text-base font-semibold text-teal underline underline-offset-2 hover:text-ink"
              onClick={(e) => onOpenCitation(c.id, e.currentTarget)}
            >
              {c.citation}
            </button>
            <blockquote className="border-l-2 border-border-strong pl-3 text-base whitespace-pre-wrap text-ink">
              {c.excerpt}
            </blockquote>
            <LabelToggles
              citationId={c.id}
              citation={c.citation}
              draft={form.draft}
              readOnly={form.readOnly}
              edit={form.edit}
              flagged={flagged}
            />
            {flagged ? (
              <ProblemNote id={`citation-problem-${c.id}`}>
                Choose a label, or explain below why you cannot.
              </ProblemNote>
            ) : null}
            <SuggestionBox {...form} suggestionKey={c.id} label={`Suggestion for ${c.citation}`} />
          </li>
        );
      })}
    </ul>
  );
}

/** Where the source pane is pointed: a section ID, or an Act ID (opens its first section). */
export interface SourceTarget {
  target: string;
  /** The citation that opened it: enables the highlight and the subsection warning. */
  citationId: string | null;
}

export function SourceViewer({
  question,
  datasetVersion,
  source,
  onNavigate,
  onBack,
}: {
  question: QuestionDoc;
  datasetVersion: string;
  source: SourceTarget;
  onNavigate: (target: string) => void;
  onBack: () => void;
}) {
  const corpus = use(CorpusContext);
  const isSection = source.target.includes("/");
  const actId = isSection ? (source.target.split("/")[0] as string) : source.target;
  const instrument = useQuery({ ...corpusQueries.instrument(corpus, datasetVersion, actId), retry: false });
  const sectionId = isSection ? source.target : (instrument.data?.contents[0]?.id ?? null);
  const section = useQuery({
    ...corpusQueries.section(corpus, datasetVersion, sectionId ?? "-/-"),
    enabled: sectionId !== null,
    retry: false,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const loaded = instrument.isSuccess && section.isSuccess;
  const shownSection = section.data?.id;

  // P07-6: the section heading receives focus when a source opens.
  useEffect(() => {
    if (loaded) heading.current?.focus({ preventScroll: false });
  }, [loaded, shownSection]);

  const back = (
    <Button size="sm" onClick={onBack}>
      <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
      Back to citations
    </Button>
  );

  if (instrument.isError || section.isError || (instrument.isSuccess && sectionId === null)) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-base text-ink">
          Source text could not be loaded.
        </p>
        <p className="text-xs text-muted-ink">
          Reference: {errorCode(instrument.error ?? section.error ?? { code: "not-found" })}
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => {
              void instrument.refetch();
              if (sectionId) void section.refetch();
            }}
          >
            Retry source
          </Button>
          {back}
        </div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Opening source…</span>
        {back}
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const act = instrument.data;
  const s = section.data;
  const citation = source.citationId ? question.citations.find((c) => c.id === source.citationId) : undefined;
  // Highlight only for the cited section itself (legacy: the citation's own target).
  const range =
    citation && citation.sectionId === s.id
      ? highlightRange(s.body, [citation.pinpoint?.text, citation.excerpt])
      : null;
  const eventTargets = new Set(s.events.map((e) => e.target));
  const linkedOnly = s.linked.filter((id) => !eventTargets.has(id));

  return (
    <div className="flex flex-col gap-4">
      <div>{back}</div>
      <div>
        <h3 className="text-lg font-semibold text-ink">{act.title}</h3>
        <p className="text-sm text-muted-ink">
          {act.edition.replaceAll("-", " ")}
          {act.publisher ? ` · ${act.publisher}` : ""}
        </p>
        {act.source ? (
          <a
            href={act.source}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 rounded-ui text-sm font-medium text-teal underline underline-offset-2"
          >
            Open source
            <ExternalLink aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="act-sections" className="text-sm font-medium text-ink">
          Act contents
        </label>
        <select
          id="act-sections"
          className="w-full rounded-ui border border-border-control bg-surface px-3 py-2 text-sm text-ink"
          value={s.id}
          onChange={(e) => onNavigate(e.target.value)}
        >
          {act.contents.map((item) => (
            <option key={item.id} value={item.id}>
              {item.number} {item.heading}
            </option>
          ))}
        </select>
      </div>
      <h3 id="source-section" ref={heading} tabIndex={-1} className="text-base font-semibold text-ink">
        {s.citation}
        {s.heading ? ` · ${s.heading}` : ""}
      </h3>
      {isConsolidatedEdition(act.edition) ? (
        <Warning>
          This edition does not establish the wording in force on {question.date || "the question date"}.
        </Warning>
      ) : null}
      {citation?.subsection && citation.sectionId === s.id && !range ? (
        <Warning>The cited subsection could not be highlighted exactly.</Warning>
      ) : null}
      <div className="text-base whitespace-pre-wrap text-ink" data-testid="section-body">
        {s.body ? (
          range ? (
            <>
              {s.body.slice(0, range[0])}
              <mark className="rounded-sm bg-highlight-bg text-ink underline decoration-highlight-edge decoration-2 underline-offset-2">
                {s.body.slice(range[0], range[1])}
              </mark>
              {s.body.slice(range[1])}
            </>
          ) : (
            s.body
          )
        ) : (
          "Section text is unavailable."
        )}
      </div>
      <h3 className="text-base font-semibold text-ink">Recorded amendments</h3>
      {s.events.length || linkedOnly.length ? (
        <ul className="flex flex-col gap-2 text-sm">
          {s.events.map((event, i) => {
            const label = amendmentLabel(event);
            const target = amendmentTarget(event);
            return (
              <li key={`${label}-${i}`}>
                {target ? (
                  <button
                    type="button"
                    className="rounded-ui text-left font-medium text-teal underline underline-offset-2"
                    onClick={() => onNavigate(target)}
                  >
                    {label}
                  </button>
                ) : (
                  <>
                    <strong className="text-ink">{label}</strong>
                    <p className="text-amber-text">Amendment text unavailable in this corpus.</p>
                  </>
                )}
              </li>
            );
          })}
          {linkedOnly.map((id) => (
            <li key={id}>
              <button
                type="button"
                className="rounded-ui text-left font-medium text-teal underline underline-offset-2"
                onClick={() => onNavigate(id)}
              >
                Open amending section {id}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-ink">No amendment entries for this section.</p>
      )}
      {act.amends ? (
        <div>
          <Button size="sm" onClick={() => onNavigate(act.amends as string)}>
            Open principal Act
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-ui border border-amber/40 bg-amber-bg px-3 py-2 text-sm text-amber-text">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
      <span>{children}</span>
    </p>
  );
}
