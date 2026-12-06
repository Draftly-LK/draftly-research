// F-U6: review editor (D3 autosave, SV-0 to SV-6, F3 submit, F4 conflicts, ST-A3/ST-A6 locks).
// Pure: fake clock and fake writer; no React, no Firebase.
import { blankFields, toStored, type ReviewFields, type StoredReviewBody } from "@draftly-portal/contract";
import { describe, expect, it } from "vitest";
import {
  hasUnsavedWork,
  ReviewEditor,
  type Clock,
  type EditorMeta,
  type ReviewWriter,
  type ServerReview,
} from "./review-editor";

const meta: EditorMeta = {
  aid: "v1__M001-Q01__u1",
  uid: "u1",
  datasetVersion: "v1",
  questionId: "M001-Q01",
  guidelineVersion: "1",
  citationIds: ["PROV-A", "PROV-B"],
};

function fakeClock() {
  let now = 1_000_000;
  let seq = 0;
  const timers = new Map<number, { at: number; cb: () => void }>();
  const clock: Clock = {
    now: () => now,
    setTimeout: (cb, ms) => {
      const id = ++seq;
      timers.set(id, { at: now + ms, cb });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
  };
  return {
    clock,
    /** Advance time, firing due timers in order. */
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].cb();
        await flushPromises();
      }
      now = end;
      await flushPromises();
    },
    pending: () => [...timers.values()].map((t) => t.at - now),
  };
}

const flushPromises = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

interface Call {
  kind: "save" | "submit";
  body: StoredReviewBody;
  revision: number;
  create: boolean;
  resolve: () => void;
  reject: (code: string) => void;
}

function fakeWriter() {
  const calls: Call[] = [];
  let server: ServerReview | null = null;
  const writer: ReviewWriter = {
    save: (_m, body, revision, create) =>
      new Promise<void>((resolve, reject) =>
        calls.push({
          kind: "save",
          body,
          revision,
          create,
          resolve,
          reject: (code) => reject(Object.assign(new Error(code), { code })),
        }),
      ),
    submit: (_m, body, revision, create) =>
      new Promise<void>((resolve, reject) =>
        calls.push({
          kind: "submit",
          body,
          revision,
          create,
          resolve,
          reject: (code) => reject(Object.assign(new Error(code), { code })),
        }),
      ),
    readServer: async () => server,
  };
  return {
    writer,
    calls,
    last: () => calls.at(-1)!,
    setServer: (s: ServerReview | null) => {
      server = s;
    },
  };
}

const serverReview = (
  revision: number,
  fields: Partial<ReviewFields> = {},
  state: "draft" | "submitted" = "draft",
): ServerReview => ({
  revision,
  state,
  body: toStored({ ...blankFields(), ...fields }),
  updatedAtMs: 5_000 + revision,
  submittedAtMs: state === "submitted" ? 9_000 : null,
});

function setup(initial: ServerReview | null = null) {
  const t = fakeClock();
  const w = fakeWriter();
  const editor = new ReviewEditor(meta, w.writer, t.clock, initial);
  return { t, w, editor };
}

const note = (text: string) => (f: ReviewFields) => ({ ...f, note: text });

