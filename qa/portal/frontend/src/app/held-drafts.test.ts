// F-U12: held drafts survive only for the same account (ST-A5, S29; Phase 09).
import { blankFields } from "@draftly-portal/contract";
import { describe, expect, it } from "vitest";
import { HeldDrafts } from "./held-drafts";

const draft = (note: string) => ({ ...blankFields(), note });

describe("[F-U12][ST-A5][S29] HeldDrafts", () => {
  it("gives a draft back once, to the same account only", () => {
    const h = new HeldDrafts();
    h.hold("a", [{ aid: "x", draft: draft("n"), baseRevision: 2 }]);
    expect(h.take("b", "x")).toBeNull();
    expect(h.take("a", "x")).toMatchObject({ baseRevision: 2, draft: { note: "n" } });
    expect(h.take("a", "x")).toBeNull();
  });

  it("a sign-in by another account or a sign-out clears everything; the same account keeps it", () => {
    const h = new HeldDrafts();
    h.hold("a", [{ aid: "x", draft: draft("n"), baseRevision: 0 }]);
    h.keepOnly("a");
    expect(h.count()).toBe(1);
    h.keepOnly("b");
    expect(h.count()).toBe(0);
    h.hold("a", [{ aid: "x", draft: draft("n"), baseRevision: 0 }]);
    h.keepOnly(null);
    expect(h.take("a", "x")).toBeNull();
  });

  it("holding for another account replaces what was held", () => {
    const h = new HeldDrafts();
    h.hold("a", [{ aid: "x", draft: draft("a"), baseRevision: 0 }]);
    h.hold("b", [{ aid: "y", draft: draft("b"), baseRevision: 0 }]);
    expect(h.take("a", "x")).toBeNull();
    expect(h.take("b", "y")).not.toBeNull();
  });
});
