// Review editor (ARCHITECTURE.md ADR-011 13.3 `useReviewEditor`; UI_UX_SPECIFICATION.md 3.3, 3.4,
// F2 to F5). Pure TypeScript with an injected writer and clock, so every timing and failure path is
// unit-tested without React or Firebase.
//
// Model:
// - `base`: the server version the draft builds on (acknowledged by the server, or adopted from the
//   live listener). Saves always write revision base.revision + 1 (optimistic concurrency, FR-036).
// - `draft`: the reviewer's fields. `dirty` means the draft differs from `base`.
// - One write in flight at a time. "Saved" only after the server acknowledges it (NFR-04).
// - A newer revision from elsewhere while local edits exist is a conflict (SV-5): never merged,
//   never silently overwritten. Without local edits it is adopted silently.
// - Snapshots carrying this client's own pending writes are ignored (they are not another tab).
import {
  blankFields,
  fromStored,
  limitProblem,
  sameBody,
  toStored,
  validationProblem,
  type ReviewFields,
  type StoredReviewBody,
  type ValidationProblem,
} from "@draftly-portal/contract";
import { isTransient, nextAutosaveAt, retryDelayMs } from "@/lib/autosave";

export interface EditorMeta {
  aid: string;
  uid: string;
  datasetVersion: string;
  questionId: string;
  guidelineVersion: string;
  citationIds: readonly string[];
}

/** A review as the server holds it (from the live listener or a server read). */
export interface ServerReview {
  revision: number;
  state: "draft" | "submitted";
  body: StoredReviewBody;
  updatedAtMs: number | null;
  submittedAtMs: number | null;
}

export interface ReviewWriter {
  /** Write a draft: create (revision 1) or update to `revision`. Resolves on server acknowledgement. */
  save(meta: EditorMeta, body: StoredReviewBody, revision: number, create: boolean): Promise<void>;
  /** Submit atomically with the audit event (one batch). Resolves on server acknowledgement. */
  submit(meta: EditorMeta, body: StoredReviewBody, revision: number, create: boolean): Promise<void>;
  /** Read the review from the server, bypassing any local cache (idempotent submit check). */
  readServer(meta: EditorMeta): Promise<ServerReview | null>;
}

export interface Clock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** SV-0 to SV-6 (UI_UX_SPECIFICATION.md 3.3), plus `failed` for a refusal that needs the reviewer. */
export type SaveStatus =
  | { kind: "clean" }
  | { kind: "unsaved" }
  | { kind: "saving" }
  | { kind: "retrying"; code: string; attempt: number; retryAtMs: number }
  | { kind: "offline" }
  | { kind: "failed"; code: string }
  | { kind: "conflict" }
  | { kind: "submitted" };

/** Why the review can no longer be edited here. */
export type Lock = "submitted" | "revoked" | "suspended" | null;

export type SubmitState = { kind: "idle" } | { kind: "submitting" } | { kind: "failed"; code: string };

export interface EditorSnapshot {
  draft: ReviewFields;
  base: ServerReview | null;
  latest: ServerReview | null;
  status: SaveStatus;
  lock: Lock;
  /** The newer server version that conflicts with local edits (SV-5). */
  conflict: ServerReview | null;
  submit: SubmitState;
  dirty: boolean;
  /** Server time of the last acknowledged save, when the listener has delivered it. */
  savedAtMs: number | null;
  /** The reviewer chose "Keep mine" over a newer version at least once (shown, F4). */
  overrode: boolean;
}

/** Statuses during which leaving would lose or risk work (beforeunload, SV-1 to SV-5). */
export const hasUnsavedWork = (s: EditorSnapshot): boolean =>
  s.dirty || ["saving", "retrying", "offline", "failed", "conflict"].includes(s.status.kind);

interface InFlight {
  revision: number;
  body: StoredReviewBody;
  promise: Promise<void>;
}

export class ReviewEditor {
  private readonly meta: EditorMeta;
  private readonly writer: ReviewWriter;
  private readonly clock: Clock;
  private draft: ReviewFields = blankFields();
  private base: ServerReview | null = null;
  private latest: ServerReview | null = null;
  private conflict: ServerReview | null = null;
  private lock: Lock = null;
  private submitState: SubmitState = { kind: "idle" };
  private status: SaveStatus = { kind: "clean" };
  private inFlight: InFlight | null = null;
  private timer: unknown = null;
  private lastEditMs = 0;
  private lastAutoStartMs: number | null = null;
  private attempt = 0;
  private online = true;
  private overrode = false;
  private disposed = false;
  private flushWanted = false;
  private waiters: Array<(ok: boolean) => void> = [];
  private snapshot: EditorSnapshot;
  private readonly subscribers = new Set<() => void>();

