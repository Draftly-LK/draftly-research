// Collapsible navigation sidebar for every signed-in page (UI_UX_SPECIFICATION.md 6.3). Navy panel,
// expanded 248 px, collapsed 64 px, a drawer below 1024 px. Brand and the collapse button share
// one row aligned with the 56 px top header. The preference is a UI setting kept in localStorage;
// no review content is ever stored there.
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  Database,
  FileDown,
  History,
  LayoutDashboard,
  LogOut,
  ScrollText,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { createContext, use, useCallback, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import logoMarkWhite from "@/assets/brand-mark-white.png";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";

export const SIDEBAR_EXPANDED_PX = 248;
export const SIDEBAR_COLLAPSED_PX = 64;
const STORAGE_KEY = "draftly.sidebar";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Admin sections keep the chosen dataset when moving between them. */
  keepDataset?: boolean;
}

const REVIEW_ITEMS: NavItem[] = [
  { to: "/review", label: "Reviews", icon: ClipboardList },
  { to: "/history", label: "History", icon: History },
  { to: "/guide", label: "Guide", icon: BookOpen },
];

const ADMIN_ITEMS: NavItem[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true, keepDataset: true },
  { to: "/admin/reviewers", label: "Reviewers", icon: Users, keepDataset: true },
  { to: "/admin/assignments", label: "Assignments", icon: ScrollText, keepDataset: true },
  { to: "/admin/datasets", label: "Datasets", icon: Database, keepDataset: true },
  { to: "/admin/audit", label: "Audit history", icon: History, keepDataset: true },
  { to: "/admin/exports", label: "Exports", icon: FileDown, keepDataset: true },
];

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/** Expanded or collapsed, remembered on this device. */
export function useSidebarPreference(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = useCallback(() => {
    setCollapsed((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "collapsed" : "expanded");
      } catch {
        // Storage unavailable (private mode): the choice lasts for this page only.
      }
      return next;
    });
  }, []);
  return [collapsed, toggle];
}

/** Width the sidebar takes from the viewport (0 when it is a drawer), for layouts that use media queries. */
export const SidebarInsetContext = createContext(0);
export function useSidebarInset(): number {
  return use(SidebarInsetContext);
}

export interface SidebarAccount {
  reviewerId: string | null;
  email: string;
  isAdmin: boolean;
  onAccount: () => void;
  onSignOut: () => void;
}

