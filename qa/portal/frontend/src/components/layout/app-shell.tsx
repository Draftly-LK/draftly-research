// Signed-in shell (UI_UX_SPECIFICATION.md section 6.3: ReviewerShell). One
// role-aware top bar; admin pages add their own sidebar (features/admin/admin-layout.tsx).
import { ChevronDown, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { Wordmark } from "./wordmark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";

export interface AppShellProps {
  reviewerId: string | null;
  email: string;
  isAdmin: boolean;
  /** Resolves false when the user chose to stay (unsaved work, UI_UX 3.4). */
  onSignOut: () => Promise<boolean | void>;
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-control px-3 py-1.5 text-sm font-medium text-muted-ink hover:bg-hover-bg hover:text-ink",
    isActive && "bg-selected-bg text-ink",
  );

export function AppShell({ reviewerId, email, isAdmin, onSignOut }: AppShellProps) {
  const navigate = useNavigate();
  const signOut = async () => {
    if ((await onSignOut()) === false) return;
    navigate("/", { replace: true });
  };
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="border-b border-border bg-surface" data-no-print>
        <div className="mx-auto flex min-h-14 max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 min-[700px]:h-14 min-[700px]:flex-nowrap min-[700px]:py-0 sm:px-6">
          <Link to={isAdmin ? "/admin" : "/review"} aria-label="Draftly Research home" className="rounded-ui">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 max-[699px]:order-last max-[699px]:w-full">
            <NavLink to="/review" className={navClass}>
              Reviews
            </NavLink>
            <NavLink to="/history" className={navClass}>
              History
            </NavLink>
            <NavLink to="/guide" className={navClass}>
              Guide
            </NavLink>
            {isAdmin ? (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            ) : null}
          </nav>
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border-control bg-surface px-3 text-sm font-medium text-ink hover:bg-hover-bg pointer-coarse:min-h-11">
                <UserRound aria-hidden="true" className="size-4 text-muted-ink" strokeWidth={1.5} />
                <span>{reviewerId ?? "Account"}</span>
                <span className="sr-only">account menu</span>
                <ChevronDown aria-hidden="true" className="size-4 text-muted-ink" strokeWidth={1.5} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  Signed in as <span className="font-medium text-ink">{email}</span>
                  {isAdmin ? (
                    <span className="mt-1 flex items-center gap-1 text-ink">
                      <ShieldCheck aria-hidden="true" className="size-4" strokeWidth={1.5} />
                      Administrator
                    </span>
                  ) : null}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/account")}>
                  <UserRound aria-hidden="true" strokeWidth={1.5} />
                  Account
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void signOut()}>
                  <LogOut aria-hidden="true" strokeWidth={1.5} />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
