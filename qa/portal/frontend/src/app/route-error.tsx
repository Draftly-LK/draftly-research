import { isRouteErrorResponse, useRouteError } from "react-router";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

/** Error boundary for every route (P04 "service problem"). Never shows stack traces or review text. */
export function RouteError() {
  const error = useRouteError();
  const code = isRouteErrorResponse(error)
    ? `HTTP ${error.status}`
    : error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : "unexpected-error";
  if (import.meta.env.DEV) console.error(error);
  return (
    <AccessLayout>
      <ErrorState
        title="Something went wrong"
        code={code}
        action={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload the page
          </Button>
        }
      >
        The page could not be shown. Reloading usually fixes this. If it keeps happening, contact the research team and
        quote the reference below.
      </ErrorState>
    </AccessLayout>
  );
}
