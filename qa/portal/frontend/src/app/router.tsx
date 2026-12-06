import { createBrowserRouter, type RouteObject } from "react-router";
import { PublicLayout } from "@/components/layout/public-layout";
import { NotFoundPage } from "./not-found";
import { RouteError } from "./route-error";

/**
 * Route table (UI_UX_SPECIFICATION.md section 2). Phase 04 has the public landing page
 * and the error pages; protected routes are added with their pages and guards
 * (RequireSession, RequireActive, RequireAdmin) from Phase 05.
 */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          {
            index: true,
            lazy: async () => ({ Component: (await import("@/features/landing/landing-page")).LandingPage }),
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
