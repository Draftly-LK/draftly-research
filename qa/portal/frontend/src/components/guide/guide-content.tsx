// Annotation guideline text (P10; FR-014). Rendered from the versioned contract data, so the
// workspace dialog and the /guide page cannot drift apart.
import { GUIDES, type Guide } from "@draftly-portal/contract";

export function guideFor(version: string): Guide | null {
  return GUIDES[version] ?? null;
}

export function GuideContent({ guide, headingLevel = 3 }: { guide: Guide; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="flex max-w-[var(--reading-measure)] flex-col gap-4 text-base text-ink">
      {guide.blocks.map((block, i) => {
        if (block.kind === "paragraph")
          return (
            <p key={i}>
              {block.runs.map((run, j) =>
                run.strong ? <strong key={j}>{run.text}</strong> : <span key={j}>{run.text}</span>,
              )}
            </p>
          );
        if (block.kind === "heading")
          return (
            <Heading key={i} className="text-lg font-semibold">
              {block.text}
            </Heading>
          );
        if (block.kind === "list")
          return (
            <ul key={i} className="list-disc space-y-2 pl-6">
              {block.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          );
        return (
          <dl key={i} className="grid gap-x-4 gap-y-2 sm:grid-cols-[9rem_1fr]">
            {block.items.map((item) => (
              <div key={item.term} className="contents">
                <dt className="font-semibold">{item.term}</dt>
                <dd>{item.definition}</dd>
              </div>
            ))}
          </dl>
        );
      })}
    </div>
  );
}