  constructor(meta: EditorMeta, writer: ReviewWriter, clock: Clock = realClock, initial: ServerReview | null = null) {
    this.meta = meta;
    this.writer = writer;
    this.clock = clock;
    if (initial) this.adopt(initial);
    this.snapshot = this.build();
  }

  // ---------- reading ----------

  getSnapshot = (): EditorSnapshot => this.snapshot;

  subscribe = (callback: () => void): (() => void) => {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  };

  /** VAL-01 to VAL-06 on the current draft (contract), for the submit button (F3). */
  validate(): ValidationProblem | null {
    return validationProblem(
      this.draft,
      this.meta.citationIds.map((id) => ({ id })),
    );
  }

  // ---------- inputs ----------

  /** A local edit. Ignored when the review is locked or being submitted. */
  edit(update: (fields: ReviewFields) => ReviewFields): void {
    if (this.disposed || this.lock || this.submitState.kind === "submitting") return;
    this.draft = update(this.draft);
    this.lastEditMs = this.clock.now();
    if (this.status.kind === "failed" && this.status.code === "too-large") this.status = { kind: "unsaved" };
    this.schedule();
    this.emit();
  }

  /** ST-A5: the unsaved draft and the revision it was edited on, kept if the session ends. */
  held(): { draft: ReviewFields; baseRevision: number } | null {
    if (this.disposed || this.lock === "submitted" || !hasUnsavedWork(this.snapshot)) return null;
    return { draft: this.draft, baseRevision: this.base?.revision ?? 0 };
  }

  /**
   * ST-A5: put back a draft held from a session that ended. When the server is still at the
   * revision the draft was edited on, it is saved as a normal edit. When the held write did reach
   * the server, nothing is left to do. Otherwise the newer server version is shown as a conflict
   * (F4), never silently overwritten.
   */
  restore(held: { draft: ReviewFields; baseRevision: number }): void {
    if (this.disposed || this.lock) return;
    const current = this.base?.revision ?? 0;
    if (this.base && current === held.baseRevision + 1 && sameBody(this.base.body, toStored(held.draft))) return;
    this.draft = held.draft;
    this.lastEditMs = this.clock.now();
    if (current === held.baseRevision || !this.base) {
      this.status = { kind: "unsaved" };
      this.schedule();
      this.emit();
      return;
    }
    this.enterConflict(this.base);
  }

  /** The live listener's view of this review (null: no document). Own pending writes are skipped. */
  remote(server: ServerReview | null, pending = false): void {
    if (this.disposed || pending) return;
    this.latest = server;
    if (!server) return this.emit();
    const baseRevision = this.base?.revision ?? 0;
    if (server.revision <= baseRevision) {
      // Our own acknowledged revision (now with server timestamps), or an older echo.
      if (this.base && server.revision === baseRevision) this.base = { ...server, body: this.base.body };
      return this.emit();
    }
    if (this.inFlight && server.revision === this.inFlight.revision && sameBody(server.body, this.inFlight.body)) {
      return this.emit(); // our write, confirmed before its promise resolved
    }
    if (!this.dirtyNow() && !this.inFlight && !this.conflict) {
      this.adopt(server);
      return this.emit();
    }
    this.enterConflict(server);
  }

  setOnline(online: boolean): void {
    if (this.disposed || online === this.online) return;
    this.online = online;
    if (this.inFlight) this.status = online ? { kind: "saving" } : { kind: "offline" };
    else if (!this.lock && !this.conflict && this.status.kind !== "failed") this.schedule();
    this.emit();
  }

  /** ST-A6: the assignment was revoked while open. Read-only; unsaved text stays visible. */
  setAssignmentActive(active: boolean): void {
    if (this.disposed || active || this.lock === "submitted") return;
    this.setLock("revoked");
  }

  /** ST-A3: the account was suspended while open. */
  setSessionActive(active: boolean): void {
    if (this.disposed || active || this.lock === "submitted") return;
    this.setLock("suspended");
  }

  // ---------- saving ----------

