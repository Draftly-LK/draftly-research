// Signed-in shell (UI_UX_SPECIFICATION.md section 6.3). One layout for reviewer and admin pages:
// a collapsible navy sidebar (a drawer below 1024 px), a 56 px top header with breadcrumbs, and
// the page. The workspace's own breakpoints are offset by the sidebar width (SidebarInsetContext).
import { ChevronRight, Menu } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import logoMarkBlue from "@/assets/brand-mark-blue.png";
import { Dialog } from "@/components/ui/dialog";
import { useMediaQuery } from "@/lib/use-media-query";
import {
  Brand,
  DrawerNav,
  Sidebar,
  SIDEBAR_COLLAPSED_PX,
  SIDEBAR_EXPANDED_PX,
  SidebarInsetContext,
  useSidebarPreference,
  type SidebarAccount,
} from "./sidebar";

export interface AppShellProps {
  reviewerId: string | null;
  email: string;
  isAdmin: boolean;
  /** Resolves false when the user chose to stay (unsaved work, UI_UX 3.4). */
  onSignOut: () => Promise<boolean | void>;
}

const ADMIN_TITLES: Record<string, string> = {
  "": "Overview",
  reviewers: "Reviewers",
  assignments: "Assignments",
  datasets: "Datasets",
  audit: "Audit history",
  exports: "Exports",
};

interface Crumb {
  label: string;
  to?: string;
}

/** Breadcrumbs from the route: section, then page (and the question ID in the workspace). */
export function crumbsFor(pathname: string): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  const [first, second, third] = parts;
  switch (first) {
    case "review":
      return third
        ? [{ label: "Workspace" }, { label: "Reviews", to: "/review" }, { label: decodeURIComponent(third) }]
        : [{ label: "Workspace" }, { label: "Reviews" }];
    case "history":
      return [{ label: "Workspace" }, { label: "History" }];
    case "guide":
      return [{ label: "Workspace" }, { label: "Guide" }];
    case "account":
      return [{ label: "Account" }];
    case "admin":
      return [{ label: "Administration" }, { label: ADMIN_TITLES[second ?? ""] ?? "Overview" }];
    default:
      return [];
  }
}

function Breadcrumbs() {
  const { pathname } = useLocation();
  const crumbs = crumbsFor(pathname);
  if (!crumbs.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              {i > 0 ? <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-ink" /> : null}
              {c.to && !last ? (
                <Link to={c.to} className="truncate rounded-ui text-muted-ink hover:text-ink">
                  {c.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? "page" : undefined}
                  className={last ? "truncate font-medium text-ink" : "truncate text-muted-ink"}
                >
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function AppShell({ reviewerId, email, isAdmin, onSignOut }: AppShellProps) {
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [collapsed, toggle] = useSidebarPreference();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const signOut = async () => {
    if ((await onSignOut()) === false) return;
    navigate("/", { replace: true });
  };
  const account: SidebarAccount = {
    reviewerId,
    email,
    isAdmin,
    onAccount: () => {
      setDrawerOpen(false);
      navigate("/account");
    },
    onSignOut: () => {
      setDrawerOpen(false);
      void signOut();
    },
  };
  const inset = wide ? (collapsed ? SIDEBAR_COLLAPSED_PX : SIDEBAR_EXPANDED_PX) : 0;

  return (
    <SidebarInsetContext value={inset}>
      <div className="flex min-h-screen bg-canvas">
        <a
          href="#main"
          className="sr-only z-50 rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        {wide ? <Sidebar account={account} collapsed={collapsed} onToggle={toggle} /> : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 bg-surface" data-no-print>
            {/* The border sits inside the 3.5rem row, so the header is exactly 3.5rem (pages size to 100dvh - 3.5rem). */}
            <div className="flex h-14 items-center gap-3 border-b border-border px-4 sm:px-6">
              {!wide ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open navigation"
                    aria-haspopup="dialog"
                    aria-expanded={drawerOpen}
                    className="-ml-1 flex size-10 shrink-0 items-center justify-center rounded-control text-ink hover:bg-hover-bg"
                  >
                    <Menu aria-hidden="true" className="size-5" strokeWidth={1.5} />
                  </button>
                  <Link
                    to={isAdmin ? "/admin" : "/review"}
                    aria-label="Draftly Research home"
                    className="flex shrink-0 items-center gap-2 rounded-ui"
                  >
                    <img src={logoMarkBlue} alt="" aria-hidden="true" className="size-7 object-contain" />
                    <span className="font-display text-lg font-semibold text-ink max-[479px]:sr-only">Draftly</span>
                  </Link>
                  <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border-strong max-[479px]:hidden" />
                </>
              ) : null}
              <Breadcrumbs />
            </div>
          </header>
          <main id="main" className="min-w-0 flex-1">
            <Outlet />
          </main>
        </div>
      </div>
      {!wide ? (
        <Dialog
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Navigation"
          side="left"
          brand={<Brand collapsed={false} home={isAdmin ? "/admin" : "/review"} />}
        >
          <DrawerNav account={account} onPick={() => setDrawerOpen(false)} />
        </Dialog>
      ) : null}
    </SidebarInsetContext>
  );
}
