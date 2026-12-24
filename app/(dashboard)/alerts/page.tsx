"use client";

import { RoleGate } from "@/app/components/role-gate";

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
  const [pushMsg, setPushMsg] = useState("");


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
    return (
    <RoleGate minRole="viewer">
    ) => clearInterval(t);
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

  async function enablePush() {
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setPushMsg("Este navegador nao suporta notificacoes push.");
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushMsg("Permissao negada. Ative nas configuracoes do Chrome/Android.");
        return;
      }
      const info = await fetch("/api/push/subscribe").then((r) => r.json());
      if (!info.configured || !info.publicKey) {
        setPushMsg(
          "Servidor sem chaves VAPID. Configure VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no Vercel."
        );
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: existing.toJSON() }),
        });
        setPushMsg("Notificacoes ja estavam ativas neste dispositivo.");
        return;
      }
      const urlBase64ToUint8Array = (base64String: string) => {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        const raw = window.atob(base64);
        const out = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
        return out;
      };
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(info.publicKey),
      });
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      setPushMsg("Notificacoes ativadas neste aparelho.");
    } catch (e: any) {
      setPushMsg("Falha ao ativar: " + (e?.message || e));
    }
  }

  return (
    <div>
      <h1>Alertas</h1>
      <p className="muted">
        {unread} nao lido(s). Gerados a partir dos heartbeats dos clientes (disco, backup, licenca).
      </p>
      <div className="entity-actions" style={{ marginBottom: 12 }}>
        <button type="button" onClick={enablePush}>
          Ativar notificacoes neste aparelho
        </button>
      </div>
      {pushMsg && <div className="alert ok">{pushMsg}</div>}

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
    </RoleGate>
  );
}
