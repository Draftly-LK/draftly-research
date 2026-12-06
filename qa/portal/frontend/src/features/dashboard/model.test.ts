// F-U5: reviewer dashboard model (P05-1 to P05-6; FR-010, FR-011, FR-016).
import { describe, expect, it } from "vitest";
import { assignment, review, V } from "@/test/fake-reviewer-data";
import {
  buildRows,
  continueTarget,
  currentDatasetVersion,
  datasetVersionsOf,
  filterRows,
  matchesSearch,
  parseStatusFilter,
  progressOf,
  questionPath,
  type QuestionText,
} from "./model";

const text = (q: string): QuestionText => ({
  state: "ready",
  question: `Question text for ${q}`,
  matter: q.slice(0, 4),
});
const ids = Array.from({ length: 10 }, (_, i) => `M${String(i + 1).padStart(3, "0")}-Q01`);
const assigned = ids.map((id) => assignment(id));

describe("[F-U5] dashboard model", () => {
  it("[P05-2][FR-011] with 10 assigned, 3 submitted and 2 drafts, progress is 3/10", () => {
    const reviews = [
      review(ids[0]!, "submitted"),
      review(ids[3]!, "submitted"),
      review(ids[7]!, "submitted"),
      review(ids[1]!, "draft"),
      review(ids[2]!, "draft"),
    ];
    const rows = buildRows(assigned, reviews, V, text);
    expect(progressOf(rows)).toEqual({ total: 10, submitted: 3, drafts: 2, notStarted: 5 });
    expect(rows.map((r) => r.status).slice(0, 4)).toEqual(["submitted", "draft", "draft", "submitted"]);
  });

  it("[P05-1][P05-6][FR-010] lists only active assignments of the chosen dataset version, in question ID order", () => {
    const mixed = [
      assignment("M020-Q02"),
      assignment("M001-Q01"),
      assignment("M005-Q01", { active: false }),
      assignment("M003-Q01", { datasetVersion: "sqa1-other", id: "x" }),
    ];
    expect(buildRows(mixed, [], V, text).map((r) => r.questionId)).toEqual(["M001-Q01", "M020-Q02"]);
  });

  it("[P05-3] draft rows show the save time, submitted rows the submission time, others nothing", () => {
    const rows = buildRows(
      assigned.slice(0, 3),
      [review(ids[0]!, "draft", 111), review(ids[1]!, "submitted", 222)],
      V,
      text,
    );
    expect(rows.map((r) => r.updatedAtMs)).toEqual([111, 222, null]);
  });

  it("[P05-1] search behaves exactly like the legacy queue: ID plus question text, case-insensitive, trimmed", () => {
    const [row] = buildRows([assignment("M012-Q03")], [], V, () => ({
      state: "ready",
      question: "Can the LESSEE renew?",
      matter: "M012",
    }));
    for (const hit of ["", "  ", "m012", "M012-Q03 can", "lessee", "  renew?  "])
      expect(matchesSearch(row!, hit), hit).toBe(true);
    for (const miss of ["M013", "lessor", "Q03  can"]) expect(matchesSearch(row!, miss), miss).toBe(false);
    const [loading] = buildRows([assignment("M012-Q03")], [], V, () => ({ state: "loading" }));
    expect(matchesSearch(loading!, "m012")).toBe(true);
    expect(matchesSearch(loading!, "lessee")).toBe(false);
  });

  it("[P05-5] status filter values are validated; unknown values fall back to all", () => {
    const rows = buildRows(assigned, [review(ids[0]!, "submitted"), review(ids[1]!, "draft")], V, text);
    expect(filterRows(rows, "submitted", "").map((r) => r.questionId)).toEqual([ids[0]]);
    expect(filterRows(rows, "draft", "").map((r) => r.questionId)).toEqual([ids[1]]);
    expect(filterRows(rows, "not-started", "M01")).toHaveLength(1);
    expect(parseStatusFilter("draft")).toBe("draft");
    expect(parseStatusFilter("<script>")).toBe("all");
    expect(parseStatusFilter(null)).toBe("all");
  });

  it("[P05-4][FR-016] continue resumes the last question if still open, else the first unsubmitted one", () => {
    const rows = buildRows(assigned.slice(0, 4), [review(ids[0]!, "submitted"), review(ids[2]!, "draft")], V, text);
    expect(continueTarget(rows, { datasetVersion: V, questionId: ids[2]! })?.questionId).toBe(ids[2]);
    expect(continueTarget(rows, { datasetVersion: V, questionId: ids[0]! })?.questionId).toBe(ids[1]);
    expect(continueTarget(rows, { datasetVersion: V, questionId: "M999-Q01" })?.questionId).toBe(ids[1]);
    expect(continueTarget(rows, null)?.questionId).toBe(ids[1]);
    const done = buildRows(assigned.slice(0, 1), [review(ids[0]!, "submitted")], V, text);
    expect(continueTarget(done, null)).toBeNull();
  });

  it("[FR-045] several dataset versions: the requested one if assigned, else the most recently assigned", () => {
    const two = [
      assignment("M001-Q01", { assignedAtMs: 1 }),
      assignment("M001-Q01", { id: "b", datasetVersion: "sqa1-new", assignedAtMs: 2 }),
    ];
    expect(datasetVersionsOf(two)).toEqual(["sqa1-new", V]);
    expect(currentDatasetVersion(two, null)).toBe("sqa1-new");
    expect(currentDatasetVersion(two, V)).toBe(V);
    expect(currentDatasetVersion(two, "sqa1-unassigned")).toBe("sqa1-new");
    expect(currentDatasetVersion([], null)).toBeNull();
  });

  it("builds encoded question paths", () => {
    expect(questionPath({ datasetVersion: V, questionId: "M001-Q01" })).toBe(`/review/${V}/M001-Q01`);
  });
});
