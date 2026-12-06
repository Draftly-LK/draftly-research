// P02 Sign-in (FR-002, FR-006). Google identity only; authorisation comes from the users
// document and Firestore rules. Against the emulator, Google sign-in is simulated.
import { LogIn, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { safeNextPath } from "@/app/guards";
import { useSession } from "@/app/session/session-provider";
import { Wordmark } from "@/components/layout/wordmark";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { completeRedirectSignIn, signInWithGoogle } from "@/lib/auth";
import { homeFor } from "@/lib/session/session-store";
import { heldDrafts } from "@/app/held-drafts";

export function SignInPage() {
  const session = useSession();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void completeRedirectSignIn().then((r) => {
      if (!r.ok && r.code !== "auth/no-auth-event") setError(r.message);
    });
  }, []);

  if (session.status === "signed-in") {
    const { profile } = session;
    if (profile.state === "loading") return <LoadingState label="Signing you in…" />;
    const home = homeFor(session);
    if (home !== "/access" && params.get("next")) return <Navigate to={safeNextPath(params.get("next"))} replace />;
    return <Navigate to={home} replace />;
  }

  const ended = session.status === "signed-out" && session.reason === "ended";
  const start = async () => {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    if (!result.ok) setError(result.message);
    setBusy(false);
  };

  return (
    <div className="mx-auto grid max-w-[1240px] gap-0 px-4 py-10 sm:px-6 md:grid-cols-2">
      <section
        data-surface="inverse"
        className="hidden flex-col justify-between rounded-l-card bg-linear-to-br from-navy-800 via-navy-900 to-navy-950 p-8 md:flex"
        aria-hidden="true"
      >
        <Wordmark tone="dark" />
        <p className="font-display text-2xl font-semibold text-on-dark">Expert review of statutory answers</p>
      </section>
      <section
        aria-labelledby="sign-in-title"
        className="rounded-card border border-border bg-surface p-8 md:rounded-l-none md:border-l-0"
      >
        <h1 id="sign-in-title" className="text-2xl font-semibold text-ink">
          Sign in
        </h1>
        <p className="mt-2 text-base text-muted-ink">Use the Google account the research team invited.</p>
        {ended ? (
          <p
            role="status"
            className="mt-4 rounded-ui border border-border-control bg-hover-bg px-4 py-3 text-sm text-ink"
          >
            Your session ended. Sign in again to continue.
            {heldDrafts.count() > 0
              ? " Your unsaved review changes are kept in this tab: sign in with the same account to get them back. Signing in with another account discards them."
              : ""}
          </p>
        ) : null}
        <div className="mt-6">
          <Button variant="primary" loading={busy} onClick={() => void start()} disabled={session.status === "loading"}>
            <LogIn aria-hidden="true" strokeWidth={1.5} />
            Continue with Google
          </Button>
        </div>
        <div aria-live="assertive">
          {error ? (
            <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-red">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
              <span>{error}</span>
            </p>
          ) : null}
        </div>
        <p className="mt-8 text-compact text-muted-ink">
          Signing in confirms who you are. The research team decides what you can access.
        </p>
      </section>
    </div>
  );
}
