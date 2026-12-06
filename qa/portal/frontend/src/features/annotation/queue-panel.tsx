// Workspace queue (P06 left pane; FR-010, FR-011): assigned questions of this dataset version,
// with search, a status filter and progress. Same model and data as the dashboard (no new reads).
import { Link } from "react-router";
import { RowStatusBadge } from "@/components/ui/row-status-badge";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/cn";
import {
  filterRows,
  progressOf,
  questionPath,
  STATUS_FILTERS,
  type QueueRow,
  type StatusFilter,
} from "@/lib/reviewer-data/queue";

const FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  "not-started": "Not started",
  draft: "Draft",
  submitted: "Submitted",
};

export function QueuePanel({
  rows,
  currentId,
  search,
  status,
  onSearch,
  onStatus,
  onPick,
}: {
  rows: QueueRow[];
  currentId: string;
  search: string;
  status: StatusFilter;
  onSearch: (value: string) => void;
  onStatus: (value: StatusFilter) => void;
  onPick?: () => void;
}) {
  const progress = progressOf(rows);
  const shown = filterRows(rows, status, search);
  return (
    <div className="flex flex-col gap-4 p-4">
      <h2 className="text-lg font-semibold text-ink">Questions</h2>
      <SearchInput
        label="Find a question"
        placeholder="Search by ID or topic"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="queue-status" className="text-sm font-medium text-ink">
          Show
        </label>
        <select
          id="queue-status"
          className="min-h-10 rounded-control border border-border-control bg-surface px-3 text-sm text-ink"
          value={status}
          onChange={(e) => onStatus(e.target.value as StatusFilter)}
        >
          {STATUS_FILTERS.map((f) => (
            <option key={f} value={f}>
              {FILTER_LABELS[f]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-ink tabular-nums" id="queue-progress">
          {progress.submitted} / {progress.total} submitted
        </p>
        <progress
          aria-labelledby="queue-progress"
          value={progress.submitted}
          max={Math.max(progress.total, 1)}
          className="h-1.5 w-full overflow-hidden rounded-control [&::-moz-progress-bar]:bg-forest [&::-webkit-progress-bar]:bg-active-bg [&::-webkit-progress-value]:bg-forest"
        />
      </div>
      <nav aria-label="Assigned questions">
        {shown.length ? (
          <ul className="flex flex-col gap-1">
            {shown.map((row) => {
              const current = row.questionId === currentId;
              return (
                <li key={row.assignmentId}>
                  <Link
                    to={questionPath(row)}
                    aria-current={current ? "page" : undefined}
                    onClick={onPick}
                    className={cn(
                      "flex flex-col gap-1 rounded-ui px-3 py-2 hover:bg-hover-bg",
                      current && "bg-selected-bg",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{row.questionId}</span>
                      <RowStatusBadge status={row.status} />
                    </span>
                    <span className="line-clamp-2 text-compact text-muted-ink">
                      {row.text.state === "ready"
                        ? row.text.question
                        : row.text.state === "error"
                          ? "Question text unavailable"
                          : "…"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-ink">No matching questions.</p>
        )}
      </nav>
    </div>
  );
}
