// F-U9: plain-text copy of the reviewer's own unsaved input (Phase 08, S30). Pure.
import { blankFields } from "@draftly-portal/contract";
import { describe, expect, it } from "vitest";
import { unsavedReviewText } from "./unsaved-text";

describe("[F-U9][ST-A3][ST-A6] unsaved review text", () => {
  it("lists verdict, note, labels, IRAC suggestions first, then citation suggestions and missing authorities", () => {
    const f = blankFields();
    f.verdict = "Needs changes";
    f.statutesOnly = "No";
    f.note = "Line one\nLine two";
    f.labels = { "PROV-A": "Essential", "BG-2": "Not needed" };
    f.suggestions = { "PROV-A": "Cite s. 2(1)", rule: "State the two-witness rule", issue: "   " };
    f.missing = [{ id: "m1", citation: "Notaries Ordinance s. 31", reason: "Attestation duty" }];
    expect(unsavedReviewText("M001-Q01", f)).toBe(
      [
        "Review of M001-Q01 (not saved)",
        "",
        "Verdict: Needs changes",
        "Statutes only: No",
        "",
        "Note:",
        "Line one\nLine two",
        "",
        "Provision labels:",
        "- PROV-A: Essential",
        "- BG-2: Not needed",
        "",
        "Suggestions:",
        "- Rule: State the two-witness rule",
        "- PROV-A: Cite s. 2(1)",
        "",
        "Missing authorities:",
        "1. Notaries Ordinance s. 31",
        "   Attestation duty",
      ].join("\n"),
    );
  });

  it("marks empty fields and contains nothing but the reviewer's own input", () => {
    const text = unsavedReviewText("M002-Q01", blankFields());
    expect(text).toBe("Review of M002-Q01 (not saved)\n\nVerdict: (none)\nStatutes only: (none)");
  });
});
