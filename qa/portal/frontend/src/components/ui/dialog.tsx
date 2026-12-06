// Dialog (DESIGN_SYSTEM.md 6.1; UI_UX_SPECIFICATION.md 6): the native <dialog> element, which
// traps focus, closes on Esc and returns focus to the opener. No extra dependency.
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  side,
  className,
  dismissible = true,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Render as a drawer from the left or right edge (narrow workspace layouts). */
  side?: "left" | "right";
  className?: string;
  /** False for decisions that must be answered (Esc still closes as "Stay"). */
  dismissible?: boolean;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current = document.activeElement;
      if (typeof el.showModal === "function") el.showModal();
      else el.setAttribute("open", "");
      // Focus the safe choice when one is marked (e.g. "Keep editing", P08-1), else the dialog's own order.
      requestAnimationFrame(() => el.querySelector<HTMLElement>("[data-initial-focus]")?.focus());
    } else if (!open && el.open) {
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
      const back = opener.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy ?? titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-auto rounded-dialog border border-border bg-surface p-0 text-ink shadow-dialog backdrop:bg-scrim",
        side === "left" && "my-0 mr-auto ml-0 h-dvh max-h-dvh w-[min(22rem,90vw)] rounded-none",
        side === "right" && "my-0 mr-0 ml-auto h-dvh max-h-dvh w-[min(30rem,92vw)] rounded-none",
        className,
      )}
    >
      {open ? (
        <div className="flex min-h-full flex-col">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-surface px-5 py-3">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {title}
            </h2>
            {dismissible ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex size-9 items-center justify-center rounded-control text-muted-ink hover:bg-hover-bg hover:text-ink pointer-coarse:size-11"
              >
                <X aria-hidden="true" className="size-4" strokeWidth={1.5} />
                <span className="sr-only">Close</span>
              </button>
            ) : null}
          </div>
          <div className="flex-1 px-5 py-4">{children}</div>
          {footer ? (
            <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border bg-surface px-5 py-3">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
