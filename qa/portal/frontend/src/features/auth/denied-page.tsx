// P04 Access denied (FR-006). Same wording whether a page is restricted or unknown to this user.
import { ShieldX } from "lucide-react";
import { Link } from "react-router";
import { useSession } from "@/app/session/session-provider";
import { AccessLayout } from "@/components/layout/access-layout";
import { buttonClass } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { homeFor } from "@/lib/session/session-store";

export function DeniedPage() {
  const session = useSession();
  const home = session.status === "signed-in" ? homeFor(session) : "/";
  return (
    <AccessLayout>
      <ErrorState
        icon={ShieldX}
        title="You don't have access to this page"
        action={
          <Link to={home} className={buttonClass("secondary")}>
            Go to your home page
          </Link>
        }
      >
        If you think you should have access, contact the research team.
      </ErrorState>
    </AccessLayout>
  );
}
