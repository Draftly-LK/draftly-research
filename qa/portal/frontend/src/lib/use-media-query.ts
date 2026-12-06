// Subscribe to a CSS media query (responsive workspace layouts, UI_UX_SPECIFICATION.md 7).
import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (callback) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener("change", callback);
      return () => list.removeEventListener("change", callback);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : true),
    () => true,
  );
}
