// F-U7: document converters (ADR-011 section 13.4; ST-D6).
import { describe, expect, it } from "vitest";
import { problemOf } from "@/lib/errors";
import { blankFields, toStored } from "@draftly-portal/contract";
import { convertAll, millisOf, toAssignment, toReviewStatus } from "./model";

const ts = (ms: number) => ({ toMillis: () => ms });
const assignmentDoc = {
  uid: "u1",
  datasetVersion: "sqa1-x",
  questionId: "M001-Q01",
  guidelineVersion: "1",
  citationIds: ["PROV-M001-001"],
  active: true,
  assignedBy: "admin",
  assignedAt: ts(5),
};

describe("[F-U7][ST-D6] converters", () => {
  it("converts valid documents and turns timestamps into milliseconds", () => {
    expect(toAssignment("a1", assignmentDoc)).toEqual({
      id: "a1",
      datasetVersion: "sqa1-x",
      questionId: "M001-Q01",
      guidelineVersion: "1",
      active: true,
      assignedAtMs: 5,
      citationIds: ["PROV-M001-001"],
    });
    expect(
      toReviewStatus("a1", {
        uid: "u1",
        datasetVersion: "sqa1-x",
        questionId: "M001-Q01",
        guidelineVersion: "1",
        state: "submitted",
        revision: 3,
        ...toStored({ ...blankFields(), verdict: "Approve", statutesOnly: "Yes" }),
        createdAt: ts(6),
        updatedAt: ts(7),
        submittedAt: ts(8),
      }),
    ).toMatchObject({
      state: "submitted",
      updatedAtMs: 7,
      submittedAtMs: 8,
      pending: false,
      body: { verdict: "Approve" },
    });
    expect(millisOf(null)).toBeNull();
    expect(millisOf({ toMillis: () => Number.NaN })).toBeNull();
  });

  it("counts malformed documents instead of throwing", () => {
    const r = convertAll(
      [
        { id: "ok", data: assignmentDoc },
        { id: "bad-state", data: { ...assignmentDoc, active: "yes" } },
        { id: "bad-id", data: { ...assignmentDoc, questionId: "../x" } },
        { id: "empty", data: undefined },
      ],
      toAssignment,
    );
    expect(r.items.map((a) => a.id)).toEqual(["ok"]);
    expect(r.malformed).toBe(3);
  });

  it("maps Firebase error codes to UI data states", () => {
    expect(problemOf("permission-denied")).toBe("permission");
    expect(problemOf("unavailable")).toBe("offline");
    expect(problemOf("deadline-exceeded")).toBe("offline");
    expect(problemOf("resource-exhausted")).toBe("quota");
    expect(problemOf("malformed-data")).toBe("malformed");
    expect(problemOf("unauthenticated")).toBe("unauthenticated");
    expect(problemOf("internal")).toBe("unknown");
  });
});
