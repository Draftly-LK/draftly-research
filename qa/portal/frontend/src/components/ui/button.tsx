// Button: visual rules from draftly-platform components/ui/button.tsx (DESIGN_SYSTEM.md section 6.1).
import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "md" | "sm";

const variantClasses: Record<ButtonVariant, string> = {
  primary: [
    "primary-action border-primary-border bg-primary-bg font-semibold text-primary-ink hover:bg-primary-hover active:bg-primary-pressed",
    "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-primary-icon disabled:[&_svg]:text-disabled-fg",
  ].join(" "),
  secondary:
    "border-border-control bg-surface text-ink hover:bg-hover-bg active:bg-active-bg aria-pressed:bg-selected-bg",
  ghost: "border-transparent bg-transparent text-ink hover:bg-hover-bg active:bg-active-bg aria-pressed:bg-selected-bg",
  destructive: "border-red bg-red text-white hover:border-red-hover hover:bg-red-hover",
};

const baseClasses =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border text-sm font-medium select-none disabled:cursor-not-allowed disabled:border-border disabled:bg-disabled-bg disabled:text-disabled-fg aria-busy:cursor-progress motion-reduce:transition-none";

const sizeClasses: Record<ButtonSize, string> = {
  md: "min-h-10 px-4 py-2 pointer-coarse:min-h-11",
  sm: "min-h-8 px-3 py-1 pointer-coarse:min-h-11",
};

/** Button look for links: every primary has the same height, padding and icon size. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  return cn(baseClasses, sizeClasses[variant === "primary" ? "md" : size], variantClasses[variant]);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Keeps the button focusable, ignores clicks and announces itself as busy. */
  loading?: boolean;
}

export function Button({
  className,
  variant = "secondary",
  size = "md",
  loading = false,
  onClick,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      className={cn(buttonClass(variant, size), className)}
      {...props}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" strokeWidth={1.5} /> : null}
      {children}
    </button>
  );
}
