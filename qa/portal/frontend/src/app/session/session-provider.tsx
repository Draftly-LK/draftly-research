import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  SessionStore,
  type SessionBackend,
  type SessionState,
  type SessionStoreOptions,
} from "@/lib/session/session-store";
import { heldDrafts } from "../held-drafts";
import { LoadFailed, loadChunk } from "../load-chunk";
import { unsavedWork } from "../unsaved-work";

/** Re-check claims at most once a minute when the window regains focus (stale admin claims). */
const CLAIM_REFRESH_INTERVAL_MS = 60_000;

const SessionContext = createContext<SessionStore | null>(null);

/** ST-A5: an unexpected end of session keeps unsaved drafts in memory for the same account only. */
const keepDrafts: Pick<SessionStoreOptions, "onSessionEnded" | "onAccount"> = {
  onSessionEnded: (uid) => heldDrafts.hold(uid, unsavedWork.holdAll()),
  onAccount: (uid) => heldDrafts.keepOnly(uid),
};

/** Starts the session store with the Firebase backend, loaded on demand. */
export function SessionProvider({ children, backend }: { children: ReactNode; backend?: SessionBackend }) {
  const queryClient = useQueryClient();
  const [store, setStore] = useState<SessionStore | null>(() =>
    backend ? new SessionStore(backend, { onReset: () => queryClient.clear(), ...keepDrafts }) : null,
  );

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (store) return store.start();
    let cancelled = false;
    let stop: (() => void) | undefined;
    loadChunk(() => import("@/lib/session/firebase-backend")).then(
      ({ firebaseSessionBackend }) => {
        if (cancelled) return;
        const created = new SessionStore(firebaseSessionBackend, { onReset: () => queryClient.clear(), ...keepDrafts });
        stop = created.start();
        setStore(created);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [store, queryClient]);

  useEffect(() => {
    if (!store) return;
    let last = 0;
    const onFocus = () => {
      const now = Date.now();
      if (now - last < CLAIM_REFRESH_INTERVAL_MS) return;
      last = now;
      void store.refreshClaims();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store]);

  if (failed) return <LoadFailed standalone />;
  return <SessionContext value={store}>{children}</SessionContext>;
}

const LOADING: SessionState = { status: "loading" };
const noop = () => () => undefined;

export function useSession(): SessionState {
  const store = use(SessionContext);
  return useSyncExternalStore(store?.subscribe ?? noop, store?.getSnapshot ?? (() => LOADING));
}

export function useSessionStore(): SessionStore | null {
  return use(SessionContext);
}
