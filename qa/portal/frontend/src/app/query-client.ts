import { QueryClient } from "@tanstack/react-query";

/**
 * TanStack Query holds immutable reads only (question docs, dataset metadata,
 * statute files): ARCHITECTURE.md ADR-011 section 13.3. Live data uses Firestore listeners.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        retry: (failures, error) => failures < 2 && isTransient(error),
      },
    },
  });
}

function isTransient(error: unknown): boolean {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  return code === "unavailable" || code === "deadline-exceeded" || error instanceof TypeError;
}
