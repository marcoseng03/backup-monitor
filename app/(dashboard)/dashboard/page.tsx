import Link from "next/link";
import { prisma } from "@/lib/db";
import { isOnline, diskAlert } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const clients = await prisma.client.findMany({
    orderBy: { lastSeenAt: "desc" },
    include: { license: true },
  });

  const online = clients.filter((c) => isOnline(c.lastSeenAt));
  const offline = clients.filter((c) => !isOnline(c.lastSeenAt));
  const diskProblems = clients.filter((c) => diskAlert(c.diskFreeGb, c.diskTotalGb));

  return (
    <div>
      <h1>Monitoramento</h1>
      <p className="muted">Visao geral dos agentes Backup System em tempo quase real (heartbeat).</p>

      <div className="grid grid-4" style={{ marginTop: 20 }}>
        <div className="card">
          <div className="muted">Clientes</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{clients.length}</div>
        </div>
        <div className="card">
          <div className="muted">Online</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: "var(--ok)" }}>{online.length}</div>
        </div>
        <div className="card">
          <div className="muted">Offline</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: offline.length ? "var(--warn)" : undefined }}>
            {offline.length}
          </div>
        </div>
        <div className="card">
          <div className="muted">Alerta de disco</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: diskProblems.length ? "var(--danger)" : undefined }}>
            {diskProblems.length}
          </div>
        </div>
      </div>

      {diskProblems.length > 0 && (
        <div className="alert danger">
          <strong>Espaco em disco baixo:</strong>{" "}
          {diskProblems.map((c) => c.displayName).join(", ")}
        </div>
      )}

      <div className="card" style={{ marginTop: 8 }}>
        <h2 style={{ marginTop: 0 }}>Clientes</h2>
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Status</th>
              <th>Licenca</th>
              <th>Ultimo backup</th>
              <th>Disco livre</th>
              <th>Ultimo sinal</th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nenhum cliente reportou ainda. Configure a URL do monitor no app.
                </td>
              </tr>
            )}
            {clients.map((c) => {
              const on = isOnline(c.lastSeenAt);
              const alert = diskAlert(c.diskFreeGb, c.diskTotalGb);
              return (
                <tr key={c.id}>
                  <td>
                    <Link href={`/clients/${c.id}`}>{c.displayName}</Link>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {c.machineName || c.machineId || "—"}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${on ? "ok" : "muted"}`}>{on ? "Online" : "Offline"}</span>
                  </td>
                  <td>
                    {c.license ? (
                      <span className={`badge ${c.license.status === "revoked" ? "danger" : "ok"}`}>
                        {c.license.customerName}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {c.lastBackupAt ? (
                      <>
                        <span className={`badge ${c.lastBackupOk ? "ok" : "danger"}`}>
                          {c.lastBackupOk ? "OK" : "Falha"}
                        </span>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {c.lastBackupAt.toLocaleString("pt-BR")}
                        </div>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {c.diskFreeGb != null ? (
                      <span className={alert ? (alert === "critical" ? "badge danger" : "badge warn") : ""}>
                        {c.diskFreeGb.toFixed(1)} GB
                        {c.diskTotalGb != null ? ` / ${c.diskTotalGb.toFixed(0)} GB` : ""}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="muted" style={{ fontSize: 13 }}>
                    {c.lastSeenAt ? c.lastSeenAt.toLocaleString("pt-BR") : "Nunca"}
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
