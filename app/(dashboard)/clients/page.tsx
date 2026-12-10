import Link from "next/link";
import { prisma } from "@/lib/db";
import { isOnline, diskAlert } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const clients = await prisma.client.findMany({
    orderBy: { displayName: "asc" },
    include: { license: true },
  });

  return (
    <div>
      <h1>Clientes</h1>
      <p className="muted">Selecione um cliente para ver configuracao completa e historico.</p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Status</th>
              <th>Destino</th>
              <th>Origens / Bancos</th>
              <th>Disco</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => {
              const on = isOnline(c.lastSeenAt);
              const alert = diskAlert(c.diskFreeGb, c.diskTotalGb);
              return (
                <tr key={c.id}>
                  <td>
                    <Link href={`/clients/${c.id}`}>
                      <strong>{c.displayName}</strong>
                    </Link>
                  </td>
                  <td>
                    <span className={`badge ${on ? "ok" : "muted"}`}>{on ? "Online" : "Offline"}</span>
                  </td>
                  <td className="muted" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {c.destination || "—"}
                  </td>
                  <td>
                    {c.sourcesCount} / {c.databasesCount}
                  </td>
                  <td>
                    {c.diskFreeGb != null ? (
                      <span className={alert === "critical" ? "badge danger" : alert ? "badge warn" : ""}>
                        {c.diskFreeGb.toFixed(1)} GB livre
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
