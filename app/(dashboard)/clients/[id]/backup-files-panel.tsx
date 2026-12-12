"use client";

import { useState } from "react";

type FileRow = { name: string; sizeMb?: number | null; mtime?: string | null };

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
    });
  } catch {
    return "—";
  }
}

export function BackupFilesPanel({
  files,
  count,
}: {
  files: FileRow[];
  count?: number | null;
}) {
  const [open, setOpen] = useState(false);
  const sorted = [...files].sort((a, b) => {
    const ta = a.mtime ? new Date(a.mtime).getTime() : 0;
    const tb = b.mtime ? new Date(b.mtime).getTime() : 0;
    return tb - ta;
  });
  const newest = sorted[0];
  const totalSize = sorted.reduce((a, f) => a + (f.sizeMb || 0), 0);

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Arquivos de backup no destino</h2>
        <span className="badge muted">{count ?? files.length} arquivo(s)</span>
        {totalSize > 0 && <span className="badge muted">~{totalSize.toFixed(1)} MB total</span>}
        {newest && (
          <span className="muted" style={{ fontSize: 13 }}>
            Mais recente: <strong>{newest.name}</strong> · {fmt(newest.mtime)}
            {newest.sizeMb != null ? ` · ${newest.sizeMb.toFixed(1)} MB` : ""}
          </span>
        )}
        <button type="button" className="secondary" style={{ marginLeft: "auto" }} onClick={() => setOpen((v) => !v)}>
          {open ? "Ocultar lista" : "Ver informacoes dos backups"}
        </button>
      </div>

      {open && (
        <table style={{ marginTop: 14 }}>
          <thead>
            <tr>
              <th>Arquivo</th>
              <th>Data</th>
              <th>Tamanho</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  Lista ainda nao enviada pelo agente. Execute um backup com o app atualizado.
                </td>
              </tr>
            )}
            {sorted.map((f, i) => (
              <tr key={f.name + i}>
                <td className="mono">{f.name}</td>
                <td>{fmt(f.mtime)}</td>
                <td>{f.sizeMb != null ? `${f.sizeMb.toFixed(1)} MB` : "—"}</td>
                <td>{i === 0 ? <span className="badge ok">mais recente</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
