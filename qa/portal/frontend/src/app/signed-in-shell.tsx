import { useSession, useSessionStore } from "./session/session-provider";
import { ReviewerDataProvider } from "./reviewer-data/reviewer-data-provider";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingState } from "@/components/ui/loading-state";

/** Connects the session to the presentational AppShell and starts the live reviewer data. */
export function SignedInShell() {
  const session = useSession();
  const store = useSessionStore();
  if (session.status !== "signed-in" || session.profile.state !== "ready") return <LoadingState />;
  return (
    <ReviewerDataProvider key={session.user.uid} uid={session.user.uid}>
      <AppShell
        reviewerId={session.profile.reviewerId}
        email={session.profile.email}
        isAdmin={session.isAdminClaim}
        onSignOut={async () => {
          await store?.signOut();
        }}
      />
    </ReviewerDataProvider>
  );
}
