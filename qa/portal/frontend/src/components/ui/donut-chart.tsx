// Donut chart (DESIGN_SYSTEM.md section 4): one whole split into a few parts, read at a glance.
// The legend names every part with its count and the accessible name gives each part's name,
// amount and share, so nothing depends on colour or hover. Pointing at a segment or legend row
// shows that part's share in the centre. A 2 px gap in the surface colour separates segments.
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  /** Text-colour utility for the segment and its legend swatch, e.g. "text-chart-submitted". */
  colorClass: string;
}

const SIZE = 128;
const THICKNESS = 14;
const GAP = 2;
const RADIUS = (SIZE - THICKNESS) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const MID = SIZE / 2;

/** Dash pattern and offset for each part with a value; a part at zero draws nothing. */
export function donutArcs(segments: readonly DonutSegment[]) {
  const total = segments.reduce((sum, s) => sum + Math.max(s.value, 0), 0);
  const drawn = segments.filter((s) => s.value > 0);
  const gap = drawn.length > 1 ? GAP : 0;
  let start = 0;
  return drawn.map((segment) => {
    const length = (segment.value / total) * CIRCUMFERENCE;
    const visible = Math.max(length - gap, 0.5);
    const arc = { segment, dash: `${visible} ${CIRCUMFERENCE - visible}`, offset: -(start + gap / 2) };
    start += length;
    return arc;
  });
}

export function DonutChart({
  segments,
  label,
  children,
  className,
}: {
  segments: readonly DonutSegment[];
  /** Accessible name: every part's name, amount and share. */
  label: string;
  /** Shown above the legend, e.g. the headline figure. */
  children?: ReactNode;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + Math.max(s.value, 0), 0);
  const shown = segments.find((s) => s.key === active) ?? segments[0];
  const share = (value: number) => (total > 0 ? Math.round((value / total) * 100) : 0);
  const dimmed = (key: string) => active !== null && active !== key;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-8 gap-y-4", className)}>
      <div className="relative size-32 shrink-0">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={label}
          className="size-full"
          onPointerLeave={() => setActive(null)}
        >
          <g transform={`rotate(-90 ${MID} ${MID})`} fill="none">
            {total === 0 ? (
              <circle cx={MID} cy={MID} r={RADIUS} strokeWidth={THICKNESS} className="stroke-border" />
            ) : null}
            {donutArcs(segments).map(({ segment, dash, offset }) => (
              <g
                key={segment.key}
                data-segment={segment.key}
                className={cn(
                  segment.colorClass,
                  "transition-opacity duration-150",
                  dimmed(segment.key) && "opacity-35",
                )}
              >
                <circle
                  cx={MID}
                  cy={MID}
                  r={RADIUS}
                  stroke="currentColor"
                  strokeWidth={THICKNESS}
                  strokeDasharray={dash}
                  strokeDashoffset={offset}
                />
                {/* The hit area is wider than the mark, so the pointer need not land on the ring exactly. */}
                <circle
                  cx={MID}
                  cy={MID}
                  r={RADIUS}
                  stroke="transparent"
                  strokeWidth={THICKNESS + 12}
                  strokeDasharray={dash}
                  strokeDashoffset={offset}
                  pointerEvents="stroke"
                  onPointerEnter={() => setActive(segment.key)}
                />
              </g>
            ))}
          </g>
        </svg>
        {shown ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          >
            <span className="text-2xl leading-tight font-semibold text-ink">{share(shown.value)}%</span>
            <span className="text-xs text-muted-ink">{shown.label}</span>
          </div>
        ) : null}
      </div>
      <div className="flex min-w-44 flex-1 flex-col gap-3">
        {children}
        <ul className="flex flex-col gap-1.5" onPointerLeave={() => setActive(null)}>
          {segments.map((s) => (
            <li
              key={s.key}
              className={cn(
                "flex items-center gap-2 text-sm transition-opacity duration-150",
                dimmed(s.key) && "opacity-50",
              )}
              onPointerEnter={() => setActive(s.key)}
            >
              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-[2px] bg-current", s.colorClass)} />
              <span className="text-ink">{s.label}</span>
              <span className="ml-auto font-medium text-ink tabular-nums">{s.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
