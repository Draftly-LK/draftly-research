// P06 route placeholder (Phase 06). Shows the assigned question read-only so the dashboard links,
// the RequireAssignment guard, the TanStack Query cache and lastQuestion (FR-016) can be checked.
// The annotation workspace itself (answer, citations, evidence, review form) is Phase 07.
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Construction } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router";
import { useSession } from "@/app/session/session-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { errorCode, problemOf } from "@/lib/errors";
import { questionQuery } from "@/lib/firestore/datasets-repo";
import { setLastQuestion } from "@/lib/firestore/reviewer-backend";

export function QuestionPreview() {
  const { datasetVersion = "", questionId = "" } = useParams();
  const session = useSession();
  const question = useQuery(questionQuery(datasetVersion, questionId));
  const uid = session.status === "signed-in" ? session.user.uid : null;
  const last =
    session.status === "signed-in" && session.profile.state === "ready" ? session.profile.lastQuestion : null;
  const loaded = question.isSuccess;

  // FR-016: remember the last opened question; one write only when it changes.
  useEffect(() => {
    if (!uid || !loaded) return;
    if (last?.datasetVersion === datasetVersion && last.questionId === questionId) return;
    setLastQuestion(uid, datasetVersion, questionId).catch(() => undefined);
  }, [uid, loaded, last?.datasetVersion, last?.questionId, datasetVersion, questionId]);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <Link
        to="/review"
        className="inline-flex items-center gap-1.5 rounded-ui text-sm font-medium text-muted-ink hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Your reviews
      </Link>
      {question.isPending ? (
        <div role="status" className="mt-6 flex max-w-[var(--reading-measure)] flex-col gap-3">
          <span className="sr-only">Loading the question…</span>
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-24" />
          <Skeleton className="h-12" />
        </div>
      ) : question.isError ? (
        <div className="mt-6">
          <ErrorState
            title={
              problemOf(errorCode(question.error)) === "permission"
                ? "You don't have access to this question"
                : "The question could not be loaded"
            }
            code={errorCode(question.error)}
            action={<Button onClick={() => void question.refetch()}>Try again</Button>}
          />
        </div>
      ) : (
        <article className="mt-6 flex max-w-[var(--reading-measure)] flex-col gap-6">
          <header>
            <h1 className="font-display text-3xl font-semibold text-ink">{question.data.id}</h1>
            <p className="mt-2 text-compact text-muted-ink">
              Matter {question.data.matter} · {question.data.session} · reference date {question.data.date}
            </p>
          </header>
          <section aria-labelledby="scenario-title">
            <h2 id="scenario-title" className="text-xl font-semibold text-ink">
              Scenario
            </h2>
            <p className="mt-2 text-base whitespace-pre-wrap text-ink">{question.data.background}</p>
          </section>
          {question.data.facts.length ? (
            <section aria-labelledby="facts-title">
              <h2 id="facts-title" className="text-xl font-semibold text-ink">
                Facts added by the research team
              </h2>
              <ul className="mt-2 list-disc pl-6 text-base text-ink">
                {question.data.facts.map((f) => (
                  <li key={f.id}>{f.text}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="question-title">
            <h2 id="question-title" className="text-xl font-semibold text-ink">
              Question
            </h2>
            <p className="mt-2 text-base whitespace-pre-wrap text-ink">{question.data.question}</p>
          </section>
          <p className="flex items-start gap-2 rounded-ui border border-border bg-surface px-4 py-3 text-sm text-muted-ink">
            <Construction aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
            The review workspace, with the proposed answer, citations, statute sources and the review form, is built in
            Phase 07. Nothing can be reviewed on this page yet.
          </p>
        </article>
      )}
    </div>
  );
}
