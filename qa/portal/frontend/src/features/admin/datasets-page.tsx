// P16 Datasets `/admin/datasets` (FR-044, FR-045; Phase 08). Read-only inspection of imported
// dataset versions: state, provenance hashes and counts, as recorded by the operator import.
// Nothing here can change research data (rules: datasets accept no client writes).
import { Database } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { CircleCheck, Clock, Archive } from "lucide-react";
import type { DatasetSummary } from "@/lib/admin/model";
import { formatServerTime } from "@/lib/format";
import { PageHeader, QueryProblem, RefreshButton, TableSkeleton, useDatasets } from "./common";

const STATE = {
  active: { icon: CircleCheck, tone: "success", label: "Active" },
  staged: { icon: Clock, tone: "warning", label: "Staged (import not finished)" },
  retired: { icon: Archive, tone: "neutral", label: "Retired" },
} as const;

const COUNT_LABELS: Array<[keyof DatasetSummary["counts"], string]> = [
  ["questions", "Questions"],
  ["matters", "Matters"],
  ["citations", "Citations"],
  ["distinctCitationIds", "Distinct citation IDs"],
  ["claims", "Claims"],
  ["facts", "Facts"],
  ["instruments", "Instruments"],
  ["sections", "Statutory sections"],
  ["questionsWithBlocker", "Questions with a blocker"],
];

export function DatasetsPage() {
  const datasets = useDatasets();
  const header = (
    <PageHeader
      title="Datasets"
      actions={
        <RefreshButton
          busy={datasets.isFetching}
          updatedAtMs={datasets.dataUpdatedAt || null}
          onClick={() => void datasets.refetch()}
        />
      }
    >
      Dataset versions imported by the operator. Versions are immutable: a new import creates a new version and never
      changes one in use. Every version is unverified research material until a lawyer signs it off.
    </PageHeader>
  );
  if (datasets.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <TableSkeleton label="Loading dataset versions…" />
      </div>
    );
  }
  if (datasets.isError) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryProblem
          title="Datasets could not be loaded"
          error={datasets.error}
          onRetry={() => void datasets.refetch()}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {header}
      {datasets.data.length === 0 ? (
        <EmptyState icon={Database} title="No dataset has been imported">
          The operator prepares and imports datasets with <code>draftly-portal-ops dataset import</code>.
        </EmptyState>
      ) : (
        datasets.data.map((d) => {
          const st = STATE[d.state];
          return (
            <article
              key={d.datasetVersion}
              aria-labelledby={`ds-${d.datasetVersion}`}
              className="flex flex-col gap-4 rounded-card border border-border bg-surface p-6"
            >
              <div className="flex flex-wrap items-center gap-3">
                <h2 id={`ds-${d.datasetVersion}`} className="font-mono text-lg font-semibold break-all text-ink">
                  {d.datasetVersion}
                </h2>
                <StatusBadge icon={st.icon} tone={st.tone}>
                  {st.label}
                </StatusBadge>
                <StatusBadge icon={Clock} tone="warning">
                  Unverified
                </StatusBadge>
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
                <dt className="text-muted-ink">Guideline version</dt>
                <dd className="text-ink">{d.guidelineVersion}</dd>
                <dt className="text-muted-ink">Imported</dt>
                <dd className="text-ink tabular-nums">{formatServerTime(d.stagedAtMs)}</dd>
                <dt className="text-muted-ink">Activated</dt>
                <dd className="text-ink tabular-nums">{formatServerTime(d.activatedAtMs)}</dd>
                <dt className="text-muted-ink">Statute source</dt>
                <dd className="text-ink">
                  {d.corpusSource === "firestore" ? "Firestore sections (decision D1 open)" : d.corpusSource}
                </dd>
                <dt className="text-muted-ink">Source commit</dt>
                <dd className="font-mono break-all text-ink">{d.sourceCommit ?? "—"}</dd>
                <dt className="text-muted-ink">Content hash</dt>
                <dd className="font-mono break-all text-ink">{d.contentHash}</dd>
                <dt className="text-muted-ink">Corpus fingerprint</dt>
                <dd className="font-mono break-all text-ink">{d.corpusFingerprint}</dd>
                <dt className="text-muted-ink">Draft version</dt>
                <dd className="font-mono break-all text-ink">{d.draftVersion}</dd>
                <dt className="text-muted-ink">Documents</dt>
                <dd className="text-ink tabular-nums">{d.documentCount ?? "—"}</dd>
              </dl>
              <div>
                <h3 className="mb-2 text-base font-semibold text-ink">Contents</h3>
                <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
                  {COUNT_LABELS.map(([key, label]) => (
                    <div key={key} className="rounded-ui border border-border px-3 py-2">
                      <dt className="text-muted-ink">{label}</dt>
                      <dd className="font-semibold text-ink tabular-nums">{d.counts[key]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
