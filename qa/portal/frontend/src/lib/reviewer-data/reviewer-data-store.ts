// Live reviewer data store (ARCHITECTURE.md ADR-011 section 13.3): the caller's assignments and
// reviews from two listeners, shared by the dashboard, queue, workspace and history.
// Pure TypeScript with an injected backend. Every listener is registered with the session's
// ListenerRegistry, so sign-out and account switches close them (FR-005).
import type { Assignment, LiveList, ReviewStatus } from "@/lib/firestore/model";
import type { ListenerRegistry, Unsubscribe } from "@/lib/listener-registry";

export interface ReviewerDataBackend {
  watchAssignments(
    uid: string,
    next: (r: { items: Assignment[]; malformed: number }) => void,
    fail: (code: string) => void,
  ): Unsubscribe;
  watchReviews(
    uid: string,
    next: (r: { items: ReviewStatus[]; malformed: number }) => void,
    fail: (code: string) => void,
  ): Unsubscribe;
}

export interface ReviewerDataState {
  assignments: LiveList<Assignment>;
  reviews: LiveList<ReviewStatus>;
}

const LOADING: ReviewerDataState = { assignments: { state: "loading" }, reviews: { state: "loading" } };

export class ReviewerDataStore {
  private state: ReviewerDataState = LOADING;
  private readonly subscribers = new Set<() => void>();
  private disposers: Unsubscribe[] = [];
  private generation = 0;
  private readonly backend: ReviewerDataBackend;
  private readonly uid: string;
  private readonly registry: ListenerRegistry;

  constructor(backend: ReviewerDataBackend, uid: string, registry: ListenerRegistry) {
    this.backend = backend;
    this.uid = uid;
    this.registry = registry;
  }

  getSnapshot = (): ReviewerDataState => this.state;

  subscribe = (callback: () => void): Unsubscribe => {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  };

  start(): void {
    if (this.disposers.length) return;
    const generation = ++this.generation;
    const current = () => generation === this.generation;
    this.disposers = [
      this.registry.add(
        this.backend.watchAssignments(
          this.uid,
          (r) => current() && this.set({ ...this.state, assignments: { state: "ready", ...r } }),
          (code) => current() && this.set({ ...this.state, assignments: { state: "error", code } }),
        ),
      ),
      this.registry.add(
        this.backend.watchReviews(
          this.uid,
          (r) => current() && this.set({ ...this.state, reviews: { state: "ready", ...r } }),
          (code) => current() && this.set({ ...this.state, reviews: { state: "error", code } }),
        ),
      ),
    ];
  }

  stop(): void {
    this.generation++;
    for (const dispose of this.disposers) dispose();
    this.disposers = [];
  }

  /** ST-D3 retry: close both listeners and subscribe again. */
  retry(): void {
    this.stop();
    this.set(LOADING);
    this.start();
  }

  private set(next: ReviewerDataState): void {
    this.state = next;
    for (const callback of this.subscribers) callback();
  }
}
