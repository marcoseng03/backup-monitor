"use client";

import { useEffect, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

export default function ReleasesPage() {
  const [version, setVersion] = useState("1.2.0");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [mandatory, setMandatory] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [selected, setSelected] = useState("");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);

  async function load() {
    const r = await fetch("/api/releases", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setVersion(d.version || "1.2.0");
      setDownloadUrl(d.downloadUrl || "");
      setNotes(d.notes || "");
      setMandatory(!!d.mandatory);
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
    const res = await fetch("/api/releases", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version, downloadUrl, notes, mandatory }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Salvo" : "Erro",
      message: res.ok
        ? "Release publicada. Clientes online verao no heartbeat; obrigatoria baixa sozinha."
        : data.error || "Falha",
    });
  }

  async function pushUpdate() {
    if (!selected) {
      setModal({ title: "Selecione", message: "Escolha um cliente online." });
      return;
    }
    if (!downloadUrl) {
      setModal({ title: "URL", message: "Informe a URL do pacote (.zip ou .exe)." });
      return;
    }
    const res = await fetch(`/api/clients/${selected}/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        command: "update_app",
        data: { version, downloadUrl, notes },
      }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Comando enviado" : "Erro",
      message: data.message || data.error || "O app baixara e reiniciara no proximo sinal.",
    });
  }

  return (
    <div>
      <h1>Atualizacao do desktop</h1>
      <p className="muted">
        Publique a versao e a URL de download (zip onedir ou exe). Clientes online recebem no
        heartbeat. Com &quot;obrigatoria&quot;, baixam sozinhos se a versao for maior.
      </p>

      <div className="card">
        <div className="form-row">
          <label>Versao (ex: 1.3.0)</label>
          <input value={version} onChange={(e) => setVersion(e.target.value)} />
        </div>
        <div className="form-row">
          <label>URL de download (.zip recomendado do build onedir)</label>
          <input
            value={downloadUrl}
            onChange={(e) => setDownloadUrl(e.target.value)}
            placeholder="https://.../BackupSystem-1.3.0.zip"
          />
        </div>
        <div className="form-row">
          <label>Notas</label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <label>
          <input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />{" "}
          Atualizacao obrigatoria (baixa automatica se versao maior)
        </label>
        <div style={{ marginTop: 12 }}>
          <button type="button" onClick={save}>
            Publicar release
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Atualizar cliente agora</h2>
        <div className="form-row">
          <label>Cliente</label>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">—</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName} {c.online ? "(online)" : "(offline)"}
              </option>
            ))}
          </select>
        </div>
        <button type="button" onClick={pushUpdate} disabled={!selected}>
          Enviar update_app
        </button>
      </div>

      {modal && (
        <UiModal open title={modal.title} message={modal.message} onlyOk onClose={() => setModal(null)} />
      )}
    </div>
  );
}
