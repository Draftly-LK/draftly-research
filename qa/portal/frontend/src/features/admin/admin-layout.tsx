// AdminShell (DESIGN_SYSTEM.md 6.3, 7.3). Admin sections are listed in the shared signed-in sidebar
// (components/layout/sidebar.tsx) under "Administration", so this layout only provides the admin
// backend and the page container.
import { Outlet } from "react-router";
import { AdminBackendProvider } from "@/app/admin/admin-backend-provider";

export function AdminLayout() {
  return (
    <AdminBackendProvider>
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
        <Outlet />
      </div>
    </AdminBackendProvider>
  );
}
