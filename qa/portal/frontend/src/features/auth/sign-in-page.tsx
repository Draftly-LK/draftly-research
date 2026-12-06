// P01 Landing and P02 Sign-in (FR-001, FR-002, FR-006): one sign-in panel in the public split
// screen. The landing page (public, no Firestore access, P01-1) never redirects a signed-in user;
// the sign-in page forwards them to their home or the safe `next` path.
import { SignInPanel } from "./sign-in-panel";

export function LandingPage() {
  return <SignInPanel landing />;
}

export function SignInPage() {
  return <SignInPanel />;
}
