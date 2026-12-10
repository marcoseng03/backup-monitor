import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { isOnline, diskAlert } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({ params }: { params: { id: string } }) {
  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      license: true,
      events: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!client) notFound();

  const on = isOnline(client.lastSeenAt);
  const alert = diskAlert(client.diskFreeGb, client.diskTotalGb);
  let config: any = null;
  try {
    config = client.configJson ? JSON.parse(client.configJson) : null;
  } catch {
    config = null;
  }

  return (
    <div>
      <p>
        <Link href="/clients">← Clientes</Link>
      </p>
      <h1>{client.displayName}</h1>
      <p className="muted">
        {on ? "Online" : "Offline"} · Ultimo sinal:{" "}
        {client.lastSeenAt ? client.lastSeenAt.toLocaleString("pt-BR") : "nunca"}
      </p>

      {alert && (
        <div className={`alert ${alert === "critical" ? "danger" : "warn"}`}>
          {alert === "critical"
            ? "Disco criticamente baixo (menos de 5 GB livres). Risco de falha no backup."
            : "Espaco em disco baixo. Recomenda-se liberar espaco ou revisar a retencao."}
        </div>
      )}

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Resumo</h2>
          <p>
            <strong>Maquina:</strong> {client.machineName || "—"}
          </p>
          <p>
            <strong>Machine ID:</strong>{" "}
            <span className="mono">{client.machineId || "—"}</span>
          </p>
          <p>
            <strong>Licenca:</strong>{" "}
            {client.license
              ? `${client.license.customerName} (${client.license.status}) — expira ${client.license.expiresAt.toLocaleDateString("pt-BR")}`
              : "—"}
          </p>
          <p>
            <strong>Destino:</strong> {client.destination || "—"}
          </p>
          <p>
            <strong>Retencao:</strong> {client.retention ?? "—"} copias
          </p>
          <p>
            <strong>Origens / Bancos:</strong> {client.sourcesCount} / {client.databasesCount}
          </p>
          <p>
            <strong>Disco:</strong>{" "}
            {client.diskFreeGb != null
              ? `${client.diskFreeGb.toFixed(1)} GB livres` +
                (client.diskTotalGb != null ? ` de ${client.diskTotalGb.toFixed(0)} GB` : "")
              : "—"}
          </p>
          <p>
            <strong>Caminho disco:</strong> {client.diskPath || "—"}
          </p>
          <p>
            <strong>Ultimo backup:</strong>{" "}
            {client.lastBackupAt
              ? `${client.lastBackupAt.toLocaleString("pt-BR")} (${client.lastBackupOk ? "OK" : "Falha"})`
              : "—"}
          </p>
          {client.lastBackupMsg && <p className="muted">{client.lastBackupMsg}</p>}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Configuracao reportada</h2>
          {config ? (
            <pre className="mono" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
              {JSON.stringify(config, null, 2)}
            </pre>
          ) : (
            <p className="muted">Ainda sem detalhe de configuracao.</p>
          )}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Historico recente de backups</h2>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Resultado</th>
              <th>Arquivo</th>
              <th>Tamanho</th>
              <th>Mensagem</th>
            </tr>
          </thead>
          <tbody>
            {client.events.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  Nenhum evento ainda.
                </td>
              </tr>
            )}
            {client.events.map((ev) => (
              <tr key={ev.id}>
                <td>{ev.createdAt.toLocaleString("pt-BR")}</td>
                <td>
                  <span className={`badge ${ev.success ? "ok" : "danger"}`}>
                    {ev.success ? "OK" : "Falha"}
                  </span>
                </td>
                <td className="mono">{ev.zipName || "—"}</td>
                <td>{ev.sizeMb != null ? `${ev.sizeMb.toFixed(1)} MB` : "—"}</td>
                <td className="muted">{ev.message || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
