import { redirect } from "next/navigation";
import { getSession, can } from "@/lib/auth";
import Link from "next/link";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const role = (session as { role?: string }).role || "admin";
  const showLicenses = can(role, "licenses");
  const showRemote = can(role, "remote");
  const showUsers = can(role, "users");
  const showAlerts = can(role, "alerts");
  const showView = can(role, "view");

  return (
    <div>
      <nav className="nav">
        <span className="brand">Backup Monitor</span>
        {showView && <Link href="/dashboard">Monitor</Link>}
        {showView && <Link href="/tv">Modo TV</Link>}
        {showLicenses && <Link href="/licenses">Licencas</Link>}
        {showView && <Link href="/clients">Clientes</Link>}
        {showRemote && <Link href="/remote">Remoto</Link>}
        {showAlerts && <Link href="/alerts">Alertas</Link>}
        {showUsers && <Link href="/releases">Atualizacoes</Link>}
        {showUsers && <Link href="/users">Usuarios</Link>}
        <span className="nav-role muted">{role}</span>
        <form
          action={async () => {
            "use server";
            const { destroySession } = await import("@/lib/auth");
            await destroySession();
            const { redirect } = await import("next/navigation");
            redirect("/login");
          }}
        >
          <button type="submit" className="secondary" style={{ padding: "6px 12px" }}>
            Sair
          </button>
        </form>
      </nav>
      <div className="container">{children}</div>
    </div>
  );
}
