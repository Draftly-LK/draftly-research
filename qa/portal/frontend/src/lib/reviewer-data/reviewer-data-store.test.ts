// F-U6: live reviewer data store (ADR-011 section 13.3; FR-005, FR-010).
import { describe, expect, it } from "vitest";
import { ListenerRegistry } from "@/lib/listener-registry";
import { assignment, fakeReviewerBackend, review } from "@/test/fake-reviewer-data";
import { ReviewerDataStore } from "./reviewer-data-store";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("[F-U6] reviewer data store", () => {
  it("[FR-010] subscribes to the caller's assignments and reviews and follows live changes", async () => {
    const f = fakeReviewerBackend({ assignments: [assignment("M001-Q01")], reviews: [] });
    const store = new ReviewerDataStore(f.backend, "user-a", new ListenerRegistry());
    expect(store.getSnapshot().assignments.state).toBe("loading");
    store.start();
    await tick();
    expect(store.getSnapshot().assignments).toMatchObject({ state: "ready", items: [{ questionId: "M001-Q01" }] });
    f.emitReviews([review("M001-Q01", "draft")]);
    expect(store.getSnapshot().reviews).toMatchObject({ state: "ready", items: [{ state: "draft" }] });
    expect(f.log).toEqual(["watch-assignments:user-a", "watch-reviews:user-a"]);
  });

  it("[FR-005] sign-out (registry.disposeAll) closes both listeners", async () => {
    const f = fakeReviewerBackend();
    const registry = new ListenerRegistry();
    const store = new ReviewerDataStore(f.backend, "user-a", registry);
    store.start();
    expect(f.open).toBe(2);
    registry.disposeAll();
    expect(f.open).toBe(0);
    store.stop(); // safe after the registry closed them
    expect(f.log.filter((l) => l.startsWith("close"))).toHaveLength(2);
  });

  it("[ST-D3] an error is reported per collection, and retry subscribes again from loading", async () => {
    const f = fakeReviewerBackend(null);
    const store = new ReviewerDataStore(f.backend, "user-a", new ListenerRegistry());
    store.start();
    f.failAssignments("permission-denied");
    expect(store.getSnapshot().assignments).toEqual({ state: "error", code: "permission-denied" });
    store.retry();
    expect(store.getSnapshot().assignments.state).toBe("loading");
    expect(f.open).toBe(2);
    expect(f.log.filter((l) => l.startsWith("watch"))).toHaveLength(4);
  });

  it("[FR-005] a late snapshot from a closed listener is ignored", async () => {
    let late: ((r: { items: ReturnType<typeof assignment>[]; malformed: number }) => void) | undefined;
    const store = new ReviewerDataStore(
      {
        watchAssignments: (_uid, next) => {
          late = next;
          return () => undefined;
        },
        watchReviews: () => () => undefined,
      },
      "user-a",
      new ListenerRegistry(),
    );
    store.start();
    store.stop();
    late?.({ items: [assignment("M001-Q01")], malformed: 0 });
    expect(store.getSnapshot().assignments.state).toBe("loading");
  });
});
