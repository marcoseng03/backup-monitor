"use client";

import { useEffect, useState } from "react";

type License = {
  id: string;
  publicId: string;
  licenseKey: string;
  customerName: string;
  customerEmail?: string | null;
  status: string;
  days: number;
  expiresAt: string;
  maxMachines: number;
  activations: { machineId: string; machineName?: string | null; active: boolean }[];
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
    } finally {
      setLoading(false);
    }
  }

  async function revoke(id: string) {
    if (!confirm("Revogar esta licenca? O cliente nao podera usa-la online.")) return;
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke" }),
    });
    await load();
  }

  async function releaseMachine(id: string, machineId: string) {
    await fetch(`/api/licenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deactivate_machine", machineId }),
    });
    await load();
  }

  return (
    <div>
      <h1>Licencas</h1>
      <p className="muted">
        Gere chaves, veja quem esta usando e revogue quando necessario. Cada licenca so pode ser usada em{" "}
        <strong>1 computador</strong> (padrao).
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
              onClick={() => navigator.clipboard.writeText(generatedKey)}
            >
              Copiar chave
            </button>
          </div>
        )}
        <form onSubmit={generate} className="grid grid-2">
          <div className="form-row">
            <label>Nome do cliente *</label>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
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
        <h2 style={{ marginTop: 0 }}>Emitidas</h2>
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
                  <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12 }} className="muted">
                    {(lic.activations || []).map((a) => (
                      <li key={a.machineId}>
                        {a.machineName || a.machineId.slice(0, 12)}
                        <button
                          type="button"
                          className="secondary"
                          style={{ marginLeft: 8, padding: "2px 8px", fontSize: 11 }}
                          onClick={() => releaseMachine(lic.id, a.machineId)}
                        >
                          Liberar
                        </button>
                      </li>
                    ))}
                  </ul>
                </td>
                <td>
                  <button type="button" className="danger" onClick={() => revoke(lic.id)}>
                    Revogar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
