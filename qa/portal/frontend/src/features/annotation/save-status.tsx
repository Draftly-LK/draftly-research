// SaveStatus (UI_UX_SPECIFICATION.md 3.3): icon plus text; "Saved" only after acknowledgement.
// The live region announces state changes only, never a per-second countdown or keystrokes.
import {
  CircleCheck,
  CloudOff,
  GitCompareArrows,
  LoaderCircle,
  Lock,
  Pencil,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { formatTimeOfDay } from "@/lib/format";
import type { EditorSnapshot } from "./model/review-editor";

interface Presented {
  icon: LucideIcon;
  /** Announced text (stable while the state lasts). */
  label: string;
  tone: "muted" | "warning" | "danger";
  spin?: boolean;
}

export function presentStatus(s: EditorSnapshot): Presented {
  const st = s.status;
  if (s.lock === "revoked")
    return { icon: Lock, label: s.dirty ? "Read-only: not saved" : "Read-only", tone: "warning" };
  if (s.lock === "suspended")
    return { icon: Lock, label: s.dirty ? "Access paused: not saved" : "Access paused", tone: "warning" };
  switch (st.kind) {
    case "submitted":
      return {
        icon: Lock,
        label: `Submitted${s.savedAtMs !== null ? ` ${formatTimeOfDay(s.savedAtMs)}` : ""}, read-only`,
        tone: "muted",
      };
    case "clean":
      return {
        icon: CircleCheck,
        label: s.base ? `Saved${s.savedAtMs !== null ? ` ${formatTimeOfDay(s.savedAtMs)}` : ""}` : "No changes yet",
        tone: "muted",
      };
    case "unsaved":
      return { icon: Pencil, label: "Unsaved changes", tone: "muted" };
    case "saving":
      return { icon: LoaderCircle, label: "Saving…", tone: "muted", spin: true };
    case "retrying":
      return { icon: TriangleAlert, label: "Not saved. Retrying", tone: "danger" };
    case "offline":
      return { icon: CloudOff, label: "Offline: not saved", tone: "warning" };
    case "conflict":
      return { icon: GitCompareArrows, label: "Changed elsewhere", tone: "warning" };
    case "failed":
      return { icon: TriangleAlert, label: "Not saved", tone: "danger" };
  }
}

function useSecondsUntil(atMs: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (atMs === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, [atMs]);
  return atMs === null ? null : Math.max(0, Math.ceil((atMs - now) / 1_000));
}

export function SaveStatus({ snapshot, onRetry }: { snapshot: EditorSnapshot; onRetry: () => void }) {
  const p = presentStatus(snapshot);
  const st = snapshot.status;
  const seconds = useSecondsUntil(st.kind === "retrying" ? st.retryAtMs : null);
  const Icon = p.icon;
  const color = p.tone === "danger" ? "text-red" : p.tone === "warning" ? "text-amber-text" : "text-muted-ink";
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-flex items-center gap-1.5 ${color}`}>
        <Icon
          aria-hidden="true"
          className={`size-4 shrink-0 ${p.spin ? "animate-spin motion-reduce:animate-none" : ""}`}
          strokeWidth={1.5}
        />
        <span role="status" aria-live="polite" data-testid="save-status">
          {p.label}
        </span>
        {seconds !== null ? <span aria-hidden="true"> in {seconds}s</span> : null}
      </span>
      {st.kind === "retrying" || (st.kind === "failed" && st.code !== "too-large") ? (
        <button type="button" onClick={onRetry} className="rounded-ui text-sm font-medium text-ink underline">
          Retry now
        </button>
      ) : null}
    </div>
  );
}

/** Plain explanation of a failed save (never review text, NFR-13). */
export function failureText(code: string): string {
  switch (code) {
    case "too-large":
      return "This review is too long to save. Shorten the text that the message below the form names.";
    case "unauthenticated":
      return "Your session ended. Sign in again in a new tab, then choose Retry now. Your text stays on this page.";
    case "permission-denied":
      return "The save was refused. The review may have changed elsewhere, or your access may have changed.";
    case "resource-exhausted":
      return "The review service has reached its daily limit. Your unsaved text is kept on this page; copy it before closing.";
    default:
      return "The save did not reach the server. It will be retried.";
  }
}
