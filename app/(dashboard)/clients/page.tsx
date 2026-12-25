"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UiModal } from "@/app/components/ui-modal";

type ClientRow = {
  id: string;
  displayName: string;
  machineName?: string | null;
  online: boolean;
  destination?: string | null;
  backupFilesCount?: number | null;
  retention?: number | null;
  diskFreeGb?: number | null;
  diskAlert?: string | null;
  sourcesCount: number;
  databasesCount: number;
};

const PAGE_SIZE = 10;

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [q, setQ] = useState("");
  const [visible, setVisible] = useState(10);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{
    title: string;
    message: string;
    onConfirm?: () => void;
  } | null>(null);


  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setClients(data.clients || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  function removeClient(id: string, name: string) {
    setModal({
      title: "Excluir cliente",
      message: `Excluir "${name}" e todo o historico? Nao pode ser desfeito.`,
      onConfirm: async () => {
        const res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setModal({ title: "Erro", message: data.error || "Falha ao excluir" });
          return;
        }
        setModal(null);
        await load();
      },
    });
  }

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = !s
      ? [...clients]
      : clients.filter((c) =>
          `${c.displayName} ${c.machineName || ""} ${c.destination || ""}`.toLowerCase().includes(s)
        );
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "online") cmp = Number(!!(b as any).online) - Number(!!(a as any).online);
      else if (sortBy === "backup") {
        const ta = (a as any).lastBackupAt ? new Date((a as any).lastBackupAt).getTime() : 0;
        const tb = (b as any).lastBackupAt ? new Date((b as any).lastBackupAt).getTime() : 0;
        cmp = ta - tb;
      } else if (sortBy === "seen") {
        const ta = (a as any).lastSeenAt ? new Date((a as any).lastSeenAt).getTime() : 0;
        const tb = (b as any).lastSeenAt ? new Date((b as any).lastSeenAt).getTime() : 0;
        cmp = ta - tb;
      } else {
        cmp = (a.displayName || "").localeCompare(b.displayName || "", "pt-BR");
      }
      return cmp * dir;
    });
    return list;
  }, [clients, q, sortBy, sortDir]);

  useEffect(() => setVisible(10), [q]);
  const slice = filtered.slice(0, visible);
  const hasMore = filtered.length > visible;

  return (
    <div>
      <h1>Clientes</h1>
      <p className="muted">Toque em um cliente para ver configuracao, arquivos e historico.</p>

      <div className="list-toolbar">
        <div className="list-controls">
        <label className="toolbar-field">
          <span>Ordenar</span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="name">Nome</option>
            <option value="online">Online</option>
            <option value="backup">Ultimo backup</option>
            <option value="seen">Ultimo sinal</option>
          </select>
        </label>
        <button type="button" className="secondary" onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}>
          {sortDir === "asc" ? "A → Z" : "Z → A"}
        </button>
      </div>
      <input placeholder="Pesquisar..." value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="secondary" onClick={load}>
          Atualizar
        </button>
      </div>

      {loading && <p className="muted">Carregando...</p>}
      {!loading && slice.length === 0 && <div className="card muted">Nenhum cliente.</div>}

      {slice.map((c) => (
        <div className="entity-card" key={c.id}>
          <div className="title-row">
            <Link href={`/clients/${c.id}`}>
              <strong>{c.displayName}</strong>
            </Link>
            <span className={`badge ${c.online ? "ok" : "muted"}`}>
              {c.online ? "App online" : "App offline"}
            </span>
          </div>
          <div className="entity-meta">
            <div>
              Maquina: <b>{c.machineName || "—"}</b>
            </div>
            <div>
              Arquivos: <b>{c.backupFilesCount ?? "—"}</b> · Retencao: <b>{c.retention ?? "—"}</b>
            </div>
            <div>
              Disco:{" "}
              <b>
                {c.diskFreeGb != null ? (
                  <span className={c.diskAlert ? "badge danger" : ""}>{c.diskFreeGb.toFixed(1)} GB</span>
                ) : (
                  "—"
                )}
              </b>
            </div>
            <div className="truncate">
              Destino: <b>{c.destination || "—"}</b>
            </div>
          </div>
          <div className="entity-actions">
            <Link className="btn" href={`/clients/${c.id}`}>
              Abrir detalhes
            </Link>
            <button type="button" className="danger" onClick={() => removeClient(c.id, c.displayName)}>
              Excluir
            </button>
          </div>
        </div>
      ))}

      {modal && (
        <UiModal
          open={!!modal}
          title={modal.title}
          message={modal.message}
          danger={!!modal.onConfirm}
          onlyOk={!modal.onConfirm}
          confirmLabel={modal.onConfirm ? "Excluir" : "OK"}
          onConfirm={modal.onConfirm}
          onClose={() => setModal(null)}
        />
      )}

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
    </div>
  );
}
