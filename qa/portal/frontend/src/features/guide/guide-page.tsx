// P10 Annotation guidelines `/guide` (FR-014): guideline version 1, word for word, printable.
import { Printer } from "lucide-react";
import { GuideContent, guideFor } from "@/components/guide/guide-content";
import { Button } from "@/components/ui/button";

export function GuidePage() {
  const guide = guideFor("1");
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">{guide?.title ?? "How to review"}</h1>
          <p className="mt-1 text-sm text-muted-ink">Guideline version {guide?.version ?? "1"}</p>
        </div>
        <Button onClick={() => window.print()} data-no-print>
          <Printer aria-hidden="true" className="size-4" strokeWidth={1.5} />
          Print guide
        </Button>
      </div>
      <div className="mt-6">{guide ? <GuideContent guide={guide} headingLevel={2} /> : null}</div>
    </div>
  );
}
