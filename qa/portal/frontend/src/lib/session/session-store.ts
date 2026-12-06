// Session state machine (ARCHITECTURE.md ADR-011 section 13.3; UI_UX_SPECIFICATION.md ST-A1 to ST-A3).
// Pure TypeScript: the Firebase adapter is injected, so lifecycle rules are unit-tested.
import { ListenerRegistry, type Unsubscribe } from "@/lib/listener-registry";

export type AccountStatus = "pending" | "active" | "suspended";

export interface AuthUser {
  uid: string;
  email: string | null;
}

export type Profile =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "ready"; status: AccountStatus; reviewerId: string | null }
  | { state: "error"; code: string };

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: AuthUser; isAdminClaim: boolean; profile: Profile };

export interface SessionBackend {
  onAuthChange(callback: (user: AuthUser | null) => void): Unsubscribe;
  adminClaim(user: AuthUser): Promise<boolean>;
  watchProfile(uid: string, next: (profile: Profile) => void): Unsubscribe;
  signOut(): Promise<void>;
  /** Drop all client data state (Firestore terminate). */
  resetData(): Promise<void>;
}

export interface SessionStoreOptions {
  /** Called on sign-out and account switch, e.g. queryClient.clear(). */
  onReset?: () => void;
}

export class SessionStore {
  private state: SessionState = { status: "loading" };
  private readonly subscribers = new Set<() => void>();
  /** Listeners owned by the current account; all closed on sign-out or account switch. */
  readonly listeners = new ListenerRegistry();
  private generation = 0;
  private stopAuth: Unsubscribe | undefined;

  private readonly backend: SessionBackend;
  private readonly options: SessionStoreOptions;

  constructor(backend: SessionBackend, options: SessionStoreOptions = {}) {
    this.backend = backend;
    this.options = options;
  }

  getSnapshot = (): SessionState => this.state;

  subscribe = (callback: () => void): Unsubscribe => {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  };

  start(): Unsubscribe {
    this.stopAuth ??= this.backend.onAuthChange((user) => void this.handleAuth(user));
    return () => this.stop();
  }

  stop(): void {
    this.stopAuth?.();
    this.stopAuth = undefined;
    this.generation++;
    this.listeners.disposeAll();
  }

  /** Close every listener, clear caches, terminate Firestore, then sign out (FR-005). */
  async signOut(): Promise<void> {
    this.generation++;
    this.listeners.disposeAll();
    this.options.onReset?.();
    await this.backend.resetData();
    // Mark signed out first so the auth callback that follows does not reset twice.
    this.set({ status: "signed-out" });
    await this.backend.signOut();
  }

  private async handleAuth(user: AuthUser | null): Promise<void> {
    const previous = this.state.status === "signed-in" ? this.state.user.uid : null;
    const generation = ++this.generation;
    if (previous !== null && previous !== user?.uid) {
      // Account switch or sign-out: nothing from the previous account may survive.
      this.listeners.disposeAll();
      this.options.onReset?.();
      await this.backend.resetData();
    }
    if (generation !== this.generation) return;
    if (!user) {
      this.set({ status: "signed-out" });
      return;
    }
    this.set({ status: "signed-in", user, isAdminClaim: false, profile: { state: "loading" } });
    const isAdminClaim = await this.backend.adminClaim(user).catch(() => false);
    if (generation !== this.generation) return;
    this.patch({ isAdminClaim });
    this.listeners.add(
      this.backend.watchProfile(user.uid, (profile) => {
        if (generation === this.generation) this.patch({ profile });
      }),
    );
  }

  private patch(change: Partial<Extract<SessionState, { status: "signed-in" }>>): void {
    if (this.state.status === "signed-in") this.set({ ...this.state, ...change });
  }

  private set(next: SessionState): void {
    this.state = next;
    for (const callback of this.subscribers) callback();
  }
}
