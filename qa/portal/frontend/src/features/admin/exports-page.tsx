// P15 Exports `/admin/exports` (FR-042, FR-043; D11 option a, approved for the pilot). Research
// exports are produced by the tested operator command (T12), not in the browser. This page
// explains it, fills in the chosen dataset version and shows how many reviews it would contain.
import { useQuery } from "@tanstack/react-query";
import { FileDown } from "lucide-react";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { DatasetSelect, PageHeader, QueryProblem, TableSkeleton, useChosenDataset, useDatasets } from "./common";

const OUTPUTS: Array<[string, string]> = [
  [
    "draftly-review-<reviewer ID>.json",
    "One file per reviewer in the legacy v1 format, byte-compatible with the old tool",
  ],
  ["draftly-review-<reviewer ID>.csv", "The legacy CSV, with spreadsheet formula protection"],
  [
    "draftly-export-v2-<dataset version>.json",
    "Canonical format: every reviewer's independent reviews with exact timestamps",
  ],
  ["manifest.json", "Dataset provenance, filters, counts and a SHA-256 hash of every file"],
];

export function ExportsPage() {
  const backend = useAdminBackend();
  const datasets = useDatasets();
  const { chosen, choose } = useChosenDataset(datasets.data);
  const v = chosen?.datasetVersion ?? "";
  // Totals only (no per-reviewer figures): five count() reads.
  const counts = useQuery({
    queryKey: ["admin", "export-counts", v],
    queryFn: () => backend.progress(v, []),
    enabled: Boolean(v),
  });

  const header = (
    <PageHeader title="Research exports">
      Exports are made with the operator command, which is the tested export path (decision D11). The browser does not
      download research data in bulk.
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
  if (!chosen) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState icon={FileDown} title="Nothing to export yet">
          Exports become possible once a dataset is imported and reviews are submitted.
        </EmptyState>
      </div>
    );
  }

  const command = `npm run ops -- export --project <project ID> --dataset ${v} --out <empty directory outside any Git repository>`;
  return (
    <div className="flex flex-col gap-8">
      {header}
      <DatasetSelect datasets={datasets.data} value={v} onChange={choose} />

      <section aria-labelledby="contents-title" className="flex flex-col gap-3">
        <h2 id="contents-title" className="text-xl font-semibold text-ink">
          What the export contains
        </h2>
        {counts.isPending ? (
          <TableSkeleton label="Counting reviews…" />
        ) : counts.isError ? (
          <QueryProblem
            title="Review counts could not be loaded"
            error={counts.error}
            onRetry={() => void counts.refetch()}
          />
        ) : (
          <p className="text-sm text-ink">
            By default: <strong className="tabular-nums">{counts.data.totals.submitted}</strong> submitted{" "}
            {counts.data.totals.submitted === 1 ? "review" : "reviews"}. Drafts (
            <span className="tabular-nums">{counts.data.totals.drafts}</span>) are left out unless the operator adds{" "}
            <code>--include-drafts</code>; they are then marked as drafts with no submission time (FR-043).
          </p>
        )}
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-ink">
          <li>Reviewers appear only by pseudonymous reviewer ID; emails and account IDs are never written.</li>
          <li>Agent assessments are not part of any export.</li>
          <li>Reviews from revoked assignments are included: revoking keeps the work (SRS §6).</li>
        </ul>
      </section>

      <section aria-labelledby="command-title" className="flex flex-col gap-3">
        <h2 id="command-title" className="text-xl font-semibold text-ink">
          Operator command
        </h2>
        <p className="text-sm text-muted-ink">
          Run in <code>qa/portal</code> by the named operator. Until the production deployment is approved (Phase 10),
          the command only works against the local emulators (project IDs starting with <code>demo-</code>).
        </p>
        <pre className="rounded-ui border border-border bg-canvas p-4 font-mono text-sm break-all whitespace-pre-wrap text-ink">
          <code>{command}</code>
        </pre>
        <h3 className="text-base font-semibold text-ink">Files written</h3>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
          {OUTPUTS.map(([file, what]) => (
            <div key={file} className="contents">
              <dt className="font-mono text-ink">{file}</dt>
              <dd className="text-muted-ink">{what}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-ink">
          Files are private to the operator (mode 0600). Store them only where the research team&apos;s data rules
          allow; they contain unpublished legal assessments.
        </p>
      </section>

      <section aria-labelledby="own-title" className="flex flex-col gap-2">
        <h2 id="own-title" className="text-xl font-semibold text-ink">
          Reviewers&apos; own copies
        </h2>
        <p className="text-sm text-muted-ink">
          Each reviewer can download their own submitted reviews from their Review history page, in the legacy JSON and
          CSV formats. That download contains only their own work.
        </p>
      </section>
    </div>
  );
}
