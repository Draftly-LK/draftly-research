// P01 Landing (UI_UX_SPECIFICATION.md): public, no Firestore access (P01-1).
// Sign-in is built in Phase 05; this foundation build shows it as unavailable.
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

const steps = [
  { title: "Sign in", body: "Use the Google account the research team invited." },
  { title: "Approval", body: "The research team approves each reviewer. Signing in does not grant access by itself." },
  {
    title: "Review",
    body: "Read each assigned question, its proposed answer and the cited statutes, then record your assessment.",
  },
];

export function LandingPage() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 sm:py-16">
      <section aria-labelledby="landing-title" className="max-w-3xl">
        <h1 id="landing-title" className="font-display text-3xl font-semibold text-ink">
          Expert review of statutory answers
        </h1>
        <p className="mt-4 max-w-[var(--reading-measure)] text-base text-muted-ink">
          A research study by the Draftly team. Invited lawyers review proposed answers to Sri Lankan statutory
          questions and the provisions cited for them.
        </p>
        <div className="mt-8 flex flex-col items-start gap-2">
          <Button variant="primary" disabled aria-describedby="signin-note">
            <LogIn aria-hidden="true" strokeWidth={1.5} />
            Sign in with Google
          </Button>
          <p id="signin-note" className="text-compact text-muted-ink">
            Sign-in is not available in this development build (Phase 05).
          </p>
        </div>
      </section>

      <div className="mt-14 grid gap-6 md:grid-cols-3">
        <section aria-labelledby="how-title" className="rounded-card border border-border bg-surface p-6">
          <h2 id="how-title" className="text-lg font-semibold text-ink">
            How it works
          </h2>
          <ol className="mt-3 space-y-3 text-sm text-muted-ink">
            {steps.map((step, i) => (
              <li key={step.title}>
                <span className="font-medium text-ink">
                  {i + 1}. {step.title}.
                </span>{" "}
                {step.body}
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="who-title" className="rounded-card border border-border bg-surface p-6">
          <h2 id="who-title" className="text-lg font-semibold text-ink">
            Who can take part
          </h2>
          <p className="mt-3 text-sm text-muted-ink">
            Lawyers invited and approved by the research team. If you were not invited, please contact the team before
            signing in.
          </p>
        </section>
        <section aria-labelledby="data-title" className="rounded-card border border-border bg-surface p-6">
          <h2 id="data-title" className="text-lg font-semibold text-ink">
            Your data
          </h2>
          <p className="mt-3 text-sm text-muted-ink">
            The privacy notice (what is stored, who can see it and for how long) is being prepared by the research lead
            and will be published before any reviewer signs in.
          </p>
        </section>
      </div>

      <p className="mt-10 max-w-3xl border-l-2 border-border-control pl-4 text-sm text-muted-ink">
        This portal records expert assessments for research. It does not give legal advice and does not decide whether a
        legal claim is correct.
      </p>
    </div>
  );
}
