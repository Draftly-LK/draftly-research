// P11 Account (FR-005, NFR-03).
import { X } from "lucide-react";
import { useNavigate } from "react-router";
import { useSession, useSessionStore } from "@/app/session/session-provider";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { hasAdminRights, homeFor } from "@/lib/session/session-store";

export function AccountPage() {
  const session = useSession();
  const store = useSessionStore();
  const navigate = useNavigate();
  if (session.status !== "signed-in" || session.profile.state !== "ready") return <LoadingState />;
  const { user, profile } = session;
  const rows: Array<[string, string]> = [
    ["Name", user.displayName ?? "Not provided by Google"],
    ["Email", profile.email],
    ["Reviewer ID", profile.reviewerId ?? "Assigned after approval"],
    ["Account status", profile.status === "active" ? "Active" : profile.status],
    ["Role", hasAdminRights(session) ? "Reviewer and administrator" : "Reviewer"],
  ];
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold text-ink">Account</h1>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Close account page"
          onClick={() => {
            // Back to where the user came from; straight to their home if this page was opened directly.
            const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
            if (idx > 0) navigate(-1);
            else navigate(homeFor(session), { replace: true });
          }}
        >
          <X aria-hidden="true" className="size-4" strokeWidth={1.75} />
          Close
        </Button>
      </div>
      <dl className="mt-6 divide-y divide-border rounded-card border border-border bg-surface">
        {rows.map(([term, value]) => (
          <div key={term} className="grid gap-1 px-6 py-4 sm:grid-cols-3">
            <dt className="text-sm text-muted-ink">{term}</dt>
            <dd className="text-sm text-ink sm:col-span-2">{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="session-title" className="mt-8">
        <h2 id="session-title" className="text-xl font-semibold text-ink">
          Signing out
        </h2>
        <p className="mt-2 max-w-[var(--reading-measure)] text-base text-muted-ink">
          Your sign-in lasts until you close this tab or window, or sign out. Signing out also clears the review data
          held in this tab. To end sessions on other devices, sign out there or manage your Google account.
        </p>
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() => void store?.signOut().then(() => navigate("/", { replace: true }))}
        >
          Sign out
        </Button>
      </section>
      <section aria-labelledby="licences-title" className="mt-10">
        <h2 id="licences-title" className="text-xl font-semibold text-ink">
          About and licences
        </h2>
        <p className="mt-2 text-sm text-muted-ink">
          Fonts: IBM Plex Sans (Copyright 2017 IBM Corp., Reserved Font Name "Plex") and Source Serif 4 (Copyright 2014
          The Source Serif 4 Project Authors), both under the SIL Open Font License 1.1.
        </p>
      </section>
    </div>
  );
}
