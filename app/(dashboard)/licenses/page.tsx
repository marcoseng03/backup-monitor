"use client";

import { useEffect, useState } from "react";

type Activation = {
  machineId: string;
  machineName?: string | null;
  active: boolean;
  activatedAt?: string;
  lastSeenAt?: string;
};

type License = {
  id: string;
  publicId: string;
  licenseKey: string;
  customerName: string;
  customerEmail?: string | null;
  note?: string | null;
  status: string;
  days: number;
  expiresAt: string;
  maxMachines: number;
  createdAt?: string;
  activations: Activation[];
};

export default function LicensesPage() {
  const [licenses, setLicenses] = useState<License[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [days, setDays] = useState("365");
  const [note, setNote] = useState("");
  const [generatedKey, setGeneratedKey] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<License | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editNote, setEditNote] = useState("");
  const [copyMsg, setCopyMsg] = useState("");

  async function load() {
    const res = await fetch("/api/licenses");
    if (res.ok) {
      const data = await res.json();
      setLicenses(data.licenses || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setGeneratedKey("");
    try {
      const res = await fetch("/api/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          days: Number(days),
          note,
          maxMachines: 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao gerar");
        return;
      }
      setGeneratedKey(data.key);
      setCustomerName("");
      setCustomerEmail("");
      setNote("");
      await load();
      if (data.license) openDetails(data.license);
    } finally {
      setLoading(false);
    }
  }

  function openDetails(lic: License) {
    setSelected(lic);
    setEditName(lic.customerName || "");
    setEditEmail(lic.customerEmail || "");
    setEditNote(lic.note || "");
    setCopyMsg("");
  }

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setCopyMsg("Chave copiada!");
      setTimeout(() => setCopyMsg(""), 2500);
    } catch {
      setCopyMsg("Nao foi possivel copiar automaticamente — selecione o texto abaixo.");
    }
  }

  async function revoke(id: string) {
    if (!confirm("Revogar esta licenca? O cliente nao podera usa-la online.")) return;
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke" }),
    });
    setSelected(null);
    await load();
  }

  async function reactivate(id: string) {
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reactivate" }),
    });
    await load();
    const res = await fetch(`/api/licenses/${id}`);
    if (res.ok) {
      const data = await res.json();
      if (data.license) openDetails(data.license);
    }
  }

  async function saveEdit() {
    if (!selected) return;
    const res = await fetch(`/api/licenses/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update",
        customerName: editName,
        customerEmail: editEmail,
        note: editNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Erro ao salvar");
      return;
    }
    await load();
    if (data.license) openDetails(data.license);
    else {
      setSelected({
        ...selected,
        customerName: editName,
        customerEmail: editEmail,
        note: editNote,
      });
    }
    alert("Dados do cliente atualizados.\n\nA chave BS-1... permanece a mesma (nome do cliente ja esta embutido nela desde a geracao).");
  }

  async function removeLicense(id: string) {
    if (!confirm("Excluir esta licenca permanentemente? A chave deixara de existir no painel.")) return;
    await fetch(`/api/licenses/${id}`, { method: "DELETE" });
    setSelected(null);
    await load();
  }

  async function releaseMachine(id: string, machineId: string) {
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deactivate_machine", machineId }),
    });
    await load();
    const res = await fetch(`/api/licenses/${id}`);
    if (res.ok) {
      const data = await res.json();
      if (data.license) openDetails(data.license);
    }
  }

  return (
    <div>
      <h1>Licencas</h1>
      <p className="muted">
        Gere, visualize, copie e edite licencas. A chave <strong>BS-1...</strong> fica salva no banco e ja
        carrega o <strong>nome do cliente</strong> no momento da ativacao no software.
      </p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Gerar nova licenca</h2>
        {error && <div className="alert danger">{error}</div>}
        {generatedKey && (
          <div className="alert ok">
            <div>Chave gerada — copie e envie ao cliente:</div>
            <div className="mono" style={{ marginTop: 8 }}>
              {generatedKey}
            </div>
            <button
              type="button"
              className="secondary"
              style={{ marginTop: 10 }}
              onClick={() => copyKey(generatedKey)}
            >
              Copiar chave
            </button>
          </div>
        )}
        <form onSubmit={generate} className="grid grid-2">
          <div className="form-row">
            <label>Nome do cliente *</label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
              placeholder="Ex: Empresa ABC Ltda"
            />
          </div>
          <div className="form-row">
            <label>E-mail (opcional)</label>
            <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Validade em dias (0 = indeterminado)</label>
            <input value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Observacao</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div>
            <button type="submit" disabled={loading}>
              {loading ? "Gerando..." : "Gerar licenca"}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Licencas emitidas</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Clique em <strong>Ver / editar</strong> para ver a chave completa de novo, copiar e alterar dados.
        </p>
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>ID</th>
              <th>Status</th>
              <th>Expira</th>
              <th>Maquinas</th>
              <th>Acoes</th>
            </tr>
          </thead>
          <tbody>
            {licenses.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nenhuma licenca ainda.
                </td>
              </tr>
            )}
            {licenses.map((lic) => (
              <tr key={lic.id}>
                <td>
                  <strong>{lic.customerName}</strong>
                  {lic.customerEmail && <div className="muted">{lic.customerEmail}</div>}
                </td>
                <td className="mono">{lic.publicId}</td>
                <td>
                  <span
                    className={`badge ${
                      lic.status === "revoked" ? "danger" : lic.status === "active" ? "ok" : "muted"
                    }`}
                  >
                    {lic.status}
                  </span>
                </td>
                <td>{new Date(lic.expiresAt).toLocaleDateString("pt-BR")}</td>
                <td>
                  {lic.activations?.length || 0}/{lic.maxMachines}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button type="button" className="secondary" onClick={() => openDetails(lic)}>
                    Ver / editar
                  </button>{" "}
                  {lic.status !== "revoked" ? (
                    <button type="button" className="danger" onClick={() => revoke(lic.id)}>
                      Revogar
                    </button>
                  ) : (
                    <button type="button" onClick={() => reactivate(lic.id)}>
                      Reativar
                    </button>
                  )}{" "}
                  <button type="button" className="danger" onClick={() => removeLicense(lic.id)}>
                    Excluir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal de detalhes */}
      {selected && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 16,
          }}
          onClick={() => setSelected(null)}
        >
          <div
            className="card"
            style={{ maxWidth: 720, width: "100%", maxHeight: "90vh", overflow: "auto", margin: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginTop: 0 }}>Licenca — {selected.customerName}</h2>
            <p className="muted">
              ID: <span className="mono">{selected.publicId}</span> · Status:{" "}
              <span className={`badge ${selected.status === "revoked" ? "danger" : "ok"}`}>
                {selected.status}
              </span>{" "}
              · Expira: {new Date(selected.expiresAt).toLocaleDateString("pt-BR")}
            </p>

            <div className="form-row">
              <label>Chave completa (armazenada — pode copiar de novo)</label>
              <textarea
                readOnly
                value={selected.licenseKey}
                rows={4}
                className="mono"
                style={{ width: "100%", resize: "vertical" }}
                onFocus={(e) => e.target.select()}
              />
              <button type="button" style={{ marginTop: 8 }} onClick={() => copyKey(selected.licenseKey)}>
                Copiar chave
              </button>
              {copyMsg && <span className="muted" style={{ marginLeft: 10 }}>{copyMsg}</span>}
            </div>

            <div className="alert ok" style={{ fontSize: 13 }}>
              Ao ativar no Backup System, o software le o nome do cliente de dentro da chave
              (campo gerado na emissao). Nao e preciso digitar o cliente de novo no app.
            </div>

            <h3>Editar dados administrativos</h3>
            <div className="form-row">
              <label>Nome do cliente</label>
              <input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="form-row">
              <label>E-mail</label>
              <input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
            </div>
            <div className="form-row">
              <label>Observacao</label>
              <input value={editNote} onChange={(e) => setEditNote(e.target.value)} />
            </div>
            <button type="button" onClick={saveEdit}>
              Salvar alteracoes
            </button>

            <h3 style={{ marginTop: 24 }}>Maquinas ativadas</h3>
            {(selected.activations || []).length === 0 ? (
              <p className="muted">Nenhuma maquina ativou esta chave ainda.</p>
            ) : (
              <ul>
                {(selected.activations || []).map((a) => (
                  <li key={a.machineId} style={{ marginBottom: 8 }}>
                    {a.machineName || a.machineId.slice(0, 16)}…
                    <button
                      type="button"
                      className="secondary"
                      style={{ marginLeft: 8, padding: "2px 8px", fontSize: 12 }}
                      onClick={() => releaseMachine(selected.id, a.machineId)}
                    >
                      Liberar PC
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div style={{ marginTop: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
              {selected.status === "revoked" ? (
                <button type="button" onClick={() => reactivate(selected.id)}>
                  Reativar licenca
                </button>
              ) : (
                <button type="button" className="danger" onClick={() => revoke(selected.id)}>
                  Revogar
                </button>
              )}
              <button type="button" className="danger" onClick={() => removeLicense(selected.id)}>
                Excluir permanentemente
              </button>
              <button type="button" className="secondary" onClick={() => setSelected(null)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
