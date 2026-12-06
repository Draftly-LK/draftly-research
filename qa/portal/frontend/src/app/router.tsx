import { createBrowserRouter, type RouteObject } from "react-router";
import { PublicLayout } from "@/components/layout/public-layout";
import { RequireActive, RequireAdmin, RequireAssignment, RequireSession } from "./guards";
import { NotFoundPage } from "./not-found";
import { RouteError } from "./route-error";
import { SignedInShell } from "./signed-in-shell";

/**
 * Route table (UI_UX_SPECIFICATION.md section 2). Guards give the user experience;
 * Firestore Security Rules enforce access whatever the browser does (ADR-011 section 13.2).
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
          {
            path: "sign-in",
            lazy: async () => ({ Component: (await import("@/features/auth/sign-in-page")).SignInPage }),
          },
        ],
      },
      { path: "denied", lazy: async () => ({ Component: (await import("@/features/auth/denied-page")).DeniedPage }) },
      {
        element: <RequireSession />,
        children: [
          {
            path: "access",
            lazy: async () => ({ Component: (await import("@/features/auth/access-page")).AccessPage }),
          },
          {
            element: <RequireActive />,
            children: [
              {
                element: <SignedInShell />,
                children: [
                  {
                    path: "review",
                    lazy: async () => ({
                      Component: (await import("@/features/dashboard/reviewer-home")).ReviewerHome,
                    }),
                  },
                  {
                    element: <RequireAssignment />,
                    children: [
                      {
                        path: "review/:datasetVersion/:questionId",
                        lazy: async () => ({
                          Component: (await import("@/features/annotation/workspace-page")).WorkspacePage,
                        }),
                      },
                    ],
                  },
                  {
                    path: "history",
                    lazy: async () => ({ Component: (await import("@/features/history/history-page")).HistoryPage }),
                  },
                  {
                    path: "guide",
                    lazy: async () => ({ Component: (await import("@/features/guide/guide-page")).GuidePage }),
                  },
                  {
                    path: "account",
                    lazy: async () => ({ Component: (await import("@/features/account/account-page")).AccountPage }),
                  },
                  {
                    element: <RequireAdmin />,
                    children: [
                      {
                        path: "admin",
                        lazy: async () => ({ Component: (await import("@/features/admin/admin-layout")).AdminLayout }),
                        children: [
                          {
                            index: true,
                            lazy: async () => ({
                              Component: (await import("@/features/admin/overview-page")).OverviewPage,
                            }),
                          },
                          {
                            path: "reviewers",
                            lazy: async () => ({
                              Component: (await import("@/features/admin/reviewers-page")).ReviewersPage,
                            }),
                          },
                          {
                            path: "assignments",
                            lazy: async () => ({
                              Component: (await import("@/features/admin/assignments-page")).AssignmentsPage,
                            }),
                          },
                          {
                            path: "datasets",
                            lazy: async () => ({
                              Component: (await import("@/features/admin/datasets-page")).DatasetsPage,
                            }),
                          },
                          {
                            path: "audit",
                            lazy: async () => ({ Component: (await import("@/features/admin/audit-page")).AuditPage }),
                          },
                          {
                            path: "exports",
                            lazy: async () => ({
                              Component: (await import("@/features/admin/exports-page")).ExportsPage,
                            }),
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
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
