// Progress (DESIGN_SYSTEM.md 6.1): native <progress> with a visible text label.
import { useId } from "react";

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <p id={id} className="text-2xl font-semibold text-ink tabular-nums">
        {label}
      </p>
      <progress
        aria-labelledby={id}
        value={value}
        max={Math.max(max, 1)}
        className="h-2 w-full overflow-hidden rounded-control [&::-moz-progress-bar]:bg-forest [&::-webkit-progress-bar]:bg-active-bg [&::-webkit-progress-value]:bg-forest"
      />
    </div>
  );
}
