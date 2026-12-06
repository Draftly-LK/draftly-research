import { describe, expect, it } from "vitest";
import { toProfile } from "./firebase-backend";

describe("[F-U4][ST-D6] users document mapping", () => {
  it("maps missing, valid and malformed documents", () => {
    expect(toProfile(undefined)).toEqual({ state: "missing" });
    expect(toProfile({ status: "active", reviewerId: "R07" })).toEqual({
      state: "ready",
      status: "active",
      reviewerId: "R07",
    });
    expect(toProfile({ status: "pending" })).toEqual({ state: "ready", status: "pending", reviewerId: null });
    expect(toProfile({ status: "admin" })).toEqual({ state: "error", code: "malformed-profile" });
    expect(toProfile({ status: 1 })).toEqual({ state: "error", code: "malformed-profile" });
  });
});
