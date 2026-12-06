// C-S1: users document schema (DATABASE_DESIGN.md 3.1; FR-003; ST-D6).
import { describe, expect, it } from "vitest";
import { newPendingProfile, userProfileSchema } from "../src/index.ts";

describe("[C-S1][FR-003][ST-D6] users document schema", () => {
  it("accepts the documents the rules allow", () => {
    expect(userProfileSchema.safeParse({ email: "a@example.test", status: "pending", statusRevision: 0, createdAt: {} }).success).toBe(true);
    expect(userProfileSchema.safeParse({ email: "a@example.test", status: "active", statusRevision: 2, reviewerId: "R07", createdAt: {} }).success).toBe(true);
  });

  it("rejects unknown statuses, bad reviewer IDs and wrong types", () => {
    for (const bad of [
      { email: "a@example.test", status: "admin", statusRevision: 0 },
      { email: "a@example.test", status: "active", statusRevision: 1, reviewerId: "r07" },
      { email: "a@example.test", status: "active", statusRevision: "1" },
      { email: 5, status: "active", statusRevision: 1 },
      { status: "active", statusRevision: 1 },
    ]) {
      expect(userProfileSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("builds a pending profile that matches the create rule", () => {
    expect(newPendingProfile("a@example.test", "  Ada  ")).toEqual({ email: "a@example.test", status: "pending", statusRevision: 0, displayName: "Ada" });
    expect(newPendingProfile("a@example.test", null)).toEqual({ email: "a@example.test", status: "pending", statusRevision: 0 });
    expect(newPendingProfile("a@example.test", "x".repeat(300)).displayName).toHaveLength(200);
  });
});
