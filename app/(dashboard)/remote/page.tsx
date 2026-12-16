"use client";

import { useCallback, useEffect, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

type ClientRow = {
  id: string;
  displayName: string;
  online: boolean;
  destination?: string | null;
  retention?: number | null;
  sourcesCount: number;
  databasesCount: number;
};

export default function RemoteConfigPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [selected, setSelected] = useState("");
  const [destination, setDestination] = useState("");
  const [retentionFiles, setRetentionFiles] = useState("7");
  const [retentionDb, setRetentionDb] = useState("7");
  const [clientName, setClientName] = useState("");
  const [msg, setMsg] = useState("");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/clients", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setClients(data.clients || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const current = clients.find((c) => c.id === selected);

  async function sendConfig() {
    if (!selected) {
      setModal({ title: "Selecione", message: "Escolha um cliente online." });
      return;
    }
    const payload = {
      destination: destination.trim() || undefined,
      retention_files_days: Number(retentionFiles) || 7,
      retention_databases_days: Number(retentionDb) || 7,
      monitor_client_name: clientName.trim() || undefined,
    };
    const res = await fetch(`/api/clients/${selected}/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "apply_config", data: payload }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Config enviada" : "Erro",
      message:
        data.message ||
        data.error ||
        "O app aplicara as alteracoes no proximo heartbeat (~1 min se online).",
    });
  }

  async function sendBackup(type: string) {
    if (!selected) return;
    const res = await fetch(`/api/clients/${selected}/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        command: "run_backup",
        data: { backup_type: type },
      }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Backup solicitado" : "Erro",
      message: data.message || data.error || "",
    });
  }

  return (
    <div>
      <h1>Configuracao remota</h1>
      <p className="muted">
        Selecione um cliente e envie ajustes. O aplicativo desktop aplica no proximo sinal (App online).
      </p>

      <div className="card">
        <div className="form-row">
          <label>Cliente</label>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">— selecione —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName} {c.online ? "(online)" : "(offline)"}
              </option>
            ))}
          </select>
        </div>
        {current && (
          <p className="muted" style={{ fontSize: 13 }}>
            Destino atual: {current.destination || "—"} · origens {current.sourcesCount} · bancos{" "}
            {current.databasesCount}
          </p>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Ajustes</h2>
        <div className="form-row">
          <label>Pasta de destino (caminho no PC do cliente)</label>
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Ex: D:\BACKUPS"
          />
        </div>
        <div className="form-row">
          <label>Nome do cliente no monitor</label>
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} />
        </div>
        <div className="grid grid-2">
          <div className="form-row">
            <label>Retencao arquivos</label>
            <input value={retentionFiles} onChange={(e) => setRetentionFiles(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Retencao bancos</label>
            <input value={retentionDb} onChange={(e) => setRetentionDb(e.target.value)} />
          </div>
        </div>
        <div className="entity-actions">
          <button type="button" onClick={sendConfig} disabled={!selected}>
            Enviar configuracao
          </button>
          <button type="button" className="secondary" onClick={() => sendBackup("files")} disabled={!selected}>
            Backup remoto (arquivos)
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => sendBackup("databases")}
            disabled={!selected}
          >
            Backup remoto (bancos)
          </button>
          <button type="button" onClick={() => sendBackup("all")} disabled={!selected}>
            Backup remoto (completo)
          </button>
        </div>
        {msg && <p className="muted">{msg}</p>}
      </div>

      {modal && (
        <UiModal
          open
          title={modal.title}
          message={modal.message}
          onlyOk
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
