// P12 entry point. Phase 05 confirms administrator access only; admin pages arrive in Phase 08.
import { ShieldCheck } from "lucide-react";

export function AdminHome() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-ink">Administration</h1>
      <div className="mt-8 flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-8">
        <ShieldCheck aria-hidden="true" className="size-6 text-muted-ink" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-ink">You are signed in as an administrator</h2>
        <p className="max-w-[var(--reading-measure)] text-sm text-muted-ink">
          Reviewer approval, assignments and progress are built in Phase 08. Administrator rights are granted and
          revoked by the operator, never from this portal.
        </p>
      </div>
    </div>
  );
}
