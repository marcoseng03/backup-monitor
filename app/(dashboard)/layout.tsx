import { redirect } from "next/navigation";
import { getSession, can } from "@/lib/auth";
import { AppNav } from "@/app/components/app-nav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const role = (session as { role?: string }).role || "admin";
  const flags = {
    showLicenses: can(role, "licenses"),
    showRemote: can(role, "remote"),
    showUsers: can(role, "users"),
    showAlerts: can(role, "alerts"),
    showView: can(role, "view"),
  };

  return (
    <div>
      <AppNav role={role} flags={flags} />
      <div className="container">{children}</div>
    </div>
  );
}