describe("[F-U6][D3][P06-5] autosave timing", () => {
  it("waits 2 s after the last edit, then saves once; Saved only after acknowledgement", async () => {
    const { t, w, editor } = setup();
    editor.edit(note("a"));
    expect(editor.getSnapshot().status.kind).toBe("unsaved");
    await t.advance(1_500);
    editor.edit(note("ab")); // debounce restarts
    await t.advance(1_999);
    expect(w.calls).toHaveLength(0);
    await t.advance(1);
    expect(w.calls).toHaveLength(1);
    expect(w.last()).toMatchObject({ kind: "save", revision: 1, create: true });
    expect(editor.getSnapshot().status.kind).toBe("saving");
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot()).toMatchObject({ status: { kind: "clean" }, dirty: false, base: { revision: 1 } });
  });

  it("starts at most one automatic save per 15 s", async () => {
    const { t, w, editor } = setup();
    editor.edit(note("a"));
    await t.advance(2_000);
    w.last().resolve();
    await flushPromises();
    editor.edit(note("b"));
    await t.advance(2_000); // debounced, but only 2 s since the last automatic save started
    expect(w.calls).toHaveLength(1);
    await t.advance(12_999); // the first automatic save started 15 s before this point + 1 ms
    expect(w.calls).toHaveLength(1);
    await t.advance(1);
    expect(w.calls).toHaveLength(2);
    expect(w.last()).toMatchObject({ revision: 2, create: false });
  });

  it("flush saves at once, ignoring both intervals, and resolves after acknowledgement", async () => {
    const { w, editor } = setup();
    editor.edit(note("a"));
    const done = editor.flush();
    expect(w.calls).toHaveLength(1);
    let settled: boolean | undefined;
    void done.then((ok) => (settled = ok));
    await flushPromises();
    expect(settled).toBeUndefined();
    w.last().resolve();
    expect(await done).toBe(true);
    expect(await editor.flush()).toBe(true); // nothing left: no write
    expect(w.calls).toHaveLength(1);
  });

  it("one write in flight at a time; edits made meanwhile are saved next with the following revision", async () => {
    const { t, w, editor } = setup();
    editor.edit(note("a"));
    void editor.flush();
    editor.edit(note("ab"));
    const second = editor.flush();
    expect(w.calls).toHaveLength(1);
    w.calls[0]!.resolve();
    await flushPromises();
    expect(w.calls).toHaveLength(2);
    expect(w.calls[1]).toMatchObject({ revision: 2, body: { note: "ab" } });
    w.calls[1]!.resolve();
    expect(await second).toBe(true);
    await t.advance(60_000);
    expect(w.calls).toHaveLength(2);
  });

  it("an edit back to the saved text needs no write", async () => {
    const { t, w, editor } = setup(serverReview(3, { note: "same" }));
    editor.edit(note("different"));
    editor.edit(note("same"));
    expect(editor.getSnapshot().dirty).toBe(false);
    await t.advance(30_000);
    expect(w.calls).toHaveLength(0);
  });
});

describe("[F-U6][P06-6][SV-3][SV-4] failures, retries and offline", () => {
  it("a failed save is never reported as saved, and retries with 2, 4, 8, 16, 30, 30 s backoff", async () => {
    const { t, w, editor } = setup();
    editor.edit(note("a"));
    await t.advance(2_000);
    const delays = [2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
    for (const [i, delay] of delays.entries()) {
      w.last().reject("unavailable");
      await flushPromises();
      const s = editor.getSnapshot();
      expect(s.status).toMatchObject({ kind: "retrying", code: "unavailable", attempt: i + 1 });
      expect(s.dirty).toBe(true);
      await t.advance(delay - 1);
      expect(w.calls).toHaveLength(i + 1);
      await t.advance(1);
      expect(w.calls).toHaveLength(i + 2);
    }
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot().status.kind).toBe("clean");
  });

  it("Retry now skips the wait; a flush during failure reports false", async () => {
    const { w, editor } = setup();
    editor.edit(note("a"));
    const first = editor.flush();
    w.last().reject("deadline-exceeded");
    expect(await first).toBe(false);
    editor.retryNow();
    expect(w.calls).toHaveLength(2);
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot().status.kind).toBe("clean");
  });

  it("a refusal (not transient) waits for the reviewer instead of retrying", async () => {
    const { t, w, editor } = setup();
    editor.edit(note("a"));
    void editor.flush();
    w.last().reject("unauthenticated");
    await flushPromises();
    expect(editor.getSnapshot().status).toEqual({ kind: "failed", code: "unauthenticated" });
    await t.advance(120_000);
    expect(w.calls).toHaveLength(1);
    editor.retryNow();
    expect(w.calls).toHaveLength(2);
  });

  it("offline: the queued write shows Offline: not saved, then Saving when back online, then Saved", async () => {
    const { w, editor } = setup();
    editor.setOnline(false);
    editor.edit(note("a"));
    expect(editor.getSnapshot().status.kind).toBe("offline");
    void editor.flush();
    expect(editor.getSnapshot().status.kind).toBe("offline");
    editor.setOnline(true);
    expect(editor.getSnapshot().status.kind).toBe("saving");
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot().status.kind).toBe("clean");
  });

  it("offline: flush answers false at once (sign-out and navigation never wait) but still queues the save", async () => {
    const { w, editor } = setup();
    editor.setOnline(false);
    editor.edit(note("a"));
    expect(await editor.flush()).toBe(false);
    expect(w.calls).toHaveLength(1);
    expect(editor.getSnapshot().status.kind).toBe("offline");
    expect(hasUnsavedWork(editor.getSnapshot())).toBe(true);
  });

  it("refuses to send a review above the D2 limits and explains why", async () => {
    const { w, editor } = setup();
    editor.edit(note("n".repeat(10_001)));
    expect(await editor.flush()).toBe(false);
    expect(w.calls).toHaveLength(0);
    expect(editor.getSnapshot().status).toEqual({ kind: "failed", code: "too-large" });
    editor.edit(note("short"));
    expect(editor.getSnapshot().status.kind).toBe("unsaved");
  });

  it("hasUnsavedWork covers SV-1 to SV-5 but not Saved or Submitted", async () => {
    const { w, editor } = setup();
    expect(hasUnsavedWork(editor.getSnapshot())).toBe(false);
    editor.edit(note("a"));
    expect(hasUnsavedWork(editor.getSnapshot())).toBe(true);
    void editor.flush();
    w.last().resolve();
    await flushPromises();
    expect(hasUnsavedWork(editor.getSnapshot())).toBe(false);
  });
});

