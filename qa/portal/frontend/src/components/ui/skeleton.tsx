import { cn } from "@/lib/cn";

/** Placeholder shaped like the content while it loads (ST-D1). Respects reduced motion. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-ui bg-active-bg motion-reduce:animate-none", className)}
    />
  );
}
