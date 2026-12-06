// Phase 09 reliability: the Firebase-backed modules are loaded on demand. A download can fail
// (the connection drops, or a new release replaced the old files). One retry covers a brief
// interruption; after that the page says so in plain words instead of loading forever.
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

export const CHUNK_RETRY_DELAY_MS = 1_000;

/** Run `load`, retrying once after a short pause. Rejects with the last error. */
export async function loadChunk<T>(load: () => Promise<T>, delayMs = CHUNK_RETRY_DELAY_MS): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return load();
  }
}

/** Shown when a module could not be downloaded even after the retry. */
export function LoadFailed({ standalone = false }: { standalone?: boolean }) {
  const content = (
    <div role="alert" className="mx-auto max-w-xl px-4 py-16">
      <ErrorState
        title="The portal could not finish loading"
        code="load-failed"
        action={
          <Button onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Reload the page
          </Button>
        }
      >
        Part of the portal did not download, usually because the internet connection dropped or the portal was updated a
        moment ago. Work that was already saved is not affected. Check your connection, then reload the page.
      </ErrorState>
    </div>
  );
  return standalone ? <main id="main">{content}</main> : content;
}
