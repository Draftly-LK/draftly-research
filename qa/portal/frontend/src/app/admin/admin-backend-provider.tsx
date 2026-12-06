// Provides the administration backend to admin pages (Phase 08). The Firestore implementation is
// loaded on demand, so reviewer-only sessions never download it; tests inject a fake.
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import type { AdminBackend } from "@/lib/admin/backend";
import { LoadingState } from "@/components/ui/loading-state";
import { LoadFailed, loadChunk } from "../load-chunk";

const Injected = createContext<AdminBackend | null>(null);
const Ready = createContext<AdminBackend | null>(null);

/** Inject a backend (tests). Without it the Firestore backend is used. */
export function AdminBackendOverride({ backend, children }: { backend: AdminBackend; children: ReactNode }) {
  return <Injected value={backend}>{children}</Injected>;
}

export function AdminBackendProvider({ children }: { children: ReactNode }) {
  const injected = use(Injected);
  const [loaded, setLoaded] = useState<AdminBackend | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    loadChunk(() => import("@/lib/firestore/admin-repo")).then(
      ({ firebaseAdminBackend }) => {
        if (!cancelled) setLoaded(firebaseAdminBackend);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [injected]);
  const backend = injected ?? loaded;
  if (!backend && failed) return <LoadFailed />;
  if (!backend) return <LoadingState label="Loading administration…" />;
  return <Ready value={backend}>{children}</Ready>;
}

export function useAdminBackend(): AdminBackend {
  const backend = use(Ready);
  if (!backend) throw new Error("useAdminBackend outside AdminBackendProvider");
  return backend;
}