describe("[F-U6][FR-036][F4] concurrent changes", () => {
  it("a newer revision without local edits is adopted silently", () => {
    const { editor } = setup(serverReview(2, { note: "old" }));
    editor.remote(serverReview(3, { note: "from the other tab" }));
    expect(editor.getSnapshot()).toMatchObject({
      status: { kind: "clean" },
      draft: { note: "from the other tab" },
      conflict: null,
    });
  });

  it("own pending snapshots and own confirmed revisions are not conflicts", async () => {
    const { w, editor } = setup(serverReview(2));
    editor.edit(note("mine"));
    void editor.flush();
    editor.remote({ ...serverReview(3, { note: "mine" }), updatedAtMs: null }, true);
    editor.remote(serverReview(3, { note: "mine" }));
    expect(editor.getSnapshot().conflict).toBeNull();
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot()).toMatchObject({ status: { kind: "clean" }, savedAtMs: 5_003 });
  });

  it("a newer revision while local edits exist is a conflict: no write, nothing overwritten", async () => {
    const { t, w, editor } = setup(serverReview(2, { note: "base" }));
    editor.edit(note("mine"));
    editor.remote(serverReview(3, { note: "theirs" }));
    const s = editor.getSnapshot();
    expect(s.status.kind).toBe("conflict");
    expect(s.conflict?.body.note).toBe("theirs");
    expect(s.draft.note).toBe("mine");
    await t.advance(60_000);
    expect(w.calls).toHaveLength(0);
    expect(await editor.flush()).toBe(false);
  });

  it("Use latest discards local edits; Keep mine writes latest + 1 and records the override", async () => {
    const a = setup(serverReview(2));
    a.editor.edit(note("mine"));
    a.editor.remote(serverReview(3, { note: "theirs" }));
    a.editor.useLatest();
    expect(a.editor.getSnapshot()).toMatchObject({
      status: { kind: "clean" },
      draft: { note: "theirs" },
      base: { revision: 3 },
    });

    const b = setup(serverReview(2));
    b.editor.edit(note("mine"));
    b.editor.remote(serverReview(3, { note: "theirs" }));
    b.editor.keepMine();
    expect(b.w.last()).toMatchObject({ revision: 4, body: { note: "mine" } });
    expect(b.editor.getSnapshot().overrode).toBe(true);
  });

  it("a write refused for a stale revision becomes a conflict once the newer revision is known", async () => {
    const { w, editor } = setup(serverReview(2));
    editor.edit(note("mine"));
    void editor.flush();
    editor.remote(serverReview(3, { note: "theirs" })); // arrives while ours is in flight
    w.last().reject("permission-denied");
    await flushPromises();
    expect(editor.getSnapshot().status.kind).toBe("conflict");
    // and the other way round: refusal first, newer revision afterwards
    const b = setup(serverReview(2));
    b.editor.edit(note("mine"));
    void b.editor.flush();
    b.w.last().reject("permission-denied");
    await flushPromises();
    expect(b.editor.getSnapshot().status.kind).toBe("failed");
    b.editor.remote(serverReview(3, { note: "theirs" }));
    expect(b.editor.getSnapshot().status.kind).toBe("conflict");
  });

  it("a submission elsewhere with local edits: only Use latest is offered", () => {
    const { w, editor } = setup(serverReview(2));
    editor.edit(note("mine"));
    editor.remote(serverReview(3, { verdict: "Unsure", statutesOnly: "No", note: "x" }, "submitted"));
    editor.keepMine();
    expect(w.calls).toHaveLength(0);
    editor.useLatest();
    expect(editor.getSnapshot()).toMatchObject({ lock: "submitted", status: { kind: "submitted" } });
  });
});

