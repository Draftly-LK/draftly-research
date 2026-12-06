// SearchInput (DESIGN_SYSTEM.md 6.1): native input with a visible label and a 3.61:1 boundary.
import { Search } from "lucide-react";
import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export function SearchInput({
  label,
  className,
  ...props
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id">) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-ink"
          strokeWidth={1.5}
        />
        <input
          id={id}
          type="search"
          autoComplete="off"
          spellCheck={false}
          className="min-h-10 w-full rounded-control border border-border-control bg-surface py-2 pr-4 pl-9 text-sm text-ink placeholder:text-muted-ink pointer-coarse:min-h-11"
          {...props}
        />
      </div>
    </div>
  );
}
