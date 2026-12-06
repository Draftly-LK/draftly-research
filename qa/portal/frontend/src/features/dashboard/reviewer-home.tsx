// P05 entry point. Phase 05 confirms access only; the question queue is built in Phase 07.
import { ClipboardList } from "lucide-react";
import { useSession } from "@/app/session/session-provider";

export function ReviewerHome() {
  const session = useSession();
  const reviewerId =
    session.status === "signed-in" && session.profile.state === "ready" ? session.profile.reviewerId : null;
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-ink">Your reviews</h1>
      <p className="mt-2 text-base text-muted-ink">Reviewer {reviewerId ?? "—"}</p>
      <div className="mt-8 flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-8">
        <ClipboardList aria-hidden="true" className="size-6 text-muted-ink" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-ink">Your assigned questions will appear here</h2>
        <p className="max-w-[var(--reading-measure)] text-sm text-muted-ink">
          This development build checks sign-in and access only. The question list and review workspace are built in
          Phase 07.
        </p>
      </div>
    </div>
  );
}
