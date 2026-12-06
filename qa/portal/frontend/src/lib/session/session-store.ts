// Session state machine (ARCHITECTURE.md ADR-011 sections 13.3 and 13.5;
// UI_UX_SPECIFICATION.md ST-A1 to ST-A5). Pure TypeScript with an injected backend.
import { ListenerRegistry, type Unsubscribe } from "@/lib/listener-registry";

export type AccountStatus = "pending" | "active" | "suspended";

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export type Profile =
  | { state: "loading" }
  | { state: "missing" }
  | {
      state: "ready";
      status: AccountStatus;
      reviewerId: string | null;
      email: string;
      /** The last question the reviewer opened (FR-016), if any. */
      lastQuestion?: { datasetVersion: string; questionId: string } | null;
      /** Operator-set `adminRole` field (ADR-006 option B); admin rights need it and the claim. */
      adminRole?: boolean;
    }
  | { state: "error"; code: string };

/** Why the user is signed out: "ended" means not by the user's own action (ST-A5). */
export type SignedOutReason = "signed-out" | "ended";

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out"; reason?: SignedOutReason }
  | { status: "signed-in"; user: AuthUser; isAdminClaim: boolean; profile: Profile };

export interface AuthEvent {
  user: AuthUser;
  /** The `admin` custom claim in the current ID token. */
  isAdminClaim: boolean;
}

export interface SessionBackend {
  /** Fires on sign-in, sign-out and every ID-token refresh (claims may change). */
  onAuthChange(callback: (event: AuthEvent | null) => void): Unsubscribe;
  watchProfile(uid: string, next: (profile: Profile) => void): Unsubscribe;
  /** Create the user's own pending `users/{uid}` document (allowed by the create rule). */
  createPendingProfile(user: AuthUser): Promise<void>;
  /** Force an ID-token refresh so revoked or granted claims take effect. */
  refreshToken(): Promise<void>;
  signOut(): Promise<void>;
  /** Drop all client data state (Firestore terminate). */
  resetData(): Promise<void>;
}

export interface SessionStoreOptions {
  /** Called on sign-out and account switch, e.g. queryClient.clear(). */
  onReset?: () => void;
  /** The session of `uid` ended without the user signing out (ST-A5), before anything is reset. */
  onSessionEnded?: (uid: string) => void;
  /** Every sign-in (the account's uid) and every sign-out the user started (null). */
  onAccount?: (uid: string | null) => void;
}

export class SessionStore {
  private state: SessionState = { status: "loading" };
  private readonly subscribers = new Set<() => void>();
  /** Listeners owned by the current account; all closed on sign-out or account switch. */
  readonly listeners = new ListenerRegistry();
  private generation = 0;
  private stopAuth: Unsubscribe | undefined;
  private signingOut = false;
  private createdFor: string | null = null;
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
    this.stopAuth ??= this.backend.onAuthChange((event) => void this.handleAuth(event));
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
    this.signingOut = true;
    try {
      this.generation++;
      this.options.onAccount?.(null);
      this.listeners.disposeAll();
      this.options.onReset?.();
      await this.backend.resetData();
      // Mark signed out first so the auth callback that follows does not reset twice.
      this.set({ status: "signed-out", reason: "signed-out" });
      await this.backend.signOut();
    } finally {
      this.signingOut = false;
    }
  }

  /** Re-subscribe to the profile after an error (ST-D3 retry). */
  retryProfile(): void {
    if (this.state.status !== "signed-in") return;
    const { user } = this.state;
    this.listeners.disposeAll();
    this.patch({ profile: { state: "loading" } });
    this.watch(user, this.generation);
  }

  /** Refresh claims, e.g. when the window regains focus (stale admin claims). */
  async refreshClaims(): Promise<void> {
    if (this.state.status === "signed-in") await this.backend.refreshToken().catch(() => undefined);
  }

  private async handleAuth(event: AuthEvent | null): Promise<void> {
    const user = event?.user ?? null;
    const previous = this.state.status === "signed-in" ? this.state.user.uid : null;

    // Same account, refreshed token: only the claim can have changed.
    if (user && previous === user.uid && this.state.status === "signed-in") {
      this.patch({ isAdminClaim: event?.isAdminClaim ?? false });
      return;
    }

    const generation = ++this.generation;
    if (previous !== null && !user && !this.signingOut) this.options.onSessionEnded?.(previous);
    if (previous !== null) {
      // Account switch or sign-out: nothing from the previous account may survive.
      this.listeners.disposeAll();
      this.options.onReset?.();
      await this.backend.resetData();
    }
    if (generation !== this.generation) return;
    if (!user) {
      // Not initiated here (token revoked or expired): tell the user the session ended.
      const reason: SignedOutReason = previous !== null && !this.signingOut ? "ended" : "signed-out";
      if (this.state.status !== "signed-out") this.set({ status: "signed-out", reason });
      return;
    }
    this.createdFor = null;
    this.options.onAccount?.(user.uid);
    this.set({ status: "signed-in", user, isAdminClaim: event?.isAdminClaim ?? false, profile: { state: "loading" } });
    this.watch(user, generation);
  }

  private watch(user: AuthUser, generation: number): void {
    let lastStatus: string | null = null;
    this.listeners.add(
      this.backend.watchProfile(user.uid, (profile) => {
        if (generation !== this.generation) return;
        if (profile.state === "missing") {
          // First sign-in: create the account's own pending document once (FR-002, FR-003),
          // and keep showing "loading" until the new document arrives.
          if (this.createdFor !== user.uid) {
            this.createdFor = user.uid;
            this.backend.createPendingProfile(user).catch((error: unknown) => {
              if (generation === this.generation) this.patch({ profile: { state: "error", code: codeOf(error) } });
            });
          }
          this.patch({ profile: { state: "loading" } });
          return;
        }
        this.patch({ profile });
        // A status change can come with a claim change: refresh the token (revoked admin).
        const status = profile.state === "ready" ? profile.status : profile.state;
        if (lastStatus !== null && lastStatus !== status) void this.backend.refreshToken().catch(() => undefined);
        lastStatus = status;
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

export function codeOf(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : "unknown";
}

/** Where an account belongs after sign-in. */
export function homeFor(state: SessionState): string {
  if (state.status !== "signed-in") return "/sign-in";
  const { profile } = state;
  if (profile.state !== "ready" || profile.status !== "active") return "/access";
  return hasAdminRights(state) ? "/admin" : "/review";
}

/**
 * Admin rights exactly as the rules decide them (ADR-006 option B): an active account, the
 * `admin` token claim and the operator-set `adminRole` field. The users document is live, so
 * clearing `adminRole` hides admin pages at once, without waiting for a token refresh.
 */
export function hasAdminRights(state: SessionState): boolean {
  return (
    state.status === "signed-in" &&
    state.isAdminClaim &&
    state.profile.state === "ready" &&
    state.profile.status === "active" &&
    state.profile.adminRole === true
  );
}
