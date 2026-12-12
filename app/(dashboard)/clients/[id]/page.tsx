import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { isOnline, diskAlert } from "@/lib/agent-auth";
import { formatBR } from "@/lib/time";
import { BackupFilesPanel } from "./backup-files-panel";
import { RemoteBackupButton } from "./remote-backup-button";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({ params }: { params: { id: string } }) {
  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      license: true,
      events: { orderBy: { createdAt: "desc" }, take: 40 },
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

  let files: { name: string; sizeMb?: number | null; mtime?: string | null }[] = [];
  try {
    if (client.backupFilesJson) files = JSON.parse(client.backupFilesJson);
  } catch {
    files = [];
  }
  if ((!files || files.length === 0) && config?.backupFiles) {
    files = config.backupFiles;
  }
  const filesCount =
    client.backupFilesCount ??
    config?.backupFilesCount ??
    (Array.isArray(files) ? files.length : null);

  return (
    <div>
      <p>
        <Link href="/clients">← Clientes</Link>
        {" · "}
        <Link href="/dashboard">Monitoramento</Link>
      </p>
      <h1>{client.displayName}</h1>
      <p className="muted">
        {on ? "App online" : "App offline"} · Ultimo sinal: {formatBR(client.lastSeenAt)} · Maquina:{" "}
        {client.machineName || "—"}
      </p>
      <div style={{ marginBottom: 14 }}>
        <RemoteBackupButton clientId={client.id} online={on} name={client.displayName} />
      </div>

      {alert && (
        <div className={`alert ${alert === "critical" ? "danger" : "warn"}`}>
          {alert === "critical"
            ? "Disco criticamente baixo (menos de 5 GB livres)."
            : "Espaco em disco baixo no destino do backup."}
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: 8 }}>
        <div className="card">
          <div className="muted">Ultimo backup</div>
          <div>
            <span className={`badge ${client.lastBackupOk ? "ok" : client.lastBackupAt ? "danger" : "muted"}`}>
              {client.lastBackupAt ? (client.lastBackupOk ? "OK" : "Falha") : "—"}
            </span>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            {formatBR(client.lastBackupAt)}
          </div>
        </div>
        <div className="card">
          <div className="muted">Arquivos no destino</div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{filesCount ?? "—"}</div>
          <div className="muted" style={{ fontSize: 13 }}>
            Retencao: {client.retention ?? "—"}
          </div>
        </div>
        <div className="card">
          <div className="muted">Disco livre</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            {client.diskFreeGb != null ? `${client.diskFreeGb.toFixed(1)} GB` : "—"}
          </div>
        </div>
        <div className="card">
          <div className="muted">Origens / Bancos</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            {client.sourcesCount} / {client.databasesCount}
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Resumo</h2>
          <p>
            <strong>Destino:</strong> {client.destination || "—"}
          </p>
          <p>
            <strong>Licenca:</strong>{" "}
            {client.license
              ? `${client.license.customerName} (${client.license.status}) — expira ${formatBR(client.license.expiresAt)}`
              : "—"}
          </p>
          <p>
            <strong>Machine ID:</strong> <span className="mono">{client.machineId || "—"}</span>
          </p>
          {client.lastBackupMsg && (
            <p className="muted">
              <strong>Msg:</strong> {client.lastBackupMsg}
            </p>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Configuracao</h2>
          {config ? (
            <pre className="mono" style={{ whiteSpace: "pre-wrap", margin: 0, fontSize: 12 }}>
              {JSON.stringify(config, null, 2)}
            </pre>
          ) : (
            <p className="muted">Sem detalhe ainda.</p>
          )}
        </div>
      </div>

      <BackupFilesPanel files={files} count={filesCount} />

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Historico de backups (eventos)</h2>
        <table>
          <thead>
            <tr>
              <th>Data (Brasil)</th>
              <th>Resultado</th>
              <th>Arquivo</th>
              <th>Tamanho</th>
              <th>Removidos</th>
              <th>Mensagem</th>
            </tr>
          </thead>
          <tbody>
            {client.events.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nenhum evento ainda.
                </td>
              </tr>
            )}
            {client.events.map((ev) => (
              <tr key={ev.id}>
                <td>{formatBR(ev.createdAt)}</td>
                <td>
                  <span className={`badge ${ev.success ? "ok" : "danger"}`}>
                    {ev.success ? "OK" : "Falha"}
                  </span>
                </td>
                <td className="mono">{ev.zipName || "—"}</td>
                <td>{ev.sizeMb != null ? `${ev.sizeMb.toFixed(1)} MB` : "—"}</td>
                <td>{ev.removed ?? "—"}</td>
                <td className="muted">{ev.message || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
