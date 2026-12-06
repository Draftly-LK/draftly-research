// Annotation guideline, version 1 (UI_UX_SPECIFICATION.md P10; FR-014, LQ-01).
// Word for word from the legacy guide dialog (qa/application/index.html, #guide); a test compares
// the two. Any change needs a new guideline version approved by the legal and research lead.

/** A run of text; `strong` marks the legacy <strong> phrases. */
export interface GuideRun {
  text: string;
  strong?: boolean;
}

export type GuideBlock =
  | { kind: 'paragraph'; runs: GuideRun[] }
  | { kind: 'definitions'; items: Array<{ term: string; definition: string }> }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; items: string[] };

export interface Guide {
  version: string;
  title: string;
  blocks: GuideBlock[];
}

export const GUIDE_V1: Guide = {
  version: '1',
  title: 'How to review',
  blocks: [
    {
      kind: 'paragraph',
      runs: [
        {
          text: 'Read the scenario, question, and proposed answer. Check that the cited law supports each required step and applies on the relevant date. Check whether any added fact changes the answer.',
        },
      ],
    },
    {
      kind: 'definitions',
      items: [
        { term: 'Essential', definition: 'Removing the provision leaves a required step unsupported or could change the conclusion.' },
        { term: 'Supporting', definition: 'The provision helps explain the answer. The required steps still hold without it.' },
        { term: 'Not needed', definition: 'The provision supplies context alone or has no bearing on this question.' },
      ],
    },
    {
      kind: 'paragraph',
      runs: [
        { text: 'Use ' },
        { text: 'Suggest a change', strong: true },
        { text: ' for missing reasoning, a wrong citation, or an unsupported assumption. Use ' },
        { text: 'Add missing authority', strong: true },
        { text: ' when the draft leaves out a source. Describe the gap if you cannot identify the exact citation.' },
      ],
    },
    { kind: 'heading', text: 'Practice examples' },
    {
      kind: 'list',
      items: [
        'The conclusion could be right, but the draft never checks an exception. Suggest a change beside that reasoning step.',
        'The draft quotes the right rule under the wrong section number. Suggest a correction beside the citation and include the correct section if you know it.',
        'The draft explains why a charge applies, but a separate instrument sets the rate. Add the missing authority or describe the gap, then say which part of the answer is supported.',
      ],
    },
    {
      kind: 'paragraph',
      runs: [
        { text: 'Choose ' },
        { text: 'Approve', strong: true },
        { text: ' when the answer and essential authorities are sound, ' },
        { text: 'Needs changes', strong: true },
        { text: ' when you can identify a correction, or ' },
        { text: 'Unsure', strong: true },
        { text: ' when a question remains open. If a provision’s role is unclear, leave its label open and add a note beside it.' },
      ],
    },
  ],
};

export const GUIDES: Readonly<Record<string, Guide>> = { '1': GUIDE_V1 };

/** The guide text as plain words in reading order (for the parity test and printing checks). */
export function guidePlainText(guide: Guide): string {
  const parts: string[] = [guide.title];
  for (const b of guide.blocks) {
    if (b.kind === 'paragraph') parts.push(b.runs.map((r) => r.text).join(''));
    else if (b.kind === 'heading') parts.push(b.text);
    else if (b.kind === 'list') parts.push(...b.items);
    else for (const i of b.items) parts.push(i.term, i.definition);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
