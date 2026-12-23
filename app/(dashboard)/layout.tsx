import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Link from "next/link";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div>
      <nav className="nav">
        <span className="brand">Backup Monitor</span>
        <Link href="/dashboard">Monitor</Link>
        <Link href="/licenses">Licencas</Link>
        <Link href="/clients">Clientes</Link>
        <Link href="/remote">Remoto</Link>
        <Link href="/alerts">Alertas</Link>
        <Link href="/releases">Atualizacoes</Link>
        <Link href="/users">Usuarios</Link>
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
