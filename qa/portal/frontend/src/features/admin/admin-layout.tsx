// AdminShell (DESIGN_SYSTEM.md 6.3, 7.3): navy sidebar, 244px wide from 1024px, a drawer below.
// Sits inside the signed-in shell, so the top bar (Reviews, History, Guide, Admin) stays the same.
import {
  ClipboardList,
  Database,
  FileDown,
  History,
  LayoutDashboard,
  Menu,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { AdminBackendProvider } from "@/app/admin/admin-backend-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { useMediaQuery } from "@/lib/use-media-query";

const SECTIONS: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/reviewers", label: "Reviewers", icon: Users },
  { to: "/admin/assignments", label: "Assignments", icon: ClipboardList },
  { to: "/admin/datasets", label: "Datasets", icon: Database },
  { to: "/admin/audit", label: "Audit history", icon: History },
  { to: "/admin/exports", label: "Exports", icon: FileDown },
];

function SectionNav({ onPick }: { onPick?: () => void }) {
  const { search } = useLocation();
  // Keep the chosen dataset when moving between sections.
  const dataset = new URLSearchParams(search).get("dataset");
  const suffix = dataset ? `?dataset=${encodeURIComponent(dataset)}` : "";
  return (
    <nav aria-label="Administration" className="flex flex-col gap-1 p-3">
      {SECTIONS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={`${to}${suffix}`}
          end={end}
          onClick={onPick}
          className={({ isActive }) =>
            cn(
              "flex min-h-10 items-center gap-3 rounded-control border-l-2 border-transparent px-3 text-sm font-medium text-on-dark-muted hover:bg-white/10 hover:text-on-dark pointer-coarse:min-h-11",
              isActive && "border-gold bg-white/10 text-on-dark",
            )
          }
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AdminLayout() {
  const wide = useMediaQuery("(min-width: 1024px)");
  const [open, setOpen] = useState(false);
  return (
    <AdminBackendProvider>
      <div className="flex min-h-[calc(100dvh-3.5rem)]">
        {wide ? (
          <aside
            data-surface="inverse"
            className="w-[244px] shrink-0 bg-linear-to-br from-navy-800 via-navy-900 to-navy-950 shadow-sidebar"
          >
            <p className="px-6 pt-6 pb-2 text-xs font-semibold tracking-wide text-on-dark-muted uppercase">
              Administration
            </p>
            <SectionNav />
          </aside>
        ) : null}
        <div className="min-w-0 flex-1">
          {!wide ? (
            <div className="border-b border-border bg-surface px-4 py-2">
              <Button size="sm" onClick={() => setOpen(true)}>
                <Menu aria-hidden="true" className="size-4" strokeWidth={1.5} />
                Administration menu
              </Button>
            </div>
          ) : null}
          <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
            <Outlet />
          </div>
        </div>
      </div>
      {!wide ? (
        <Dialog open={open} onClose={() => setOpen(false)} title="Administration" side="left">
          <div data-surface="inverse" className="-mx-5 -my-4 min-h-full bg-navy-900">
            <SectionNav onPick={() => setOpen(false)} />
          </div>
        </Dialog>
      ) : null}
    </AdminBackendProvider>
  );
}