describe("[F-U6][ST-A6][ST-A3] revocation and suspension while editing", () => {
  it("revocation makes the review read-only, keeps unsaved text and stops all writes", async () => {
    const { t, w, editor } = setup(serverReview(2));
    editor.edit(note("unsaved text"));
    editor.setAssignmentActive(false);
    const s = editor.getSnapshot();
    expect(s.lock).toBe("revoked");
    expect(s.draft.note).toBe("unsaved text");
    editor.edit(note("more"));
    expect(editor.getSnapshot().draft.note).toBe("unsaved text");
    await t.advance(60_000);
    expect(w.calls).toHaveLength(0);
    expect(await editor.flush()).toBe(false);
  });

  it("suspension locks the same way", () => {
    const { editor } = setup(serverReview(2));
    editor.setSessionActive(false);
    expect(editor.getSnapshot().lock).toBe("suspended");
  });
});

describe("[F-U6][FR-032][FR-034][F3] submission", () => {
  const valid = (f: ReviewFields): ReviewFields => ({
    ...f,
    verdict: "Approve",
    statutesOnly: "Yes",
    labels: { "PROV-A": "Essential", "PROV-B": "Supporting" },
  });

  it("an invalid review is not submitted; validate() returns the legacy rule and items", async () => {
    const { w, editor } = setup();
    editor.edit((f) => ({ ...f, verdict: "Approve", statutesOnly: "Yes", labels: { "PROV-A": "Essential" } }));
    expect(editor.validate()).toMatchObject({ rule: "VAL-04", fields: ["citation:PROV-B"] });
    expect(await editor.submit()).toBe(false);
    expect(w.calls.filter((c) => c.kind === "submit")).toHaveLength(0);
  });

  it("waits for the save in flight, then submits revision + 1; submitted only after acknowledgement", async () => {
    const { w, editor } = setup(serverReview(2));
    editor.edit(valid);
    void editor.flush();
    const result = editor.submit();
    expect(editor.getSnapshot().submit.kind).toBe("submitting");
    editor.edit(note("ignored while submitting"));
    expect(editor.getSnapshot().draft.note).toBe("");
    w.calls[0]!.resolve();
    await flushPromises();
    expect(w.last()).toMatchObject({ kind: "submit", revision: 4, create: false });
    expect(editor.getSnapshot().lock).toBeNull();
    w.last().resolve();
    expect(await result).toBe(true);
    expect(editor.getSnapshot()).toMatchObject({ lock: "submitted", status: { kind: "submitted" } });
  });

  it("a retried submission whose first commit succeeded is recognised, never duplicated (idempotent)", async () => {
    const { w, editor } = setup();
    editor.edit(valid);
    const result = editor.submit();
    await flushPromises();
    const sent = w.last();
    expect(sent).toMatchObject({ kind: "submit", revision: 1, create: true });
    // The commit reached the server, but the client saw an error (e.g. connection dropped).
    w.setServer({ revision: 1, state: "submitted", body: sent.body, updatedAtMs: 7, submittedAtMs: 7 });
    sent.reject("unavailable");
    expect(await result).toBe(true);
    expect(editor.getSnapshot()).toMatchObject({ lock: "submitted", savedAtMs: 7 });
    expect(w.calls.filter((c) => c.kind === "submit")).toHaveLength(1);
  });

  it("a failed submission is not shown as submitted and can be retried", async () => {
    const { w, editor } = setup();
    editor.edit(valid);
    const first = editor.submit();
    await flushPromises();
    w.last().reject("unavailable");
    expect(await first).toBe(false);
    expect(editor.getSnapshot()).toMatchObject({ lock: null, submit: { kind: "failed", code: "unavailable" } });
    const second = editor.submit();
    await flushPromises();
    w.last().resolve();
    expect(await second).toBe(true);
  });

  it("a submitted review loads read-only and ignores edits", () => {
    const { editor } = setup(serverReview(4, { verdict: "Unsure", statutesOnly: "No", note: "open" }, "submitted"));
    editor.edit(note("changed"));
    expect(editor.getSnapshot()).toMatchObject({ lock: "submitted", draft: { note: "open" } });
  });

  it("dispose ignores late acknowledgements (account switch with a pending save)", async () => {
    const { w, editor } = setup();
    editor.edit(note("a"));
    const pending = editor.flush();
    editor.dispose();
    expect(await pending).toBe(false);
    w.last().resolve();
    await flushPromises();
    expect(editor.getSnapshot().status.kind).toBe("saving");
  });
});

