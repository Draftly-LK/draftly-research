// Route guards (ARCHITECTURE.md ADR-011 section 13.2). User experience only:
// Firestore Security Rules remain the security boundary.
import { useState } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useReviewerData, useReviewerDataStore } from "./reviewer-data/reviewer-data-provider";
import { hasAdminRights } from "@/lib/session/session-store";
import { useSession } from "./session/session-provider";
import { useHasUnsavedWork } from "./unsaved-work";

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

/**
 * ST-A2, ST-A3: only active accounts pass; pending, suspended or new accounts see /access.
 * Exception (ST-A3): when an account is suspended while a review has unsaved text, the workspace
 * stays on screen, read-only, so the text can be copied. Nothing more can be written: the rules
 * deny every request from a suspended account.
 */
export function RequireActive() {
  const session = useSession();
  const holdForUnsaved = useHasUnsavedWork();
  if (session.status !== "signed-in") return <LoadingState />;
  const { profile } = session;
  if (profile.state === "loading") return <LoadingState label="Checking your access…" />;
  if (profile.state === "error") {
    return <ErrorState title="We couldn't check your access" code={profile.code} />;
  }
  if (profile.state === "missing") return <Navigate to="/access" replace />;
  if (profile.status === "suspended" && holdForUnsaved) return <Outlet />;
  if (profile.status !== "active") return <Navigate to="/access" replace />;
  return <Outlet />;
}

/** ST-A4: admin routes need the admin claim, the adminRole field and an active account (option B). */
export function RequireAdmin() {
  const session = useSession();
  if (session.status !== "signed-in") return <LoadingState />;
  if (!hasAdminRights(session)) return <Navigate to="/denied" replace />;
  return <Outlet />;
}

/**
 * ST-A4: a question route needs an active assignment for that dataset version and question
 * in the live assignment set. The rules deny the question read anyway (T2).
 * ST-A6: if the assignment is revoked while the question is open, the workspace stays (read-only,
 * unsaved text visible); a direct URL to a revoked question is still denied.
 * S30: the same holds when the assignment listener is refused while the question is open (an
 * account suspended while offline is refused on reconnect); the workspace locks itself.
 */
export function RequireAssignment() {
  const { datasetVersion, questionId } = useParams();
  const { assignments } = useReviewerData();
  const store = useReviewerDataStore();
  const [admitted, setAdmitted] = useState<string | null>(null);
  const key = `${datasetVersion}/${questionId}`;
  if (assignments.state === "loading") return <LoadingState label="Checking your assignment…" />;
  if (assignments.state === "error") {
    if (admitted === key) return <Outlet />; // open review: the workspace locks it and keeps the text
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
  const found = assignments.items.find((a) => a.datasetVersion === datasetVersion && a.questionId === questionId);
  if (found?.active) {
    if (admitted !== key) setAdmitted(key); // remembered from an earlier render (React-supported pattern)
    return <Outlet />;
  }
  if (found && admitted === key) return <Outlet />; // revoked while open
  return <Navigate to="/denied" replace />;
}

/** Accept only same-origin portal paths as a post-sign-in destination (P02-4). */
export function safeNextPath(raw: string | null): string {
  if (!raw) return "/review";
  const path = decodeURIComponent(raw);
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/review";
}
