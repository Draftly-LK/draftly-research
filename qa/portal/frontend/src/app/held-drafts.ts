// Unsaved review text kept across an unexpected end of session (UI_UX_SPECIFICATION.md ST-A5;
// Phase 09). When the sign-in session ends without the user signing out (token revoked or expired),
// each open review's unsaved draft is held here, in this tab's memory only (never browser storage),
// together with the revision it was based on. If the same account signs in again and opens the
// question, the editor takes the draft back and saves it, or shows "Changed elsewhere" when the
// server moved on. Any other account signing in, or a normal sign-out, clears everything (S29).
import type { ReviewFields } from "@draftly-portal/contract";

export interface HeldDraft {
  aid: string;
  draft: ReviewFields;
  /** Server revision the draft was edited on (0: no saved version yet). */
  baseRevision: number;
}

export class HeldDrafts {
  private uid: string | null = null;
  private readonly items = new Map<string, HeldDraft>();

  /** Keep the drafts of `uid`, replacing anything held for another account. */
  hold(uid: string, drafts: readonly HeldDraft[]): void {
    if (this.uid !== uid) this.items.clear();
    this.uid = drafts.length ? uid : this.uid === uid ? uid : null;
    for (const d of drafts) this.items.set(d.aid, d);
  }

  /** The held draft for this account and assignment, removed from the store. */
  take(uid: string, aid: string): HeldDraft | null {
    if (uid !== this.uid) return null;
    const d = this.items.get(aid) ?? null;
    this.items.delete(aid);
    return d;
  }

  /** Called on every sign-in (uid) and sign-out (null): drafts survive only for the same account. */
  keepOnly(uid: string | null): void {
    if (uid === null || uid !== this.uid) {
      this.items.clear();
      this.uid = null;
    }
  }

  /** Number of drafts held (for the sign-in page message). */
  count(): number {
    return this.items.size;
  }
}

/** One store for the tab; tests may create their own. */
export const heldDrafts = new HeldDrafts();