  /**
   * Save now (Save button, Ctrl/Cmd+S, blur, navigation, sign-out). Resolves true when everything is
   * acknowledged by the server, false when the save failed, conflicts or cannot happen.
   */
  flush(): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false);
    if (!this.dirtyNow() && !this.inFlight) return Promise.resolve(true);
    if (this.lock || this.conflict) return Promise.resolve(false);
    if (!this.online) {
      // Offline: queue the save (it commits if the connection returns while the page stays), but
      // tell the caller now that nothing is acknowledged, so sign-out and navigation never wait on it.
      if (!this.inFlight) this.startSave(false);
      return Promise.resolve(false);
    }
    const done = new Promise<boolean>((resolve) => this.waiters.push(resolve));
    this.flushWanted = true;
    if (!this.inFlight) this.startSave(false);
    return done;
  }

  /** "Retry now" (SV-3) or retry after a refusal (`failed`). */
  retryNow(): void {
    if (this.disposed || this.lock || this.conflict || this.inFlight) return;
    this.cancelTimer();
    if (this.dirtyNow()) this.startSave(false);
  }

  // ---------- conflicts (F4) ----------

  /** Discard local edits and load the latest server version. */
  useLatest(): void {
    if (this.disposed || !this.conflict) return;
    const latest = this.conflict;
    this.conflict = null;
    this.cancelTimer();
    this.adopt(latest);
    this.emit();
  }

  /** Explicit overwrite: write my version as revision latest + 1. Not possible over a submission. */
  keepMine(): void {
    if (this.disposed || !this.conflict || this.conflict.state === "submitted" || this.lock) return;
    this.base = this.conflict;
    this.conflict = null;
    this.overrode = true;
    this.status = { kind: "unsaved" };
    this.emit();
    void this.flush();
  }

  // ---------- submission (F3) ----------

  /**
   * Submit after the reviewer confirmed. Waits for any save in flight, then writes the review as
   * submitted together with its audit event. Success only on server acknowledgement; a failed
   * commit is checked against the server, so a retry never duplicates a submission (FR-034).
   */
  async submit(): Promise<boolean> {
    if (this.disposed || this.lock || this.conflict || this.submitState.kind === "submitting") return false;
    if (this.validate()) return false;
    if (limitProblem(this.draft)) return false;
    this.submitState = { kind: "submitting" };
    this.cancelTimer();
    this.emit();
    while (this.inFlight) await this.inFlight.promise.catch(() => undefined);
    if (this.disposed) return false;
    if (this.lock || this.conflict) {
      this.submitState = { kind: "idle" };
      this.emit();
      return false;
    }
    const body = toStored(this.draft);
    const revision = (this.base?.revision ?? 0) + 1;
    const create = !this.base;
    try {
      await this.writer.submit(this.meta, body, revision, create);
      if (this.disposed) return false;
      this.markSubmitted(revision, body, null);
      return true;
    } catch (error) {
      const code = codeOf(error);
      let server: ServerReview | null = null;
      try {
        server = await this.writer.readServer(this.meta);
      } catch {
        server = null;
      }
      if (this.disposed) return false;
      if (server?.state === "submitted" && server.revision === revision && sameBody(server.body, body)) {
        this.markSubmitted(revision, body, server.submittedAtMs);
        return true;
      }
      this.submitState = { kind: "failed", code };
      if (server) this.remote(server);
      this.afterRefusal(code);
      this.emit();
      return false;
    }
  }

  /** Stop timers and ignore every late callback (unmount, sign-out, account switch). */
  dispose(): void {
    this.disposed = true;
    this.cancelTimer();
    this.resolveWaiters(false);
    this.subscribers.clear();
  }

  // ---------- internals ----------

  private dirtyNow(): boolean {
    const saved = this.base?.body ?? EMPTY_BODY;
    return !sameBody(toStored(this.draft), saved);
  }

  private adopt(server: ServerReview): void {
    this.base = server;
    this.draft = fromStored(server.body, this.meta.citationIds);
    this.status = server.state === "submitted" ? { kind: "submitted" } : { kind: "clean" };
    if (server.state === "submitted") this.lock = "submitted";
  }

  private markSubmitted(revision: number, body: StoredReviewBody, submittedAtMs: number | null): void {
    this.base = { revision, state: "submitted", body, updatedAtMs: submittedAtMs, submittedAtMs };
    this.lock = "submitted";
    this.status = { kind: "submitted" };
    this.submitState = { kind: "idle" };
    this.cancelTimer();
    this.emit();
  }

  private setLock(lock: Exclude<Lock, null>): void {
    this.lock = lock;
    this.cancelTimer();
    this.resolveWaiters(false);
    this.emit();
  }

  private enterConflict(server: ServerReview): void {
    this.conflict = server;
    this.cancelTimer();
    this.status = { kind: "conflict" };
    this.resolveWaiters(false);
    this.emit();
  }

  private schedule(): void {
    if (this.lock || this.conflict || this.inFlight) return;
    this.cancelTimer();
    if (!this.dirtyNow()) {
      if (this.status.kind !== "failed") this.status = { kind: "clean" };
      return;
    }
    if (this.status.kind === "retrying") {
      // Keep the backoff; a fresh edit does not reset it.
      this.timer = this.clock.setTimeout(
        () => this.startSave(false),
        Math.max(0, this.status.retryAtMs - this.clock.now()),
      );
      return;
    }
    if (this.status.kind === "failed") return; // a refusal waits for the reviewer (Retry)
    this.status = this.online ? { kind: "unsaved" } : { kind: "offline" };
    const at = nextAutosaveAt(this.lastEditMs, this.lastAutoStartMs);
    this.timer = this.clock.setTimeout(() => this.startSave(true), Math.max(0, at - this.clock.now()));
  }

  private startSave(automatic: boolean): void {
    this.cancelTimer(); // a flush replaces any pending automatic save
    if (this.disposed || this.lock || this.conflict || this.inFlight) return;
    if (!this.dirtyNow()) {
      this.status = { kind: "clean" };
      this.resolveWaiters(true);
      return this.emit();
    }
    const tooLarge = limitProblem(this.draft);
    if (tooLarge) {
      this.status = { kind: "failed", code: "too-large" };
      this.resolveWaiters(false);
      return this.emit();
    }
    if (automatic) this.lastAutoStartMs = this.clock.now();
    const body = toStored(this.draft);
    const revision = (this.base?.revision ?? 0) + 1;
    const create = !this.base;
    const promise = this.writer.save(this.meta, body, revision, create);
    this.inFlight = { revision, body, promise };
    this.flushWanted = false;
    this.status = this.online ? { kind: "saving" } : { kind: "offline" };
    this.emit();
    promise.then(
      () => this.acknowledged(revision, body),
      (error: unknown) => this.saveFailed(codeOf(error)),
    );
  }

  private acknowledged(revision: number, body: StoredReviewBody): void {
    if (this.disposed) return;
    this.inFlight = null;
    this.attempt = 0;
    const fromServer = this.latest?.revision === revision ? this.latest : null;
    this.base = {
      revision,
      state: "draft",
      body,
      updatedAtMs: fromServer?.updatedAtMs ?? null,
      submittedAtMs: null,
    };
    if (this.conflict || this.lock) return this.emit();
    if (this.dirtyNow()) {
      if (this.flushWanted || this.waiters.length) this.startSave(false);
      else this.schedule();
    } else {
      this.status = { kind: "clean" };
      this.resolveWaiters(true);
    }
    this.emit();
  }

  private saveFailed(code: string): void {
    if (this.disposed) return;
    this.inFlight = null;
    this.afterRefusal(code);
    if (!this.conflict && !this.lock && isTransient(code) && this.submitState.kind !== "submitting") {
      this.attempt++;
      const delay = retryDelayMs(this.attempt);
      this.status = { kind: "retrying", code, attempt: this.attempt, retryAtMs: this.clock.now() + delay };
      this.cancelTimer();
      this.timer = this.clock.setTimeout(() => this.startSave(false), delay);
    } else if (!this.conflict && !this.lock && !isTransient(code)) {
      this.status = { kind: "failed", code };
    }
    this.resolveWaiters(false);
    this.emit();
  }

  /** A refused write: a newer server revision means a conflict (stale revision, F4). */
  private afterRefusal(code: string): void {
    if (code !== "permission-denied" || this.lock) return;
    const latest = this.latest;
    if (latest && latest.revision > (this.base?.revision ?? 0) && !this.conflict) {
      if (this.dirtyNow()) {
        this.conflict = latest;
        this.status = { kind: "conflict" };
      } else this.adopt(latest);
    }
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private resolveWaiters(ok: boolean): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w(ok);
  }

  private build(): EditorSnapshot {
    const base = this.base;
    const latestSame = this.latest && base && this.latest.revision === base.revision ? this.latest : null;
    return {
      draft: this.draft,
      base,
      latest: this.latest,
      status: this.status,
      lock: this.lock,
      conflict: this.conflict,
      submit: this.submitState,
      dirty: this.dirtyNow(),
      savedAtMs: base?.updatedAtMs ?? latestSame?.updatedAtMs ?? null,
      overrode: this.overrode,
    };
  }

  private emit(): void {
    if (this.disposed) return;
    this.snapshot = this.build();
    for (const s of this.subscribers) s();
  }
}

const EMPTY_BODY: StoredReviewBody = toStored(blankFields());

function codeOf(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : "unknown";
}
