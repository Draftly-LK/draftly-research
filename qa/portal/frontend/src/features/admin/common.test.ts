// F-U14 (Phase 09): admin failure messages say what happened in plain words, by error code.
import { describe, expect, it } from "vitest";
import { failureHint } from "./common";

describe("[F-U14][NFR-08] failureHint", () => {
  it("names the daily limit for quota errors instead of blaming the connection", () => {
    expect(failureHint("resource-exhausted")).toMatch(/daily usage limit/);
    expect(failureHint("resource-exhausted")).not.toMatch(/connection/);
  });

  it("explains refused access and lost connections", () => {
    expect(failureHint("permission-denied")).toMatch(/administrator access was refused/);
    expect(failureHint("unavailable")).toMatch(/connection to the server was lost/);
    expect(failureHint("deadline-exceeded")).toMatch(/connection to the server was lost/);
  });

  it("falls back to a general instruction for anything else", () => {
    expect(failureHint("internal")).toBe("Check your connection, then try again.");
  });
});
