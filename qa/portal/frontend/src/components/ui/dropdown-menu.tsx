// shadcn/ui DropdownMenu (new-york), converted to Draftly classes per DESIGN_SYSTEM.md section 6.2.
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Non-modal by default (Phase 09): a modal Radix menu locks page scrolling by injecting a <style>
 * element, which the production Content Security Policy (style-src 'self') blocks. Keyboard focus,
 * Escape and outside-click closing are unchanged.
 */
export function DropdownMenu({ modal = false, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root modal={modal} {...props} />;
}
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  container,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content> & {
  /** Where to render the menu. Inside a modal <dialog>, pass an element in the dialog: the dialog
   * makes the rest of the page inert, so a menu rendered into <body> cannot be used. */
  container?: HTMLElement | null;
}) {
  return (
    <DropdownMenuPrimitive.Portal container={container ?? undefined}>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-56 rounded-ui border border-border bg-surface p-1 text-sm text-ink shadow-popover",
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        "flex min-h-9 cursor-pointer items-center gap-2 rounded-ui px-3 py-2 outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:text-disabled-fg data-[highlighted]:bg-hover-bg [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-ink",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn("px-3 py-2 text-compact text-muted-ink", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}
