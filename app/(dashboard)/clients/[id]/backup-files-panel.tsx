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
      <div className="stack-gap">
        <div className="row-wrap">
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Arquivos no destino</h2>
          <span className="badge muted">{count ?? files.length} arquivo(s)</span>
          {totalSize > 0 && <span className="badge muted">~{totalSize.toFixed(1)} MB</span>}
        </div>

        {newest && (
          <div className="file-highlight">
            <div className="muted" style={{ fontSize: 12 }}>Mais recente</div>
            <div className="file-name">{newest.name}</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {fmt(newest.mtime)}
              {newest.sizeMb != null ? ` · ${newest.sizeMb.toFixed(1)} MB` : ""}
            </div>
          </div>
        )}

        <button type="button" className="secondary" onClick={() => setOpen((v) => !v)}>
          {open ? "Ocultar lista" : "Ver informacoes dos backups"}
        </button>
      </div>

      {open && (
        <div className="stack-gap" style={{ marginTop: 14 }}>
          {sorted.length === 0 && (
            <p className="muted">Lista ainda nao enviada pelo agente.</p>
          )}
          {sorted.map((f, i) => (
            <div className="file-row-card" key={f.name + i}>
              <div className="file-name">{f.name}</div>
              <div className="row-wrap muted" style={{ fontSize: 13, marginTop: 6 }}>
                <span>{fmt(f.mtime)}</span>
                <span>{f.sizeMb != null ? `${f.sizeMb.toFixed(1)} MB` : "—"}</span>
                {i === 0 && <span className="badge ok">mais recente</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
