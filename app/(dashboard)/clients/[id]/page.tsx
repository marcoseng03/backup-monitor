import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { isOnline, diskAlert } from "@/lib/agent-auth";
import { formatBR } from "@/lib/time";
import { BackupFilesPanel } from "./backup-files-panel";
import { EventsList } from "./events-list";
import { RemoteBackupButton } from "./remote-backup-button";
import { ClientActions } from "./client-actions";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({ params }: { params: { id: string } }) {
  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      license: true,
      events: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!client) notFound();

  const on = isOnline(client.lastSeenAt);
  const alert = diskAlert(client.diskFreeGb, client.diskTotalGb);

  let config: unknown = null;
  try {
    config = client.configJson ? JSON.parse(client.configJson) : null;
  } catch {
    config = null;
  }

  let files: { name: string; sizeMb?: number | null; mtime?: string | null }[] = [];
  try {
    files = client.backupFilesJson ? JSON.parse(client.backupFilesJson) : [];
  } catch {
    files = [];
  }
  const totalSizeMb = files.reduce((acc, f) => acc + (f.sizeMb || 0), 0);
  const filesCount = client.backupFilesCount ?? files.length;

  const events = client.events.map((ev) => ({
    id: ev.id,
    createdAt: ev.createdAt.toISOString(),
    success: ev.success,
    zipName: ev.zipName,
    sizeMb: ev.sizeMb,
    removed: ev.removed,
    message: ev.message,
  }));

  return (
    <div>
      <p>
        <Link href="/clients">← Clientes</Link>
        {" · "}
        <Link href="/dashboard">Monitoramento</Link>
      </p>

      <h1 style={{ overflowWrap: "anywhere" }}>{client.displayName}</h1>
      <p className="muted">
        {on ? "App online" : "App offline"} · Ultimo sinal: {formatBR(client.lastSeenAt)}
        <br />
        Maquina: {client.machineName || "—"}
      </p>

      <div style={{ marginBottom: 14 }}>
        <RemoteBackupButton clientId={client.id} online={on} name={client.displayName} />
      </div>
      <ClientActions clientId={client.id} displayName={client.displayName} />

      {alert && (
        <div className={`alert ${alert === "critical" ? "danger" : "warn"}`}>
          {alert === "critical"
            ? "Disco criticamente baixo (menos de 5 GB livres)."
            : "Espaco em disco baixo no destino do backup."}
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: 8 }}>
        <div className="card" style={{ marginBottom: 0 }}>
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
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">Arquivos no destino</div>
          <div className="stat-value">{filesCount}</div>
          <div className="muted" style={{ fontSize: 13 }}>
            Ret. arq: {(() => {
              try {
                const cfg = client.configJson ? JSON.parse(client.configJson) : null;
                return cfg?.retention_files_days ?? client.retention ?? "—";
              } catch { return client.retention ?? "—"; }
            })()} · Ret. bancos: {(() => {
              try {
                const cfg = client.configJson ? JSON.parse(client.configJson) : null;
                return cfg?.retention_databases_days ?? client.retention ?? "—";
              } catch { return client.retention ?? "—"; }
            })()}
            {totalSizeMb > 0 ? ` · ~${totalSizeMb.toFixed(1)} MB` : ""}
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">Disco livre</div>
          <div className="stat-value">
            {client.diskFreeGb != null ? `${client.diskFreeGb.toFixed(1)} GB` : "—"}
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">Origens / Bancos</div>
          <div className="stat-value">
            {client.sourcesCount} / {client.databasesCount}
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Resumo</h2>
        <p style={{ overflowWrap: "anywhere" }}>
          <strong>Destino:</strong> {client.destination || "—"}
        </p>
        <p>
          <strong>Licenca:</strong>{" "}
          {client.license ? (
            <>
              <span
                className={`badge ${
                  client.license.status === "revoked" || client.license.status === "expired"
                    ? "danger"
                    : "ok"
                }`}
              >
                {client.license.status}
              </span>{" "}
              {client.license.customerName} · expira {formatBR(client.license.expiresAt)}
            </>
          ) : (
            "—"
          )}
        </p>
        <p>
          <strong>Machine ID:</strong> <span className="mono">{client.machineId || "—"}</span>
        </p>
        {client.lastBackupMsg && (
          <p className="muted text-clamp">
            <strong>Msg:</strong> {client.lastBackupMsg}
          </p>
        )}
      </div>

      {config != null && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Configuracao</h2>
          <pre className="mono">{JSON.stringify(config, null, 2)}</pre>
        </div>
      )}

      <BackupFilesPanel files={files} count={filesCount} />
      <EventsList events={events} />
    </div>
  );
}
