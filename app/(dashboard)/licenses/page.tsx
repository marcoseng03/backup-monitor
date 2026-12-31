"use client";

import { RoleGate } from "@/app/components/role-gate";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

type Activation = {
  machineId: string;
  machineName?: string | null;
  active: boolean;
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
  activations: Activation[];
};

const PAGE_SIZE = 10;

export default function LicensesPage() {
  const searchParams = useSearchParams();
  const [licenses, setLicenses] = useState<License[]>([]);
  const [bindMachineId, setBindMachineId] = useState("");
  const [bindMachineName, setBindMachineName] = useState("");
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
  const [q, setQ] = useState(() => searchParams.get("q") || "");
  const [visible, setVisible] = useState(10);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [myQuota, setMyQuota] = useState<{
    max: number | null;
    used: number;
    unlimited: boolean;
  } | null>(null);

  async function load() {
    const res = await fetch("/api/licenses");
    if (res.ok) {
      const data = await res.json();
      setLicenses(data.licenses || []);
      if (data.myQuota) setMyQuota(data.myQuota);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const qq = searchParams.get("q");
    if (qq) setQ(qq);
  }, [searchParams]);


  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = !s
      ? [...licenses]
      : licenses.filter((l) =>
          `${l.customerName} ${l.customerEmail || ""} ${l.publicId} ${l.status}`.toLowerCase().includes(s)
        );
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "status") cmp = (a.status || "").localeCompare(b.status || "");
      else if (sortBy === "expires") {
        cmp = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
      } else if (sortBy === "machines") {
        cmp = (a.activations?.length || 0) - (b.activations?.length || 0);
      } else if (sortBy === "created") {
        cmp = 0; // fallback name
        cmp = (a.customerName || "").localeCompare(b.customerName || "", "pt-BR");
      } else {
        cmp = (a.customerName || "").localeCompare(b.customerName || "", "pt-BR", { sensitivity: "base" });
      }
      return cmp * dir;
    });
    return list;
  }, [licenses, q, sortBy, sortDir]);

  useEffect(() => setVisible(10), [q, sortBy, sortDir]);
  const slice = filtered.slice(0, visible);
  const hasMore = filtered.length > visible;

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
      setCopyMsg("Selecione e copie manualmente.");
    }
  }

  async function revoke(id: string) {
    if (!confirm("Revogar esta licenca?")) return;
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
  }

  async function removeLicense(id: string) {
    if (!confirm("Excluir esta licenca permanentemente?")) return;
    await fetch(`/api/licenses/${id}`, { method: "DELETE" });
    setSelected(null);
    await load();
  }

  async function renewLicense(id: string) {
    const raw = prompt("Renovar por quantos dias? (0 = indeterminado)", "365");
    if (raw === null) return;
    const days = Number(raw);
    if (!Number.isFinite(days) || days < 0) {
      alert("Informe um numero valido (0 ou mais).");
      return;
    }
    const res = await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "renew", days }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Falha na renovacao");
      return;
    }
    alert(data.message || "Renovada. Nova chave sera enviada aos apps online.");
    await load();
    if (data.license) openDetails(data.license);
    if (data.key) {
      setGeneratedKey(data.key);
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
      alert(data.error || "Erro");
      return;
    }
    await load();
    if (data.license) openDetails(data.license);
    alert("Dados atualizados.");
  }

  async function bindMachine(id: string) {
    if (!bindMachineId.trim()) {
      alert("Informe o machineId (fingerprint da maquina).");
      return;
    }
    const res = await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bind_machine",
        machineId: bindMachineId.trim(),
        machineName: bindMachineName.trim() || null,
        force: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Falha ao vincular");
      return;
    }
    alert(data.message || "Maquina vinculada");
    setBindMachineId("");
    setBindMachineName("");
    await load();
    // atualiza detalhe aberto
    if (data && id) {
      const refreshed = (await (await fetch("/api/licenses")).json()).licenses?.find((l: License) => l.id === id);
      if (refreshed) setSelected(refreshed);
    }
  }

  async function releaseMachine(id: string, machineId: string) {
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deactivate_machine", machineId }),
    });
    const res = await fetch(`/api/licenses/${id}`);
    if (res.ok) {
      const data = await res.json();
      if (data.license) openDetails(data.license);
    }
    await load();
  }

  return (
    <RoleGate minRole="operator">
    
    <div>
      <h1>Licencas</h1>
      <div className="list-controls">
        <label className="toolbar-field">
          <span>Ordenar</span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="name">Nome do cliente</option>
            <option value="status">Status</option>
            <option value="expires">Validade</option>
            <option value="machines">Maquinas</option>
          </select>
        </label>
        <button type="button" className="secondary" onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}>
          {sortDir === "asc" ? "A → Z" : "Z → A"}
        </button>
      </div>
      {myQuota && (
        <p className="muted">
          Sua cota:{" "}
          {myQuota.unlimited
            ? `ilimitada (ja gerou ${myQuota.used})`
            : myQuota.max === 0
              ? "voce nao pode gerar licencas"
              : `${myQuota.used} / ${myQuota.max} usadas`}
          . O mesmo cliente pode ter varias licencas (varias maquinas/sedes).
        </p>
      )}
      <p className="muted">Gere, visualize, copie, edite ou exclua. A chave BS-1... fica salva no banco.</p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Gerar nova licenca</h2>
        {error && <div className="alert danger">{error}</div>}
        {generatedKey && (
          <div className="alert ok">
            <div>Chave gerada:</div>
            <div className="mono" style={{ marginTop: 8 }}>{generatedKey}</div>
            <button type="button" className="secondary" style={{ marginTop: 10 }} onClick={() => copyKey(generatedKey)}>
              Copiar chave
            </button>
          </div>
        )}
        <form onSubmit={generate}>
          <div className="form-row">
            <label>Nome do cliente *</label>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
          </div>
          <div className="form-row">
            <label>E-mail</label>
            <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Validade (dias, 0 = indeterminado)</label>
            <input value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Observacao</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button type="submit" disabled={loading}>{loading ? "Gerando..." : "Gerar licenca"}</button>
        </form>
      </div>

      <div className="list-toolbar">
        <input placeholder="Pesquisar cliente, e-mail, ID..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <h2>Emitidas ({filtered.length})</h2>
      {slice.length === 0 && <div className="card muted">Nenhuma licenca.</div>}

      {slice.map((lic) => (
        <div className="entity-card" key={lic.id}>
          <div className="title-row">
            <div>
              <strong>{lic.customerName}</strong>
              {lic.customerEmail && <div className="muted" style={{ fontSize: 12 }}>{lic.customerEmail}</div>}
            </div>
            <span className={`badge ${lic.status === "revoked" ? "danger" : lic.status === "active" ? "ok" : "muted"}`}>
              {lic.status}
            </span>
          </div>
          <div className="entity-meta">
            <div>
              ID: <span className="id-chip">{lic.publicId}</span>
            </div>
            <div>
              Expira: <b>{new Date(lic.expiresAt).toLocaleDateString("pt-BR")}</b>
            </div>
            <div>
              Maquinas: <b>{lic.activations?.length || 0}/{lic.maxMachines}</b>
            </div>
          </div>
          <div className="entity-actions">
            <button type="button" className="secondary" onClick={() => openDetails(lic)}>
              Ver / editar
            </button>
            <button type="button" onClick={() => renewLicense(lic.id)}>
              Renovar
            </button>
            {lic.status !== "revoked" ? (
              <button type="button" className="danger" onClick={() => revoke(lic.id)}>Revogar</button>
            ) : (
              <button type="button" onClick={() => reactivate(lic.id)}>Reativar</button>
            )}
            <button type="button" className="danger" onClick={() => removeLicense(lic.id)}>Excluir</button>
          </div>
        </div>
      ))}

      {hasMore && (
        <div className="pager show-more">
          <span className="muted">Mostrando {slice.length} de {filtered.length}</span>
          <button type="button" className="secondary" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            Mostrar mais
          </button>
          <button type="button" className="secondary" onClick={() => setVisible(filtered.length)}>
            Mostrar todos
          </button>
        </div>
      )}

      {selected && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            zIndex: 1000,
            padding: 0,
          }}
          onClick={() => setSelected(null)}
        >
          <div
            className="card"
            style={{
              maxWidth: 720,
              width: "100%",
              maxHeight: "92vh",
              overflow: "auto",
              margin: 0,
              borderRadius: "16px 16px 0 0",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginTop: 0 }}>{selected.customerName}</h2>
            <p className="muted">
              <span className="id-chip">{selected.publicId}</span> · {selected.status} · expira{" "}
              {new Date(selected.expiresAt).toLocaleDateString("pt-BR")}
            </p>

            <div className="form-row">
              <label>Chave completa</label>
              <textarea readOnly value={selected.licenseKey} rows={4} className="mono" onFocus={(e) => e.target.select()} />
              <button type="button" style={{ marginTop: 8 }} onClick={() => copyKey(selected.licenseKey)}>
                Copiar chave
              </button>
              {copyMsg && <span className="muted"> {copyMsg}</span>}
            </div>

            <h3>Editar</h3>
            <div className="form-row">
              <label>Nome</label>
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
            <button type="button" onClick={saveEdit}>Salvar</button>

            <h3>Maquinas</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Contagem = ativacoes ativas (desktop online com a chave). Licencas antigas offline ficam 0/1 ate o app
              enviar heartbeat ou voce vincular manualmente o machineId.
            </p>
            <div className="form-grid two" style={{ marginBottom: 12 }}>
              <div className="form-row">
                <label>machineId (fingerprint)</label>
                <input value={bindMachineId} onChange={(e) => setBindMachineId(e.target.value)} placeholder="ID da maquina" />
              </div>
              <div className="form-row">
                <label>Nome (opcional)</label>
                <input value={bindMachineName} onChange={(e) => setBindMachineName(e.target.value)} placeholder="SUPORTE05" />
              </div>
            </div>
            <button type="button" className="secondary" style={{ marginBottom: 12 }} onClick={() => selected && bindMachine(selected.id)}>
              Vincular maquina (substitui se lotado)
            </button>

            {(selected.activations || []).length === 0 ? (
              <p className="muted">Nenhuma.</p>
            ) : (
              <ul>
                {(selected.activations || []).map((a) => (
                  <li key={a.machineId}>
                    {a.machineName || a.machineId.slice(0, 12)}
                    <button
                      type="button"
                      className="secondary"
                      style={{ marginLeft: 8, padding: "4px 8px", fontSize: 12 }}
                      onClick={() => releaseMachine(selected.id, a.machineId)}
                    >
                      Liberar
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="entity-actions" style={{ marginTop: 16 }}>
              <button type="button" onClick={() => renewLicense(selected.id)}>Renovar online</button>
              {selected.status === "revoked" ? (
                <button type="button" onClick={() => reactivate(selected.id)}>Reativar</button>
              ) : (
                <button type="button" className="danger" onClick={() => revoke(selected.id)}>Revogar online</button>
              )}
              <button type="button" className="danger" onClick={() => removeLicense(selected.id)}>Excluir</button>
              <button type="button" className="secondary" onClick={() => setSelected(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
    </RoleGate>
  );
}
