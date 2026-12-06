// Tracks every live subscription so sign-out can close all of them (FR-005).
export type Unsubscribe = () => void;

export class ListenerRegistry {
  private readonly active = new Set<Unsubscribe>();

  /** Register an unsubscribe function; returns a disposer that is safe to call twice. */
  add(unsubscribe: Unsubscribe): Unsubscribe {
    let done = false;
    const dispose = () => {
      if (done) return;
      done = true;
      this.active.delete(dispose);
      unsubscribe();
    };
    this.active.add(dispose);
    return dispose;
  }

  disposeAll(): void {
    for (const dispose of [...this.active]) dispose();
  }

  get size(): number {
    return this.active.size;
  }
}
