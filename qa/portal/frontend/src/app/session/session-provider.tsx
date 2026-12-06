import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { SessionStore, type SessionBackend, type SessionState } from "@/lib/session/session-store";

const SessionContext = createContext<SessionStore | null>(null);

/** Starts the session store with the Firebase backend, loaded on demand. */
export function SessionProvider({ children, backend }: { children: ReactNode; backend?: SessionBackend }) {
  const queryClient = useQueryClient();
  const [store, setStore] = useState<SessionStore | null>(() =>
    backend ? new SessionStore(backend, { onReset: () => queryClient.clear() }) : null,
  );

  useEffect(() => {
    if (store) return store.start();
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import("@/lib/session/firebase-backend").then(({ firebaseSessionBackend }) => {
      if (cancelled) return;
      const created = new SessionStore(firebaseSessionBackend, { onReset: () => queryClient.clear() });
      stop = created.start();
      setStore(created);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [store, queryClient]);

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
