// Plain-text copy of the reviewer's own input (Phase 08 security review, ST-A3 and ST-A6).
// Shown when access is lost while the review has unsaved changes, so the reviewer can copy their
// own words without the portal showing restricted research content: only the reviewer's fields
// and identifiers appear here, never question text, facts, claims or statute text.
import { IRAC_KEYS, type ReviewFields } from "@draftly-portal/contract";

const IRAC_NAMES: Record<string, string> = {
  issue: "Issue",
  rule: "Rule",
  application: "Application",
  conclusion: "Conclusion",
};

export function unsavedReviewText(questionId: string, draft: ReviewFields): string {
  const lines: string[] = [`Review of ${questionId} (not saved)`, ""];
  lines.push(`Verdict: ${draft.verdict || "(none)"}`);
  lines.push(`Statutes only: ${draft.statutesOnly || "(none)"}`);
  if (draft.note.trim()) lines.push("", "Note:", draft.note);

  const labels = Object.entries(draft.labels);
  if (labels.length) {
    lines.push("", "Provision labels:");
    for (const [id, label] of labels) lines.push(`- ${id}: ${label}`);
  }

  const suggestions = Object.entries(draft.suggestions).filter(([, text]) => text.trim());
  if (suggestions.length) {
    lines.push("", "Suggestions:");
    const irac = (IRAC_KEYS as readonly string[]).filter((k) => suggestions.some(([id]) => id === k));
    for (const key of irac) lines.push(`- ${IRAC_NAMES[key] ?? key}: ${draft.suggestions[key] ?? ""}`);
    for (const [id, text] of suggestions) if (!irac.includes(id)) lines.push(`- ${id}: ${text}`);
  }

  if (draft.missing.length) {
    lines.push("", "Missing authorities:");
    draft.missing.forEach((m, i) => {
      lines.push(`${i + 1}. ${m.citation || "(no citation)"}`);
      if (m.reason) lines.push(`   ${m.reason}`);
    });
  }
  return lines.join("\n");
}
