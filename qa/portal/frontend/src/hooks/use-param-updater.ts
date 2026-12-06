// URL search-parameter updates that never lose an earlier change (Phase 09, CI finding on F-E18).
// React Router's functional `setSearchParams` starts from the parameters of the last render, so two
// updates made before the next render (a filter click quickly followed by typing) lose the first.
// This keeps the latest pending value until React Router renders it.
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router";

export function useParamUpdater(): [URLSearchParams, (change: (next: URLSearchParams) => void) => void] {
  const [params, setParams] = useSearchParams();
  const pending = useRef<URLSearchParams | null>(null);
  useEffect(() => {
    pending.current = null;
  }, [params]);
  const update = useCallback(
    (change: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(pending.current ?? params);
      change(next);
      pending.current = next;
      setParams(next, { replace: true });
    },
    [params, setParams],
  );
  return [params, update];
}
