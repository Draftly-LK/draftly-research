import { useSession, useSessionStore } from "./session/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingState } from "@/components/ui/loading-state";

/** Connects the session to the presentational AppShell. */
export function SignedInShell() {
  const session = useSession();
  const store = useSessionStore();
  if (session.status !== "signed-in" || session.profile.state !== "ready") return <LoadingState />;
  return (
    <AppShell
      reviewerId={session.profile.reviewerId}
      email={session.profile.email}
      isAdmin={session.isAdminClaim}
      onSignOut={async () => {
        await store?.signOut();
      }}
    />
  );
}
