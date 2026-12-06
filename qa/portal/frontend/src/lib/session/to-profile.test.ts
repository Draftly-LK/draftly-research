// F-U4: users document mapping through the contract schema (ST-D6).
import { describe, expect, it } from "vitest";
import { toProfile } from "./firebase-backend";

const base = { email: "a@example.test", statusRevision: 1, createdAt: {} };

describe("[F-U4][ST-D6] users document mapping", () => {
  it("maps missing, valid and malformed documents", () => {
    expect(toProfile(undefined)).toEqual({ state: "missing" });
    expect(toProfile({ ...base, status: "active", reviewerId: "R07" })).toEqual({
      state: "ready",
      status: "active",
      reviewerId: "R07",
      email: "a@example.test",
      lastQuestion: null,
      adminRole: false,
    });
    expect(toProfile({ ...base, status: "active", adminRole: true })).toMatchObject({ adminRole: true });
    expect(
      toProfile({ ...base, status: "active", lastQuestion: { datasetVersion: "sqa1-x", questionId: "M001-Q01" } }),
    ).toMatchObject({ lastQuestion: { datasetVersion: "sqa1-x", questionId: "M001-Q01" } });
    expect(toProfile({ ...base, status: "pending" })).toMatchObject({
      state: "ready",
      status: "pending",
      reviewerId: null,
    });
    for (const bad of [
      { ...base, status: "admin" },
      { ...base, status: 1 },
      { status: "active" },
      { ...base, status: "active", reviewerId: "r7" },
      { ...base, status: "active", adminRole: "yes" },
    ]) {
      expect(toProfile(bad)).toEqual({ state: "error", code: "malformed-profile" });
    }
  });
});
