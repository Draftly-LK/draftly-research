// Route guards (ARCHITECTURE.md ADR-011 section 13.2). User experience only:
// Firestore Security Rules remain the security boundary.
import { Navigate, Outlet, useLocation, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useReviewerData, useReviewerDataStore } from "./reviewer-data/reviewer-data-provider";
import { useSession } from "./session/session-provider";

/** ST-A1: signed-out users go to sign-in with a safe return path. */
export function RequireSession() {
  const session = useSession();
  const location = useLocation();
  if (session.status === "loading") return <LoadingState label="Checking your sign-in…" />;
  if (session.status === "signed-out") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  return <Outlet />;
}

/** ST-A2, ST-A3: only active accounts pass; pending, suspended or new accounts see /access. */
export function RequireActive() {
  const session = useSession();
  if (session.status !== "signed-in") return <LoadingState />;
  const { profile } = session;
  if (profile.state === "loading") return <LoadingState label="Checking your access…" />;
  if (profile.state === "error") {
    return <ErrorState title="We couldn't check your access" code={profile.code} />;
  }
  if (profile.state === "missing" || profile.status !== "active") return <Navigate to="/access" replace />;
  return <Outlet />;
}

/** ST-A4: admin routes need the admin claim and an active account. */
export function RequireAdmin() {
  const session = useSession();
  if (session.status !== "signed-in") return <LoadingState />;
  const active = session.profile.state === "ready" && session.profile.status === "active";
  if (!session.isAdminClaim || !active) return <Navigate to="/denied" replace />;
  return <Outlet />;
}

/**
 * ST-A4: a question route needs an active assignment for that dataset version and question
 * in the live assignment set. The rules deny the question read anyway (T2).
 */
export function RequireAssignment() {
  const { datasetVersion, questionId } = useParams();
  const { assignments } = useReviewerData();
  const store = useReviewerDataStore();
  if (assignments.state === "loading") return <LoadingState label="Checking your assignment…" />;
  if (assignments.state === "error") {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
        <ErrorState
          title="We couldn't check your assignment"
          code={assignments.code}
          action={<Button onClick={() => store?.retry()}>Try again</Button>}
        />
      </div>
    );
  }
  const assigned = assignments.items.some(
    (a) => a.active && a.datasetVersion === datasetVersion && a.questionId === questionId,
  );
  return assigned ? <Outlet /> : <Navigate to="/denied" replace />;
}

/** Accept only same-origin portal paths as a post-sign-in destination (P02-4). */
export function safeNextPath(raw: string | null): string {
  if (!raw) return "/review";
  const path = decodeURIComponent(raw);
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/review";
}