function NavGroup({
  title,
  items,
  collapsed,
  onPick,
}: {
  title: string;
  items: NavItem[];
  collapsed: boolean;
  onPick?: () => void;
}) {
  const { search } = useLocation();
  const dataset = new URLSearchParams(search).get("dataset");
  const suffix = dataset ? `?dataset=${encodeURIComponent(dataset)}` : "";
  return (
    <div className="flex flex-col gap-1">
      <p
        className={cn(
          "px-3 pb-1 text-xs font-semibold tracking-wide text-on-dark-muted uppercase",
          collapsed && "sr-only",
        )}
      >
        {title}
      </p>
      <ul className="flex flex-col gap-1">
        {items.map(({ to, label, icon: Icon, end, keepDataset }) => (
          <li key={to} className="group/item relative">
            <NavLink
              to={keepDataset ? `${to}${suffix}` : to}
              end={end}
              onClick={onPick}
              aria-label={collapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  "flex min-h-10 items-center gap-3 rounded-control px-3 text-sm font-medium text-on-dark-muted hover:bg-white/10 hover:text-on-dark pointer-coarse:min-h-11",
                  collapsed && "justify-center px-0",
                  isActive && "bg-selected-bg text-ink hover:bg-selected-bg hover:text-ink",
                )
              }
            >
              <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.5} />
              <span className={cn("truncate", collapsed && "sr-only")}>{label}</span>
            </NavLink>
            {collapsed ? (
              // Visual tooltip only: the link's accessible name already carries the label.
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-ui bg-navy-950 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-on-dark opacity-0 shadow-popover transition-opacity group-focus-within/item:opacity-100 group-hover/item:opacity-100 motion-reduce:transition-none"
              >
                {label}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Avatar text: the pseudonym itself (R01, A01), else the first two letters of the email. */
function initials(reviewerId: string | null, email: string): string {
  if (reviewerId && reviewerId.length <= 3) return reviewerId.toUpperCase();
  return (reviewerId ?? email).slice(0, 2).toUpperCase();
}

function AccountMenu({
  account,
  collapsed,
  container,
}: {
  account: SidebarAccount;
  collapsed: boolean;
  container?: HTMLElement | null;
}) {
  const { reviewerId, email, isAdmin } = account;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-3 rounded-control p-2 text-left text-on-dark hover:bg-white/10",
          collapsed && "justify-center",
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-selected-bg text-xs font-semibold text-ink"
        >
          {initials(reviewerId, email)}
        </span>
        <span className={cn("min-w-0 flex-1", collapsed && "sr-only")}>
          <span className="block truncate text-sm font-semibold">{reviewerId ?? "Account"}</span>
          <span className="block truncate text-xs text-on-dark-muted">{isAdmin ? "Administrator" : "Reviewer"}</span>
        </span>
        <span className="sr-only">account menu</span>
        {collapsed ? null : (
          <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-on-dark-muted" strokeWidth={1.5} />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={collapsed ? "right" : "top"}
        align={collapsed ? "end" : "start"}
        sideOffset={8}
        container={container}
      >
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
        <DropdownMenuItem onSelect={account.onAccount}>
          <UserRound aria-hidden="true" strokeWidth={1.5} />
          Account
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={account.onSignOut}>
          <LogOut aria-hidden="true" strokeWidth={1.5} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Brand({ collapsed, home }: { collapsed: boolean; home: string }) {
  return (
    <Link
      to={home}
      aria-label="Draftly Research home"
      className={cn("flex min-w-0 items-center gap-2.5 rounded-ui", collapsed && "justify-center")}
    >
      <img src={logoMarkWhite} alt="" aria-hidden="true" className="size-8 shrink-0 object-contain" />
      <span className={cn("min-w-0 leading-tight", collapsed && "sr-only")}>
        <span className="block font-display text-lg font-semibold text-on-dark">Draftly</span>{" "}
        <span className="block text-xs font-medium text-on-dark-muted">Research</span>
      </span>
    </Link>
  );
}

/** The navigation itself: shared by the desktop sidebar and the mobile drawer. */
export function SidebarNav({
  account,
  collapsed,
  onPick,
}: {
  account: SidebarAccount;
  collapsed: boolean;
  onPick?: () => void;
}) {
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-x-visible px-3 py-4">
      <NavGroup title="Workspace" items={REVIEW_ITEMS} collapsed={collapsed} onPick={onPick} />
      {account.isAdmin ? (
        <NavGroup title="Administration" items={ADMIN_ITEMS} collapsed={collapsed} onPick={onPick} />
      ) : null}
    </nav>
  );
}

/** Desktop sidebar (1024 px and wider). */
export function Sidebar({
  account,
  collapsed,
  onToggle,
}: {
  account: SidebarAccount;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const home = account.isAdmin ? "/admin" : "/review";
  return (
    <aside
      data-surface="inverse"
      data-no-print
      data-collapsed={collapsed ? "true" : "false"}
      style={{ width: collapsed ? SIDEBAR_COLLAPSED_PX : SIDEBAR_EXPANDED_PX }}
      className="sticky top-0 z-30 flex h-dvh shrink-0 flex-col bg-linear-to-b from-navy-800 via-navy-900 to-navy-950 shadow-sidebar transition-[width] duration-200 ease-out motion-reduce:transition-none"
    >
      {/* Brand row: same height as the top header, logo and toggle on one line. */}
      <div
        className={cn(
          "relative flex h-14 shrink-0 items-center border-b border-border-on-dark",
          collapsed ? "justify-center px-2" : "justify-between gap-2 pr-3 pl-4",
        )}
      >
        <Brand collapsed={collapsed} home={home} />
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full",
            collapsed
              ? // On the sidebar edge, half over the white header: a white button with a border reads on both.
                "absolute top-1/2 -right-3.5 z-40 -translate-y-1/2 border border-border-strong bg-surface text-ink shadow-popover hover:bg-hover-bg"
              : "bg-white/10 text-on-dark hover:bg-white/20",
          )}
        >
          {collapsed ? (
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2} />
          ) : (
            <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2} />
          )}
        </button>
      </div>
      <SidebarNav account={account} collapsed={collapsed} />
      <div className="shrink-0 border-t border-border-on-dark p-3">
        <AccountMenu account={account} collapsed={collapsed} />
      </div>
    </aside>
  );
}

/** Drawer contents below 1024 px: always expanded. */
export function DrawerNav({ account, onPick }: { account: SidebarAccount; onPick: () => void }) {
  // The account menu renders inside the drawer: the modal <dialog> makes everything outside it inert.
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);
  return (
    <>
      {/* Fills the drawer below its title bar, with the account menu at the bottom as on desktop. */}
      <div data-surface="inverse" className="-mx-5 -my-4 flex min-h-[calc(100dvh-4.25rem)] flex-col bg-navy-900">
        <SidebarNav account={account} collapsed={false} onPick={onPick} />
        <div className="border-t border-border-on-dark p-3">
          <AccountMenu account={account} collapsed={false} container={menuHost} />
        </div>
      </div>
      <div ref={setMenuHost} />
    </>
  );
}
