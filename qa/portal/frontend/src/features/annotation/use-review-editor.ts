// Connects a ReviewEditor to the live review listener, the network, the assignment, the session
// and the unsaved-work registry (ARCHITECTURE.md 13.3; UI_UX_SPECIFICATION.md 3.3, 3.4).
import { useEffect, useState, useSyncExternalStore } from "react";
import { heldDrafts } from "@/app/held-drafts";
import { useUnsavedWorkRegistry } from "@/app/unsaved-work";
import {
  hasUnsavedWork,
  realClock,
  ReviewEditor,
  type EditorMeta,
  type EditorSnapshot,
  type ServerReview,
} from "./model/review-editor";
import { useReviewWriter } from "./review-writer";

export interface EditorInputs {
  /** Null until the assignment, question and review listener are ready. */
  meta: EditorMeta | null;
  server: ServerReview | null;
  pending: boolean;
  assignmentActive: boolean;
  sessionActive: boolean;
}

const noop = () => () => undefined;

/** Holds the current editor; the component subscribes to it like any external store. */
class EditorSlot {
  private editor: ReviewEditor | null = null;
  private readonly subscribers = new Set<() => void>();
  get = (): ReviewEditor | null => this.editor;
  set(editor: ReviewEditor | null): void {
    this.editor = editor;
    for (const s of this.subscribers) s();
  }
  subscribe = (callback: () => void): (() => void) => {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  };
}

export function useReviewEditor({ meta, server, pending, assignmentActive, sessionActive }: EditorInputs): {
  editor: ReviewEditor | null;
  snapshot: EditorSnapshot | null;
} {
  const writer = useReviewWriter();
  const registry = useUnsavedWorkRegistry();
  const [slot] = useState(() => new EditorSlot());
  const editor = useSyncExternalStore(slot.subscribe, slot.get, slot.get);
  const key = meta?.aid ?? null;

  // One editor per review; disposed on question change, unmount, sign-out and account switch.
  useEffect(() => {
    if (!meta) return;
    const e = new ReviewEditor(meta, writer, realClock, server);
    // ST-A5: text kept from this account's session that ended unexpectedly.
    const held = heldDrafts.take(meta.uid, meta.aid);
    if (held) e.restore(held);
    const stopRegistry = registry.register({
      hasUnsaved: () => hasUnsavedWork(e.getSnapshot()),
      flush: () => e.flush(),
      hold: () => {
        const h = e.held();
        return h ? { aid: meta.aid, ...h } : null;
      },
    });
    const stopNotify = e.subscribe(() => registry.changed());
    slot.set(e);
    return () => {
      stopNotify();
      stopRegistry();
      e.dispose();
      slot.set(null);
    };
    // The editor is created once per review key; later server values arrive through remote().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, writer, registry, slot]);

  useEffect(() => {
    editor?.remote(server, pending);
  }, [editor, server, pending]);

  useEffect(() => {
    if (!editor) return;
    if (!assignmentActive) editor.setAssignmentActive(false);
  }, [editor, assignmentActive]);

  useEffect(() => {
    if (!editor) return;
    if (!sessionActive) editor.setSessionActive(false);
  }, [editor, sessionActive]);

  // SV-4: the browser's connection state.
  useEffect(() => {
    if (!editor) return;
    const update = () => editor.setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [editor]);

  // 3.4: warn before closing the tab while work is not acknowledged.
  useEffect(() => {
    if (!editor) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedWork(editor.getSnapshot())) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editor]);

  const snapshot = useSyncExternalStore(editor?.subscribe ?? noop, () => editor?.getSnapshot() ?? null);
  return { editor, snapshot };
}
