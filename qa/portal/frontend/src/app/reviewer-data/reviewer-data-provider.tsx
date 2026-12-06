// Provides the live reviewer data (own assignments and reviews) to every signed-in page
// (ADR-011 section 13.3). Mounted per account: SignedInShell keys it by uid, so an account
// switch always starts from an empty store. The Firebase backend is loaded on demand.
import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ListenerRegistry } from "@/lib/listener-registry";
import {
  ReviewerDataStore,
  type ReviewerDataBackend,
  type ReviewerDataState,
} from "@/lib/reviewer-data/reviewer-data-store";
import { LoadFailed, loadChunk } from "../load-chunk";
import { useSessionStore } from "../session/session-provider";

const BackendContext = createContext<ReviewerDataBackend | null>(null);
const StoreContext = createContext<ReviewerDataStore | null>(null);

/** Inject a backend (tests). Without it the Firebase backend is used. */
export function ReviewerBackendProvider({ backend, children }: { backend: ReviewerDataBackend; children: ReactNode }) {
  return <BackendContext value={backend}>{children}</BackendContext>;
}

export function ReviewerDataProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const injected = use(BackendContext);
  const session = useSessionStore();
  const [registry] = useState(() => session?.listeners ?? new ListenerRegistry());
  const [store, setStore] = useState<ReviewerDataStore | null>(() =>
    injected ? new ReviewerDataStore(injected, uid, registry) : null,
  );

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!store) {
      let cancelled = false;
      loadChunk(() => import("@/lib/firestore/reviewer-backend")).then(
        ({ firebaseReviewerBackend }) => {
          if (!cancelled) setStore(new ReviewerDataStore(firebaseReviewerBackend, uid, registry));
        },
        () => {
          if (!cancelled) setFailed(true);
        },
      );
      return () => {
        cancelled = true;
      };
    }
    store.start();
    return () => store.stop();
  }, [store, uid, registry]);

  if (!store && failed) return <LoadFailed />;
  return <StoreContext value={store}>{children}</StoreContext>;
}

const LOADING: ReviewerDataState = { assignments: { state: "loading" }, reviews: { state: "loading" } };
const noop = () => () => undefined;

export function useReviewerData(): ReviewerDataState {
  const store = use(StoreContext);
  return useSyncExternalStore(store?.subscribe ?? noop, store?.getSnapshot ?? (() => LOADING));
}

export function useReviewerDataStore(): ReviewerDataStore | null {
  return use(StoreContext);
}
