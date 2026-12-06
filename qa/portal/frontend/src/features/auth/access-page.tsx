// P03 Access (FR-003, FR-004, FR-006): pending, suspended and account-setup states.
// Live: when an admin approves the account, the page moves on without a reload (P03-2).
import { Clock, Lock, RefreshCw } from "lucide-react";
import { Navigate, useNavigate } from "react-router";
import { useSession, useSessionStore } from "@/app/session/session-provider";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { homeFor } from "@/lib/session/session-store";

/** a•••@gmail.com (P03-3). */
export function maskEmail(email: string | null): string {
  if (!email) return "your Google account";
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 1)}•••@${domain}`;
}

export function AccessPage() {
  const session = useSession();
  const store = useSessionStore();
  const navigate = useNavigate();
  if (session.status !== "signed-in") return <LoadingState />;
  const { profile, user } = session;
  if (profile.state === "ready" && profile.status === "active") return <Navigate to={homeFor(session)} replace />;

  const signOut = async (thenSignIn: boolean) => {
    await store?.signOut();
    navigate(thenSignIn ? "/sign-in" : "/", { replace: true });
  };
  const actions = (
    <div className="flex flex-wrap gap-3 pt-2">
      <Button variant="secondary" onClick={() => void signOut(false)}>
        Sign out
      </Button>
      <Button variant="ghost" onClick={() => void signOut(true)}>
        Use another account
      </Button>
    </div>
  );

  if (profile.state === "loading" || profile.state === "missing") {
    return (
      <AccessLayout>
        <LoadingState label="Setting up your account…" />
      </AccessLayout>
    );
  }
  if (profile.state === "error") {
    return (
      <AccessLayout>
        <ErrorState
          title="We couldn't check your access"
          code={profile.code}
          action={
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" onClick={() => store?.retryProfile()}>
                Try again
              </Button>
              {actions}
            </div>
          }
        >
          This is usually a connection problem.
        </ErrorState>
      </AccessLayout>
    );
  }
  const suspended = profile.status === "suspended";
  return (
    <AccessLayout>
      <ErrorState
        icon={suspended ? Lock : Clock}
        title={suspended ? "Access paused" : "Waiting for approval"}
        action={actions}
      >
        {suspended ? (
          <p>
            Your access to the review portal is paused. Your submitted reviews are kept. Contact the research team if
            you think this is a mistake.
          </p>
        ) : (
          <p>
            You're signed in as {maskEmail(user.email)}. The research team approves each reviewer before questions are
            assigned. Nothing else is needed from you now.
          </p>
        )}
      </ErrorState>
      {suspended ? null : (
        <p className="mt-6 flex items-start gap-2 text-compact text-muted-ink">
          <RefreshCw aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
          This page updates by itself when your account is approved.
        </p>
      )}
    </AccessLayout>
  );
}
