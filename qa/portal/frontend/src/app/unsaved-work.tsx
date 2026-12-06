// Unsaved-change protection across the app (UI_UX_SPECIFICATION.md 3.4, ST-A3; FR-038).
// The open review editor registers here, so sign-out can flush first, the tab can warn before
// closing, and a suspension can keep the workspace on screen (read-only) while text is unsaved.
import { createContext, use, useSyncExternalStore } from "react";
import type { HeldDraft } from "./held-drafts";

export interface UnsavedWork {
  /** True while edits are not acknowledged by the server (SV-1 to SV-5). */
  hasUnsaved(): boolean;
  /** Save now; true when everything is acknowledged. */
  flush(): Promise<boolean>;
  /** The unsaved draft to keep if the session ends unexpectedly (ST-A5), or null. */
  hold?(): HeldDraft | null;
}

export class UnsavedWorkRegistry {
  private readonly entries = new Set<UnsavedWork>();
  private readonly subscribers = new Set<() => void>();
  private value = false;

  register(work: UnsavedWork): () => void {
    this.entries.add(work);
    this.changed();
    return () => {
      this.entries.delete(work);
      this.changed();
    };
  }

  /** Call when a registered editor's state changes. */
  changed(): void {
    const next = [...this.entries].some((w) => w.hasUnsaved());
    if (next === this.value) return;
    this.value = next;
    for (const s of this.subscribers) s();
  }

  hasUnsaved = (): boolean => this.value;

  /** Unsaved drafts of every open editor, for an unexpected end of session (ST-A5). */
  holdAll(): HeldDraft[] {
    return [...this.entries].flatMap((w) => {
      const h = w.hold?.();
      return h ? [h] : [];
    });
  }

  subscribe = (callback: () => void): (() => void) => {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  };

  /**
   * Save every open editor. False when any save fails or is not acknowledged within `timeoutMs`
   * (a connection that is up but not answering), so sign-out can ask instead of hanging.
   */
  async flushAll(timeoutMs = FLUSH_TIMEOUT_MS): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    const saved = Promise.all([...this.entries].map((w) => (w.hasUnsaved() ? w.flush() : true))).then((r) =>
      r.every(Boolean),
    );
    try {
      return await Promise.race([saved, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}

/** How long sign-out waits for unsaved work to be acknowledged before asking. */
export const FLUSH_TIMEOUT_MS = 10_000;

/** One registry for the page; tests may provide their own. */
export const unsavedWork = new UnsavedWorkRegistry();
const RegistryContext = createContext<UnsavedWorkRegistry>(unsavedWork);
export const UnsavedWorkProvider = RegistryContext;

export function useUnsavedWorkRegistry(): UnsavedWorkRegistry {
  return use(RegistryContext);
}

export function useHasUnsavedWork(): boolean {
  const registry = useUnsavedWorkRegistry();
  return useSyncExternalStore(registry.subscribe, registry.hasUnsaved, () => false);
}
