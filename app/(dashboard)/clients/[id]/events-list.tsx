"use client";

import { useMemo, useState } from "react";

type Ev = {
  id: string;
  createdAt: string | Date;
  success: boolean;
  zipName?: string | null;
  sizeMb?: number | null;
  removed?: number | null;
  message?: string | null;
};

function fmt(d: string | Date) {
  try {
    const date = typeof d === "string" ? new Date(d) : d;
    return date.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "—";
  }
}

const PAGE = 8;

export function EventsList({ events }: { events: Ev[] }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return events;
    return events.filter((e) =>
      `${e.zipName || ""} ${e.message || ""} ${e.success ? "ok" : "falha"}`.toLowerCase().includes(s)
    );
  }, [events, q]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const slice = filtered.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Historico de backups</h2>
      <div className="list-toolbar">
        <input
          placeholder="Pesquisar arquivo ou mensagem..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </div>

      {slice.length === 0 && <p className="muted">Nenhum evento.</p>}

      <div className="stack-gap">
        {slice.map((ev) => (
          <div className="file-row-card" key={ev.id}>
            <div className="row-wrap" style={{ justifyContent: "space-between" }}>
              <span className="muted" style={{ fontSize: 13 }}>
                {fmt(ev.createdAt)}
              </span>
              <span className={`badge ${ev.success ? "ok" : "danger"}`}>
                {ev.success ? "OK" : "Falha"}
              </span>
            </div>
            <div className="file-name" style={{ marginTop: 8 }}>
              {ev.zipName || "—"}
            </div>
            <div className="row-wrap muted" style={{ fontSize: 13, marginTop: 6 }}>
              <span>{ev.sizeMb != null ? `${ev.sizeMb.toFixed(1)} MB` : "—"}</span>
              {ev.removed != null && <span>Removidos: {ev.removed}</span>}
            </div>
            {ev.message && (
              <div className="muted text-clamp" style={{ fontSize: 12, marginTop: 6 }}>
                {ev.message}
              </div>
            )}
          </div>
        ))}
      </div>

      {filtered.length > PAGE && (
        <div className="pager">
          <button type="button" className="secondary" disabled={page <= 0} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>
          <span>
            {page + 1}/{totalPages}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => p + 1)}
          >
            Proximo
          </button>
        </div>
      )}
    </div>
  );
}
