import { useState } from "react";
import { AccessCleanup } from "./access-cleanup";
import { useSession, useSessionStore } from "./session/session-provider";
import { ReviewerDataProvider } from "./reviewer-data/reviewer-data-provider";
import { useUnsavedWorkRegistry } from "./unsaved-work";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LoadingState } from "@/components/ui/loading-state";
import { hasAdminRights } from "@/lib/session/session-store";

/**
 * Connects the session to the presentational AppShell and starts the live reviewer data.
 * Sign-out flushes unsaved review work first; if that fails, the user decides (UI_UX 3.4).
 */
export function SignedInShell() {
  const session = useSession();
  const store = useSessionStore();
  const registry = useUnsavedWorkRegistry();
  const [ask, setAsk] = useState<((leave: boolean) => void) | null>(null);
  if (session.status !== "signed-in" || session.profile.state !== "ready") return <LoadingState />;

  const signOut = async (): Promise<boolean> => {
    if (registry.hasUnsaved() && !(await registry.flushAll())) {
      const leave = await new Promise<boolean>((resolve) => setAsk(() => resolve));
      setAsk(null);
      if (!leave) return false;
    }
    await store?.signOut();
    return true;
  };

  return (
    <ReviewerDataProvider key={session.user.uid} uid={session.user.uid}>
      <AccessCleanup />
      <AppShell
        reviewerId={session.profile.reviewerId}
        email={session.profile.email}
        isAdmin={hasAdminRights(session)}
        onSignOut={signOut}
      />
      <Dialog
        open={ask !== null}
        onClose={() => ask?.(false)}
        title="Your changes are not saved"
        dismissible={false}
        footer={
          <>
            <Button data-initial-focus onClick={() => ask?.(false)}>
              Stay and retry
            </Button>
            <Button variant="destructive" onClick={() => ask?.(true)}>
              Sign out without saving
            </Button>
          </>
        }
      >
        <p className="text-base text-ink">
          Your latest review changes could not be saved. If you sign out now, they are lost: nothing is kept in this
          browser.
        </p>
      </Dialog>
    </ReviewerDataProvider>
  );
}
