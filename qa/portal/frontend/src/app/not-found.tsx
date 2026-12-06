import { Link } from "react-router";
import { buttonClass } from "@/components/ui/button";
import { AccessLayout } from "@/components/layout/access-layout";
import { ErrorState } from "@/components/ui/error-state";
import { FileQuestion } from "lucide-react";

/** P04 not found. Deliberately the same for unknown and unauthorised questions. */
export function NotFoundPage() {
  return (
    <AccessLayout>
      <ErrorState
        icon={FileQuestion}
        title="This page doesn't exist"
        action={
          <Link to="/" className={buttonClass("secondary")}>
            Go to the home page
          </Link>
        }
      >
        Check the address, or start again from the home page.
      </ErrorState>
    </AccessLayout>
  );
}
