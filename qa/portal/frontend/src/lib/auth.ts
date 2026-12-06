// Google sign-in (FR-002, UI_UX_SPECIFICATION.md P02). Against the Auth emulator this is
// a simulated Google identity; real Google OAuth is verified on the controlled project (ADR-012).
import { getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase";
import { codeOf } from "@/lib/session/session-store";

function provider(): GoogleAuthProvider {
  const google = new GoogleAuthProvider();
  // Always offer the account chooser, so switching accounts on a shared computer is explicit.
  google.setCustomParameters({ prompt: "select_account" });
  return google;
}

export type SignInOutcome = { ok: true } | { ok: false; code: string; message: string };

/** Pop-up sign-in; falls back to a full-page redirect when the pop-up is blocked (P02-3). */
export async function signInWithGoogle(): Promise<SignInOutcome> {
  try {
    await signInWithPopup(firebaseAuth(), provider());
    return { ok: true };
  } catch (error) {
    const code = codeOf(error);
    if (code === "auth/popup-blocked") {
      markRedirectPending(true);
      await signInWithRedirect(firebaseAuth(), provider());
      return { ok: true };
    }
    return { ok: false, code, message: authErrorMessage(code) };
  }
}

const REDIRECT_KEY = "draftly.redirectPending";

function markRedirectPending(pending: boolean) {
  try {
    if (pending) window.sessionStorage.setItem(REDIRECT_KEY, "1");
    else window.sessionStorage.removeItem(REDIRECT_KEY);
  } catch {
    // Storage unavailable: the sign-in page still completes redirects unconditionally.
  }
}

/**
 * True when this tab started a redirect sign-in that has not been completed. The landing page
 * checks this before calling getRedirectResult, which loads Google's auth iframe: a plain visit
 * to "/" must not contact Google (P01-1, and the CSP's connect-src).
 */
export function redirectPending(): boolean {
  try {
    return window.sessionStorage.getItem(REDIRECT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Complete a redirect sign-in after the page reloads. */
export async function completeRedirectSignIn(): Promise<SignInOutcome> {
  markRedirectPending(false);
  try {
    await getRedirectResult(firebaseAuth());
    return { ok: true };
  } catch (error) {
    const code = codeOf(error);
    return { ok: false, code, message: authErrorMessage(code) };
  }
}

/** Plain messages for auth errors (P02-2, P02-5). Never includes tokens or stack traces. */
export function authErrorMessage(code: string): string {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
    case "auth/user-cancelled":
      return "Sign-in was cancelled. You can try again.";
    case "auth/network-request-failed":
      return "We couldn't reach the sign-in service. Check your connection and try again.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Wait a few minutes, then try again.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact the research team.";
    case "auth/account-exists-with-different-credential":
      return "This email is already linked to another sign-in method. Contact the research team.";
    case "auth/unauthorized-domain":
    case "auth/operation-not-allowed":
      return "Sign-in is not configured for this address. Contact the research team.";
    default:
      return "Sign-in didn't work. Try again; if it keeps failing, contact the research team.";
  }
}
