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
        <Link href="/dashboard">Monitoramento</Link>
        <Link href="/licenses">Licencas</Link>
        <Link href="/clients">Clientes</Link>
        <form action="/api/auth/logout" method="post" style={{ marginLeft: 8 }}>
          <LogoutButton />
        </form>
      </nav>
      <div className="container">{children}</div>
    </div>
  );
}

function LogoutButton() {
  return (
    <button
      className="secondary"
      formAction={async () => {
        "use server";
        const { destroySession } = await import("@/lib/auth");
        await destroySession();
        const { redirect } = await import("next/navigation");
        redirect("/login");
      }}
      type="submit"
    >
      Sair
    </button>
  );
}