describe("[F-U6][ST-A5] a draft held across an ended session (Phase 09)", () => {
  const held = (text: string, baseRevision: number) => ({ draft: { ...blankFields(), note: text }, baseRevision });

  it("an in-flight or unsaved draft is offered for holding; a clean or submitted one is not", async () => {
    const { t, editor } = setup(serverReview(2, { note: "saved" }));
    expect(editor.held()).toBeNull();
    editor.edit(note("typed"));
    expect(editor.held()).toMatchObject({ baseRevision: 2, draft: { note: "typed" } });
    await t.advance(2_000); // now in flight, still unacknowledged
    expect(editor.held()).toMatchObject({ baseRevision: 2 });
    const done = setup(serverReview(3, { verdict: "Approve" }, "submitted"));
    expect(done.editor.held()).toBeNull();
  });

  it("the server still at the same revision: restored as an edit and saved on top of it", async () => {
    const { t, w, editor } = setup(serverReview(2, { note: "saved" }));
    editor.restore(held("held text", 2));
    expect(editor.getSnapshot()).toMatchObject({
      dirty: true,
      status: { kind: "unsaved" },
      draft: { note: "held text" },
    });
    await t.advance(2_000);
    expect(w.last()).toMatchObject({ kind: "save", revision: 3, create: false });
  });

  it("the held write had already reached the server: nothing to redo", async () => {
    const { t, w, editor } = setup(serverReview(3, { note: "held text" }));
    editor.restore(held("held text", 2));
    expect(editor.getSnapshot()).toMatchObject({ dirty: false, draft: { note: "held text" } });
    await t.advance(20_000);
    expect(w.calls).toHaveLength(0);
  });

  it("the server moved on elsewhere: shown as a conflict, never overwritten silently (F4)", async () => {
    const { t, w, editor } = setup(serverReview(4, { note: "from another device" }));
    editor.restore(held("held text", 2));
    expect(editor.getSnapshot()).toMatchObject({ status: { kind: "conflict" }, draft: { note: "held text" } });
    await t.advance(20_000);
    expect(w.calls).toHaveLength(0);
  });
});
