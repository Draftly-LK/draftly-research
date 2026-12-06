// F-U10: a reviewer's own export (P09-3) uses the operator export's contract functions and gives
// the same v1 bytes for the same reviews. Pure.
import { blankFields, exportV1, toCsv, toJson, toStored, type ExportSource } from "@draftly-portal/contract";
import { describe, expect, it } from "vitest";
import { assignment, review, V } from "@/test/fake-reviewer-data";
import { buildOwnExport, timestampOf } from "./own-export";

const DATASET = {
  datasetVersion: V,
  corpusFingerprint: "f".repeat(64),
  draftVersion: "d".repeat(64),
  guidelineVersion: "1",
};

function approved(ids: string[]) {
  const f = blankFields();
  f.verdict = "Approve";
  f.statutesOnly = "Yes";
  for (const id of ids) f.labels[id] = "Essential";
  return toStored(f);
}

describe("[F-U10][P09-3][FR-042] own export", () => {
  const assignments = [
    assignment("M002-Q01", { citationIds: ["P2"] }),
    assignment("M001-Q01", { citationIds: ["P1"] }),
    assignment("M003-Q01", { citationIds: ["P3"], active: false }),
    assignment("M004-Q01", { citationIds: ["P4"] }),
  ];
  const reviews = [
    review("M002-Q01", "submitted", 1_765_000_000_123, { body: approved(["P2"]), revision: 3 }),
    review("M001-Q01", "submitted", 1_765_000_000_456, { body: approved(["P1"]), revision: 2 }),
    review("M003-Q01", "submitted", 1_765_000_000_789, { body: approved(["P3"]) }),
    review("M004-Q01", "draft"),
  ];
  const questions = new Map([
    ["M001-Q01", { matter: "M001", order: 0 }],
    ["M002-Q01", { matter: "M002", order: 1 }],
    ["M004-Q01", { matter: "M004", order: 3 }],
  ]);

  it("contains only submitted reviews of questions still assigned, in dataset order, with legacy file names", () => {
    const out = buildOwnExport({ reviewerId: "R01", dataset: DATASET, reviews, assignments, questions });
    expect(out.included).toBe(2);
    expect(out.leftOut).toBe(1);
    expect(out.json.name).toBe("draftly-review-R01.json");
    expect(out.csv.name).toBe("draftly-review-R01.csv");
    const parsed = JSON.parse(out.json.text) as { reviews: Array<{ questionId: string; submittedAt: string }> };
    expect(parsed.reviews.map((r) => r.questionId)).toEqual(["M001-Q01", "M002-Q01"]);
    expect(parsed.reviews[0]?.submittedAt).toBe("2025-12-06T05:46:40.456Z");
    expect(out.json.text).not.toContain("M004-Q01");
    expect(out.csv.text).not.toContain("user-a");
  });

  it("[Phase 09] includes a revoked assignment's submitted review when the assignment carries its placement", () => {
    const placed = assignments.map((a) => (a.questionId === "M003-Q01" ? { ...a, matter: "M003", order: 2 } : a));
    // No question document for M003 is supplied: the rules deny it after revocation.
    const out = buildOwnExport({ reviewerId: "R01", dataset: DATASET, reviews, assignments: placed, questions });
    expect(out).toMatchObject({ included: 3, leftOut: 0 });
    const parsed = JSON.parse(out.json.text) as { reviews: Array<{ questionId: string; matterId: string }> };
    expect(parsed.reviews.map((r) => [r.questionId, r.matterId])).toEqual([
      ["M001-Q01", "M001"],
      ["M002-Q01", "M002"],
      ["M003-Q01", "M003"],
    ]);
    // The placement on an assignment wins; no question read is needed for it.
    const onlyPlaced = buildOwnExport({
      reviewerId: "R01",
      dataset: DATASET,
      reviews,
      assignments: assignments.map((a) => ({
        ...a,
        matter: a.questionId.slice(0, 4),
        order: Number(a.questionId[3]) - 1,
      })),
      questions: new Map(),
    });
    expect(onlyPlaced).toMatchObject({ included: 3, leftOut: 0 });
  });

  it("equals the operator export's v1 output for the same reviews (millisecond timestamps)", () => {
    const out = buildOwnExport({ reviewerId: "R01", dataset: DATASET, reviews, assignments, questions });
    // The operator script reads nanosecond timestamps; v1 keeps milliseconds, so the bytes agree.
    const sources: ExportSource[] = [
      {
        questionId: "M001-Q01",
        matterId: "M001",
        order: 0,
        citationIds: ["P1"],
        state: "submitted",
        revision: 2,
        stored: approved(["P1"]),
        updatedAt: { seconds: 1_765_000_000, nanoseconds: 456_789_123 },
        submittedAt: { seconds: 1_765_000_000, nanoseconds: 456_789_123 },
      },
      {
        questionId: "M002-Q01",
        matterId: "M002",
        order: 1,
        citationIds: ["P2"],
        state: "submitted",
        revision: 3,
        stored: approved(["P2"]),
        updatedAt: { seconds: 1_765_000_000, nanoseconds: 123_000_001 },
        submittedAt: { seconds: 1_765_000_000, nanoseconds: 123_000_001 },
      },
    ];
    const cli = exportV1("R01", DATASET, sources);
    expect(out.json.text).toBe(toJson(cli));
    expect(out.csv.text).toBe(toCsv(cli));
  });

  it("converts server milliseconds without losing precision", () => {
    expect(timestampOf(1_765_000_000_007)).toEqual({ seconds: 1_765_000_000, nanoseconds: 7_000_000 });
    expect(timestampOf(null)).toBeNull();
  });
});
