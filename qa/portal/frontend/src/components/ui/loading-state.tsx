import { LoaderCircle } from "lucide-react";

/** ST-D1 loading state: icon plus text, announced politely. */
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-muted-ink">
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin" strokeWidth={1.5} />
      <span>{label}</span>
    </div>
  );
}
