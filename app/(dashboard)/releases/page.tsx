"use client";

import { useEffect, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

type Artifact = { name: string; path: string; sizeMb: number };

export default function ReleasesPage() {
  const [version, setVersion] = useState("1.2.0");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [mandatory, setMandatory] = useState(false);
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(false);
  const [autoUpdateHour, setAutoUpdateHour] = useState("4");
  const [autoUpdateMinute, setAutoUpdateMinute] = useState("0");
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [suggested, setSuggested] = useState<string[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [selected, setSelected] = useState("");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await fetch("/api/releases", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setVersion(d.version || "1.2.0");
      setDownloadUrl(d.downloadUrl || "");
      setNotes(d.notes || "");
      setMandatory(!!d.mandatory);
      setAutoUpdateEnabled(!!d.autoUpdateEnabled);
      setAutoUpdateHour(String(d.autoUpdateHour ?? 4));
      setAutoUpdateMinute(String(d.autoUpdateMinute ?? 0));
      setArtifacts(d.artifacts || []);
      setSuggested(d.suggestedUrls || []);
    }
    const c = await fetch("/api/clients", { cache: "no-store" });
    if (c.ok) {
      const d = await c.json();
      setClients(d.clients || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/releases", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version,
          downloadUrl,
          notes,
          mandatory,
          autoUpdateEnabled,
          autoUpdateHour: Number(autoUpdateHour),
          autoUpdateMinute: Number(autoUpdateMinute),
        }),
      });
      const data = await res.json();
      setModal({
        title: res.ok ? "Publicado" : "Erro",
        message: res.ok
          ? "Release salva. Clientes online recebem no heartbeat."
          : data.error || "Falha",
      });
    } finally {
      setBusy(false);
    }
  }

  async function push(all: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/releases/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(all ? { all: true } : { clientId: selected }),
      });
      const data = await res.json();
      setModal({
        title: res.ok ? "Enfileirado" : "Erro",
        message: data.message || data.error || "",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1>Atualizacao do desktop</h1>
      <p className="muted">
        Publique pelo <strong>mesmo Git</strong>: coloque o .zip em <code>public/releases/</code>,
        commit e push. Depois escolha o artefato, salve a versao e atualize 1 cliente, todos, ou
        agende.
      </p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>1. Artefatos no deploy</h2>
        {artifacts.length === 0 ? (
          <p className="muted">
            Nenhum pacote ainda. Ex.: <code>public/releases/BackupSystem-1.3.0.zip</code>
          </p>
        ) : (
          artifacts.map((a, i) => (
            <div className="entity-card" key={a.name}>
              <div className="title-row">
                <strong style={{ overflowWrap: "anywhere" }}>{a.name}</strong>
                <span className="badge muted">{a.sizeMb} MB</span>
              </div>
              <p className="muted" style={{ fontSize: 12, overflowWrap: "anywhere" }}>
                {suggested[i] || a.path}
              </p>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDownloadUrl(suggested[i] || a.path);
                  const m = a.name.match(/(\d+\.\d+\.\d+)/);
                  if (m) setVersion(m[1]);
                }}
              >
                Usar este pacote
              </button>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>2. Publicar versao</h2>
        <div className="form-row">
          <label>Versao</label>
          <input value={version} onChange={(e) => setVersion(e.target.value)} />
        </div>
        <div className="form-row">
          <label>URL</label>
          <input value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} />
        </div>
        <div className="form-row">
          <label>Notas</label>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <label>
          <input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />{" "}
          Obrigatoria
        </label>
        <div style={{ marginTop: 12 }}>
          <button type="button" onClick={save} disabled={busy}>
            Salvar release
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>3. Atualizar agora</h2>
        <div className="form-row">
          <label>Cliente</label>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">—</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName} {c.online ? "(online)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="entity-actions">
          <button type="button" onClick={() => push(false)} disabled={!selected || busy}>
            Este cliente
          </button>
          <button type="button" className="secondary" onClick={() => push(true)} disabled={busy}>
            Todos os clientes
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>4. Agendar (diario)</h2>
        <label>
          <input
            type="checkbox"
            checked={autoUpdateEnabled}
            onChange={(e) => setAutoUpdateEnabled(e.target.checked)}
          />{" "}
          Auto-enfileirar update em todos no horario
        </label>
        <div className="row-wrap" style={{ marginTop: 10 }}>
          <input style={{ width: 70 }} value={autoUpdateHour} onChange={(e) => setAutoUpdateHour(e.target.value)} />
          <span>:</span>
          <input
            style={{ width: 70 }}
            value={autoUpdateMinute}
            onChange={(e) => setAutoUpdateMinute(e.target.value)}
          />
          <span className="muted">Brasilia</span>
        </div>
        <button type="button" className="secondary" style={{ marginTop: 10 }} onClick={save} disabled={busy}>
          Salvar agendamento
        </button>
      </div>

      {modal && (
        <UiModal open title={modal.title} message={modal.message} onlyOk onClose={() => setModal(null)} />
      )}
    </div>
  );
}
