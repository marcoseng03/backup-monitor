"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type ClientRow = {
  id: string;
  displayName: string;
  machineName?: string | null;
  online: boolean;
  lastSeenAt?: string | null;
  lastBackupAt?: string | null;
  lastBackupOk?: boolean | null;
  diskFreeGb?: number | null;
  diskTotalGb?: number | null;
  diskAlert?: string | null;
  destination?: string | null;
  retention?: number | null;
  backupFilesCount?: number | null;
  sourcesCount: number;
  databasesCount: number;
  license?: { customerName: string; status: string } | null;
};

function fmt(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function MonitorBoard() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [stats, setStats] = useState({ total: 0, online: 0, offline: 0, diskAlerts: 0 });
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (!res.ok) {
        setError("Falha ao carregar clientes");
        return;
      }
      const data = await res.json();
      setClients(data.clients || []);
      setStats(data.stats || { total: 0, online: 0, offline: 0, diskAlerts: 0 });
      setUpdatedAt(
        new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })
      );
      setError("");
    } catch {
      setError("Erro de conexao");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" className="secondary" onClick={() => load()}>
          Atualizar agora
        </button>
        <span className="muted" style={{ fontSize: 13 }}>
          {loading ? "Carregando..." : `Atualizado as ${updatedAt} (auto 10s)`}
        </span>
        {error && <span className="badge danger">{error}</span>}
      </div>

      <div className="grid grid-4" style={{ marginTop: 8 }}>
        <div className="card">
          <div className="muted">Clientes</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.total}</div>
        </div>
        <div className="card">
          <div className="muted">App online</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: "var(--ok)" }}>{stats.online}</div>
        </div>
        <div className="card">
          <div className="muted">App offline</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.offline}</div>
        </div>
        <div className="card">
          <div className="muted">Alerta de disco</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: stats.diskAlerts ? "var(--danger)" : undefined }}>
            {stats.diskAlerts}
          </div>
        </div>
      </div>

      {stats.diskAlerts > 0 && (
        <div className="alert danger">
          Um ou mais clientes com pouco espaco em disco no destino do backup.
        </div>
      )}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Status</th>
              <th>Ultimo backup</th>
              <th>Arquivos / retencao</th>
              <th>Disco livre</th>
              <th>Ultimo sinal</th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nenhum cliente reportou ainda. Configure a URL do painel no app e execute um backup.
                </td>
              </tr>
            )}
            {clients.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/clients/${c.id}`}>
                    <strong>{c.displayName}</strong>
                  </Link>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {c.machineName || "—"}
                    {c.license ? ` · ${c.license.customerName}` : ""}
                  </div>
                </td>
                <td>
                  <span className={`badge ${c.online ? "ok" : "muted"}`}>
                    {c.online ? "App online" : "App offline"}
                  </span>
                </td>
                <td>
                  {c.lastBackupAt ? (
                    <>
                      <span className={`badge ${c.lastBackupOk ? "ok" : "danger"}`}>
                        {c.lastBackupOk ? "OK" : "Falha"}
                      </span>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {fmt(c.lastBackupAt)}
                      </div>
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td>
                  <strong>{c.backupFilesCount ?? "—"}</strong>
                  <span className="muted"> arquivos</span>
                  <div className="muted" style={{ fontSize: 12 }}>
                    retencao: {c.retention ?? "—"}
                  </div>
                </td>
                <td>
                  {c.diskFreeGb != null ? (
                    <span
                      className={
                        c.diskAlert === "critical"
                          ? "badge danger"
                          : c.diskAlert
                            ? "badge warn"
                            : ""
                      }
                    >
                      {c.diskFreeGb.toFixed(1)} GB
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="muted" style={{ fontSize: 13 }}>
                  {fmt(c.lastSeenAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
