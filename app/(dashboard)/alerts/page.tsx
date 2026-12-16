"use client";

import { useCallback, useEffect, useState } from "react";

type Alert = {
  id: string;
  clientName?: string | null;
  type: string;
  level: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
};

type Settings = {
  backupFailed: boolean;
  diskLowGb: number;
  diskLowEnabled: boolean;
  licenseDaysBefore: number;
  licenseExpiringEnabled: boolean;
  offlineMinutes: number;
  offlineEnabled: boolean;
  integrityFailed: boolean;
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch("/api/alerts", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAlerts(data.alerts || []);
      setSettings(data.settings);
      setUnread(data.unread || 0);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  async function markAll() {
    await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_read", id: "all" }),
    });
    load();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_settings", settings }),
    });
    load();
  }

  return (
    <div>
      <h1>Alertas</h1>
      <p className="muted">
        {unread} nao lido(s). Gerados a partir dos heartbeats dos clientes (disco, backup, licenca).
      </p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Metricas</h2>
        {settings && (
          <form onSubmit={saveSettings}>
            <label>
              <input
                type="checkbox"
                checked={settings.backupFailed}
                onChange={(e) => setSettings({ ...settings, backupFailed: e.target.checked })}
              />{" "}
              Backup falhou
            </label>
            <br />
            <label>
              <input
                type="checkbox"
                checked={settings.integrityFailed}
                onChange={(e) => setSettings({ ...settings, integrityFailed: e.target.checked })}
              />{" "}
              Backup incompleto/corrompido
            </label>
            <br />
            <label>
              <input
                type="checkbox"
                checked={settings.diskLowEnabled}
                onChange={(e) => setSettings({ ...settings, diskLowEnabled: e.target.checked })}
              />{" "}
              Disco abaixo de{" "}
              <input
                style={{ width: 70, display: "inline-block" }}
                value={settings.diskLowGb}
                onChange={(e) => setSettings({ ...settings, diskLowGb: Number(e.target.value) })}
              />{" "}
              GB
            </label>
            <br />
            <label>
              <input
                type="checkbox"
                checked={settings.licenseExpiringEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, licenseExpiringEnabled: e.target.checked })
                }
              />{" "}
              Licenca vencendo em{" "}
              <input
                style={{ width: 70, display: "inline-block" }}
                value={settings.licenseDaysBefore}
                onChange={(e) =>
                  setSettings({ ...settings, licenseDaysBefore: Number(e.target.value) })
                }
              />{" "}
              dias
            </label>
            <div style={{ marginTop: 12 }}>
              <button type="submit">Salvar metricas</button>
            </div>
          </form>
        )}
      </div>

      <div className="list-toolbar">
        <button type="button" className="secondary" onClick={markAll}>
          Marcar todos como lidos
        </button>
        <button type="button" className="secondary" onClick={load}>
          Atualizar
        </button>
      </div>

      {alerts.length === 0 && <div className="card muted">Nenhum alerta ainda.</div>}
      {alerts.map((a) => (
        <div className="entity-card" key={a.id} style={{ opacity: a.read ? 0.7 : 1 }}>
          <div className="title-row">
            <strong>{a.title}</strong>
            <span className={`badge ${a.level === "critical" ? "danger" : a.level === "warning" ? "warn" : "muted"}`}>
              {a.level}
            </span>
          </div>
          <div className="muted" style={{ fontSize: 13 }}>
            {a.clientName || "—"} · {a.type} ·{" "}
            {new Date(a.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          </div>
          <p style={{ marginBottom: 0, overflowWrap: "anywhere" }}>{a.message}</p>
        </div>
      ))}
    </div>
  );
}
