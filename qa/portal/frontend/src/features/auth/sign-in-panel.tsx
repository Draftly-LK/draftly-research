// Right-hand panel of the public split screen (P01 landing, P02 sign-in; FR-001, FR-002, FR-006).
// Google identity only; authorisation comes from the users document and Firestore rules. Against
// the emulator, Google sign-in is simulated. The sign-in flow itself is unchanged from Phase 05.
import { ArrowRight, Lock, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import logoMarkBlue from "@/assets/brand-mark-blue.png";
import googleG from "@/assets/google-g.svg";
import { safeNextPath } from "@/app/guards";
import { heldDrafts } from "@/app/held-drafts";
import { useSession } from "@/app/session/session-provider";
import { Button, buttonClass } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { completeRedirectSignIn, redirectPending, signInWithGoogle } from "@/lib/auth";
import { homeFor } from "@/lib/session/session-store";

/** Google "G" mark, as Google's sign-in branding guidelines ask for on sign-in buttons (asset file,
 * so its brand colours stay out of component code). */
function GoogleMark() {
  return <img src={googleG} alt="" aria-hidden="true" className="size-[18px] shrink-0" />;
}

export function SignInPanel({ landing = false }: { landing?: boolean }) {
  const session = useSession();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // On the landing page, only when this tab started a redirect sign-in (see redirectPending).
    if (landing && !redirectPending()) return;
    void completeRedirectSignIn().then((r) => {
      if (!r.ok && r.code !== "auth/no-auth-event") setError(r.message);
    });
  }, [landing]);

  // The sign-in page always forwards a signed-in user; the landing page does so only after the
  // user signs in from it, and otherwise offers a link (visiting "/" must not move anyone).
  if (session.status === "signed-in" && (!landing || started)) {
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
    setStarted(true);
    const result = await signInWithGoogle();
    if (!result.ok) setError(result.message);
    setBusy(false);
  };

  return (
    <section aria-labelledby="sign-in-title" className="flex w-full max-w-sm flex-col items-center text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-selected-bg">
        <img src={logoMarkBlue} alt="" aria-hidden="true" className="size-12 object-contain" />
      </span>
      <p className="mt-4 text-xs font-semibold tracking-[0.12em] text-muted-ink uppercase">Research portal</p>
      <h1 id="sign-in-title" className="mt-2 text-2xl font-semibold text-ink">
        Welcome to Draftly.
      </h1>
      <p className="mt-2 text-base text-muted-ink">Sign in to access your legal research workspace.</p>

      {ended ? (
        <p
          role="status"
          className="mt-5 w-full rounded-ui border border-border-control bg-hover-bg px-4 py-3 text-left text-sm text-ink"
        >
          Your session ended. Sign in again to continue.
          {heldDrafts.count() > 0
            ? " Your unsaved review changes are kept in this tab: sign in with the same account to get them back. Signing in with another account discards them."
            : ""}
        </p>
      ) : null}

      <div className="mt-6 w-full">
        {session.status === "signed-in" ? (
          <Link to={homeFor(session)} className={`${buttonClass("primary")} w-full`}>
            Go to your workspace
            <ArrowRight aria-hidden="true" strokeWidth={1.5} />
          </Link>
        ) : (
          <Button
            variant="secondary"
            className="min-h-11 w-full gap-3 px-5 text-base shadow-sm"
            loading={busy}
            onClick={() => void start()}
            disabled={session.status === "loading"}
          >
            <GoogleMark />
            Continue with Google
          </Button>
        )}
      </div>
      <div aria-live="assertive" className="w-full">
        {error ? (
          <p role="alert" className="mt-4 flex items-start gap-2 text-left text-sm text-red">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
            <span>{error}</span>
          </p>
        ) : null}
      </div>

      <p className="mt-5 flex items-center gap-1.5 text-sm text-muted-ink">
        <Lock aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
        Approved reviewers only
      </p>
      <p className="mt-2 text-compact text-muted-ink">
        Signing in confirms who you are. The research team decides what you can access; if you were not invited, please
        contact the team first.
      </p>

      <div className="mt-8 w-full border-t border-border pt-5 text-left">
        <h2 className="text-sm font-semibold text-ink">Your data</h2>
        <p className="mt-1 text-compact text-muted-ink">
          The privacy notice (what is stored, who can see it and for how long) is being prepared by the research lead
          and will be published before any reviewer signs in.
        </p>
        <p className="mt-3 text-compact text-muted-ink">
          This portal records expert assessments for research. It does not give legal advice and does not decide whether
          a legal claim is correct.
        </p>
      </div>
    </section>
  );
}
