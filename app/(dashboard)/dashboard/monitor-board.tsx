"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UiModal } from "@/app/components/ui-modal";

type ClientRow = {
  id: string;
  displayName: string;
  machineName?: string | null;
  online: boolean;
  lastSeenAt?: string | null;
  lastBackupAt?: string | null;
  lastBackupOk?: boolean | null;
  diskFreeGb?: number | null;
  diskTotalGb?: number | null;
  diskAlert?: string | null;
  destination?: string | null;
  retention?: number | null;
  retentionFiles?: number | null;
  retentionDatabases?: number | null;
  trialActive?: boolean;
  trialDaysLeft?: number | null;
  licenseMode?: string | null;

  backupFilesCount?: number | null;
  sourcesCount: number;
  databasesCount: number;
  license?: { customerName: string; status: string; expiresAt?: string; publicId?: string } | null;
  group?: { id: string; name: string; color?: string | null } | null;
};

const PAGE_SIZE = 10;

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

export function MonitorBoard() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [focusFilter, setFocusFilter] = useState<string | null>(null);
  const [focusDetail, setFocusDetail] = useState<string>("");
  const [stats, setStats] = useState({ total: 0, online: 0, offline: 0, diskAlerts: 0 });
  const [updatedAt, setUpdatedAt] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [visible, setVisible] = useState(10);
  /** 0 = so manual | segundos entre polls */
  const [refreshSec, setRefreshSec] = useState<number>(() => {
    if (typeof window === "undefined") return 30;
    const v = Number(localStorage.getItem("monitor_refresh_sec"));
    return Number.isFinite(v) ? v : 30;
  });
  const [sortBy, setSortBy] = useState<string>(() => {
    if (typeof window === "undefined") return "name";
    return localStorage.getItem("monitor_sort_by") || "name";
  });
  const [sortDir, setSortDir] = useState<"asc" | "desc">(() => {
    if (typeof window === "undefined") return "asc";
    return (localStorage.getItem("monitor_sort_dir") as "asc" | "desc") || "asc";
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [modal, setModal] = useState<{
    title: string;
    message: string;
    danger?: boolean;
    onlyOk?: boolean;
    onConfirm?: () => void;
  } | null>(null);


  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (!res.ok) {
        setError("Falha ao carregar");
        return;
      }
      const data = await res.json();
      setClients(data.clients || []);
      setStats(data.stats || { total: 0, online: 0, offline: 0, diskAlerts: 0 });
      setUpdatedAt(new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" }));
      setError("");
    } catch {
      setError("Erro de conexao");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    try {
      localStorage.setItem("monitor_refresh_sec", String(refreshSec));
      localStorage.setItem("monitor_sort_by", sortBy);
      localStorage.setItem("monitor_sort_dir", sortDir);
    } catch {}
  }, [refreshSec, sortBy, sortDir]);

  useEffect(() => {
    if (!refreshSec || refreshSec <= 0) return;
    const t = setInterval(load, refreshSec * 1000);
    return () => clearInterval(t);
  }, [load, refreshSec]);


  const matchesFocus = (c: ClientRow, f: string | null) => {
    if (!f) return true;
    if (f === "online") return !!c.online;
    if (f === "offline") return !c.online;
    if (f === "ok") return c.lastBackupOk === true;
    if (f === "fail") return c.lastBackupOk === false;
    if (f === "nodata") return c.lastBackupOk == null;
    if (f === "trial") return !!c.trialActive;
    if (f === "licensed") return c.licenseMode === "licensed";
    if (f === "disk") return c.diskFreeGb != null;
    if (f === "disk_low") return c.diskAlert || (c.diskFreeGb != null && c.diskFreeGb < 5);
    return true;
  };

  const filtered = useMemo(() => {
    const query = (q || "").trim().toLowerCase();
    let list = clients.filter((c) => {
      if (!matchesFocus(c, focusFilter)) return false;
      if (!query) return true;
      const blob = `${c.displayName} ${c.machineName || ""} ${c.license?.customerName || ""}`.toLowerCase();
      return blob.includes(query);
    });

    const dir = sortDir === "asc" ? 1 : -1;
    const statusRank = (c: ClientRow) => {
      if (c.lastBackupOk === false) return 0;
      if (c.diskAlert || (c.diskFreeGb != null && c.diskFreeGb < 5)) return 1;
      if (!c.online) return 2;
      if (c.lastBackupOk == null) return 3;
      return 4;
    };
    list = [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "status":
          cmp = statusRank(a) - statusRank(b);
          if (cmp === 0) cmp = (a.displayName || "").localeCompare(b.displayName || "", "pt-BR");
          break;
        case "online":
          cmp = Number(b.online) - Number(a.online);
          if (cmp === 0) cmp = (a.displayName || "").localeCompare(b.displayName || "", "pt-BR");
          break;
        case "backup": {
          const ta = a.lastBackupAt ? new Date(a.lastBackupAt).getTime() : 0;
          const tb = b.lastBackupAt ? new Date(b.lastBackupAt).getTime() : 0;
          cmp = ta - tb;
          break;
        }
        case "seen": {
          const ta = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
          const tb = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
          cmp = ta - tb;
          break;
        }
        case "disk":
          cmp = (a.diskFreeGb ?? 9999) - (b.diskFreeGb ?? 9999);
          break;
        case "name":
        default:
          cmp = (a.displayName || "").localeCompare(b.displayName || "", "pt-BR", { sensitivity: "base" });
          break;
      }
      return cmp * dir;
    });
    return list;
  }, [clients, focusFilter, q, sortBy, sortDir]);

  useEffect(() => setVisible(10), [q, focusFilter, sortBy, sortDir]);

  const slice = filtered.slice(0, visible);
  const hasMore = filtered.length > visible;

  function removeClient(id: string, name: string) {
    setModal({
      title: "Excluir cliente",
      message: `Excluir "${name}" e todo o historico? Esta acao nao pode ser desfeita.`,
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
        if (res.ok) await load();
        else {
          const data = await res.json().catch(() => ({}));
          setModal({
            title: "Erro",
            message: data.error || "Falha ao excluir",
            onlyOk: true,
          });
        }
      },
    });
  }

  function requestBackup(id: string, name: string) {
    setModal({
      title: "Backup remoto",
      message:
        `Solicitar backup agora em "${name}"?

O aplicativo precisa estar aberto (App online). O comando e executado no proximo sinal (~1 min).`,
      onConfirm: async () => {
        setBusyId(id);
        try {
          const res = await fetch(`/api/clients/${id}/command`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ command: "run_backup" }),
          });
          const data = await res.json();
          setModal({
            title: res.ok ? "Comando enviado" : "Falha",
            message:
              data.message ||
              data.error ||
              (res.ok
                ? "Backup agendado. Aguarde o app processar."
                : "Nao foi possivel agendar."),
            onlyOk: true,
          });
          // Atualiza varias vezes enquanto o backup remoto roda
          if (res.ok) {
            const times = [5000, 15000, 30000, 60000, 90000];
            times.forEach((ms) => setTimeout(() => load(), ms));
          }
        } catch {
          setModal({
            title: "Erro",
            message: "Erro de conexao ao enviar comando.",
            onlyOk: true,
          });
        } finally {
          setBusyId(null);
        }
      },
    });
  }


  return (
    <div className="page-monitor">
      <header className="page-hero">
        <div className="page-hero-text">
          <h1>Monitoramento</h1>
          <p className="muted">
            Visao em tempo real dos clientes. <strong>App online</strong> = sinal nos ultimos 2 min
            (fuso Brasil).
          </p>
        </div>
        <div className="page-hero-actions">
          <span className="hero-meta muted">
            {loading ? "Carregando..." : `Atualizado ${updatedAt}`}
            {refreshSec > 0 ? ` · auto ${refreshSec}s` : " · manual"}
          </span>
          <button type="button" className="secondary" onClick={() => load()} title="Atualizar agora">
            Atualizar
          </button>
          <Link href="/tv" className="btn secondary" title="Abrir painel para TV / monitor de parede">
            TV
          </Link>
        </div>
      </header>

      <div className="search-row">
        <input
          className="search-input"
          placeholder="Pesquisar cliente, maquina, destino..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className={`secondary ${showFilters ? "active-toggle" : ""}`}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          {showFilters ? "Ocultar opcoes" : "Opcoes"}
        </button>
      </div>

      {showFilters && (
        <div className="filters-panel card">
          <div className="filters-grid">
            <label className="toolbar-field">
              <span>Auto-atualizar</span>
              <select
                value={refreshSec}
                onChange={(e) => setRefreshSec(Number(e.target.value))}
                title="Com muitos clientes, use 1–5 min ou so manual"
              >
                <option value={0}>So manual</option>
                <option value={15}>A cada 15 s</option>
                <option value={30}>A cada 30 s</option>
                <option value={60}>A cada 1 min</option>
                <option value={120}>A cada 2 min</option>
                <option value={300}>A cada 5 min</option>
              </select>
            </label>
            <label className="toolbar-field">
              <span>Ordenar por</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="name">Nome</option>
                <option value="status">Status (criticos primeiro)</option>
                <option value="online">Online / offline</option>
                <option value="backup">Ultimo backup</option>
                <option value="seen">Ultimo sinal</option>
                <option value="disk">Espaco em disco</option>
              </select>
            </label>
            <label className="toolbar-field">
              <span>Direcao</span>
              <button
                type="button"
                className="secondary"
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              >
                {sortDir === "asc" ? "Crescente (A → Z)" : "Decrescente (Z → A)"}
              </button>
            </label>
          </div>
        </div>
      )}

      {error && <div className="alert danger">{error}</div>}

      <div className="grid grid-4" style={{ marginBottom: 8 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">Clientes</div>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">App online</div>
          <div className="stat-value" style={{ color: "var(--ok)" }}>{stats.online}</div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">App offline</div>
          <div className="stat-value">{stats.offline}</div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="muted">Alerta disco</div>
          <div className="stat-value" style={{ color: stats.diskAlerts ? "var(--danger)" : undefined }}>
            {stats.diskAlerts}
          </div>
        </div>
      </div>

      {stats.diskAlerts > 0 && (
        <div className="alert danger">Um ou mais clientes com pouco espaco no destino do backup.</div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Espaco livre por cliente (clique para abrir)</h2>
        <div className="chart-bars">
          {clients
            .filter((c) => c.diskFreeGb != null)
            .slice(0, 15)
            .map((c) => {
              const free = Number(c.diskFreeGb) || 0;
              const total = Number(c.diskTotalGb) || 1;
              const pct = Math.max(2, Math.min(100, (free / Math.max(total, 0.01)) * 100));
              return (
                <button
                  key={`bar-${c.id}`}
                  type="button"
                  className="chart-bar-row"
                  onClick={() => {
                    window.location.href = `/clients/${c.id}`;
                  }}
                >
                  <span className="chart-bar-label">{c.displayName}</span>
                  <span className="chart-bar-track">
                    <span className="chart-bar-fill" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="chart-bar-val">{free.toFixed(1)} GB</span>
                </button>
              );
            })}
          {clients.filter((c) => c.diskFreeGb != null).length === 0 && (
            <p className="muted">Sem dados de disco ainda.</p>
          )}
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: 16 }}>
        <div className="card" style={{ margin: 0 }}>
          <h2 style={{ marginTop: 0, fontSize: 15 }}>Status do app</h2>
          <div className="chart-bars">
            {(() => {
              const on = clients.filter((c) => c.online).length;
              const off = clients.length - on;
              const max = Math.max(on, off, 1);
              return (
                <>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("online"); setFocusDetail("App online — enviou sinal nos ultimos ~2 min"); }}>
                    <span className="chart-bar-label">Online</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(on / max) * 100}%`, background: "#1abc9c" }} />
                    </span>
                    <span className="chart-bar-val">{on}</span>
                  </button>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("offline"); setFocusDetail("App offline — sem sinal recente do Backup System"); }}>
                    <span className="chart-bar-label">Offline</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(off / max) * 100}%`, background: "#7f8c8d" }} />
                    </span>
                    <span className="chart-bar-val">{off}</span>
                  </button>
                </>
              );
            })()}
          </div>
        </div>
        <div className="card" style={{ margin: 0 }}>
          <h2 style={{ marginTop: 0, fontSize: 15 }}>Ultimo backup</h2>
          <div className="chart-bars">
            {(() => {
              const ok = clients.filter((c) => c.lastBackupOk === true).length;
              const fail = clients.filter((c) => c.lastBackupOk === false).length;
              const none = clients.filter((c) => c.lastBackupOk == null).length;
              const max = Math.max(ok, fail, none, 1);
              return (
                <>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("ok"); setFocusDetail("Ultimo backup concluido com sucesso"); }}>
                    <span className="chart-bar-label">OK</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(ok / max) * 100}%`, background: "#27ae60" }} />
                    </span>
                    <span className="chart-bar-val">{ok}</span>
                  </button>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("fail"); setFocusDetail("Ultimo backup falhou — verificar logs no cliente"); }}>
                    <span className="chart-bar-label">Falha</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(fail / max) * 100}%`, background: "#e74c3c" }} />
                    </span>
                    <span className="chart-bar-val">{fail}</span>
                  </button>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("nodata"); setFocusDetail("Ainda sem registro de backup neste monitor"); }}>
                    <span className="chart-bar-label">Sem dado</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(none / max) * 100}%`, background: "#95a5a6" }} />
                    </span>
                    <span className="chart-bar-val">{none}</span>
                  </button>
                </>
              );
            })()}
          </div>
        </div>
        <div className="card" style={{ margin: 0 }}>
          <h2 style={{ marginTop: 0, fontSize: 15 }}>Licenca / trial</h2>
          <div className="chart-bars">
            {(() => {
              const lic = clients.filter((c) => c.licenseMode === "licensed").length;
              const trial = clients.filter((c) => c.trialActive).length;
              const other = clients.length - lic - trial;
              const max = Math.max(lic, trial, other, 1);
              return (
                <>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("licensed"); setFocusDetail("Clientes com licenca ativa"); }}>
                    <span className="chart-bar-label">Licenciado</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(lic / max) * 100}%` }} />
                    </span>
                    <span className="chart-bar-val">{lic}</span>
                  </button>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter("trial"); setFocusDetail("Clientes em periodo de teste"); }}>
                    <span className="chart-bar-label">Trial</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(trial / max) * 100}%`, background: "#f39c12" }} />
                    </span>
                    <span className="chart-bar-val">{trial}</span>
                  </button>
                  <button type="button" className="chart-bar-row" onClick={() => { setFocusFilter(null); setFocusDetail("Demais clientes"); }}>
                    <span className="chart-bar-label">Outros</span>
                    <span className="chart-bar-track">
                      <span className="chart-bar-fill" style={{ width: `${(Math.max(other, 0) / max) * 100}%`, background: "#7f8c8d" }} />
                    </span>
                    <span className="chart-bar-val">{Math.max(other, 0)}</span>
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      
      {focusFilter && (
        <div className="card focus-panel">
          <div className="title-row">
            <strong>Detalhe: {focusDetail || focusFilter}</strong>
            <button type="button" className="secondary" onClick={() => { setFocusFilter(null); setFocusDetail(""); }}>
              Limpar filtro
            </button>
          </div>
          <p className="muted" style={{ marginBottom: 8 }}>
            {filtered.length} cliente(s) neste grupo. Clique em um nome para abrir.
          </p>
          <ul className="focus-list">
            {filtered.slice(0, 20).map((c) => (
              <li key={`f-${c.id}`}>
                <Link href={`/clients/${c.id}`}>{c.displayName}</Link>
                <span className="muted"> · {c.online ? "online" : "offline"}</span>
                {c.lastBackupOk === false && <span className="badge danger">falha</span>}
                {c.trialActive && <span className="badge warn">trial</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {slice.length === 0 && <div className="card muted">Nenhum cliente encontrado.</div>}

      {slice.map((c) => (
        <div className="entity-card" key={c.id}>
          <div className="title-row">
            <div>
              <Link href={`/clients/${c.id}`}>
                <strong>{c.displayName}</strong>
              </Link>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {c.machineName || "—"}
                {c.group?.name ? (
                  <>
                    {" · "}
                    <Link href="/groups">{c.group.name}</Link>
                  </>
                ) : null}
                {c.license ? (
                  <>
                    {" · "}
                    <Link href={`/licenses?q=${encodeURIComponent(c.license.publicId || c.license.customerName || "")}`}>
                      {c.license.customerName}
                    </Link>
                  </>
                ) : null}
              </div>
            </div>
            <span className={`badge ${c.online ? "ok" : "muted"}`}>
              {c.online ? "App online" : "App offline"}
                {c.trialActive ? ` · trial ${c.trialDaysLeft ?? "?"}d` : ""}
                {c.licenseMode === "licensed" ? " · licenciado" : ""}
            </span>
          </div>
          <div className="entity-meta">
            <div>
              Ultimo backup:{" "}
              {c.lastBackupAt ? (
                <>
                  <span className={`badge ${c.lastBackupOk ? "ok" : "danger"}`}>
                    {c.lastBackupOk ? "OK" : "Falha"}
                  </span>{" "}
                  <b>{fmt(c.lastBackupAt)}</b>
                </>
              ) : (
                "—"
              )}
            </div>
            <div>
              Arquivos ZIP: <b>{c.backupFilesCount ?? "—"}</b> · Ret. arq: <b>{c.retentionFiles ?? c.retention ?? "—"}</b> · Ret. bancos: <b>{c.retentionDatabases ?? c.retention ?? "—"}</b>
            </div>
            <div>
              Disco:{" "}
              <b>
                {c.diskFreeGb != null ? (
                  <span className={c.diskAlert ? "badge danger" : ""}>{c.diskFreeGb.toFixed(1)} GB livre</span>
                ) : (
                  "—"
                )}
              </b>
            </div>
            <div className="truncate" title={c.destination || ""}>
              Destino: <b>{c.destination || "—"}</b>
            </div>
            <div>
              Licenca:{" "}
              {c.license ? (
                <>
                  <span
                    className={`badge ${
                      c.license.status === "revoked" || c.license.status === "expired"
                        ? "danger"
                        : c.license.status === "active"
                          ? "ok"
                          : "muted"
                    }`}
                  >
                    {c.license.status}
                  </span>{" "}
                  <b>{c.license.customerName}</b>
                  {c.license.expiresAt && (
                    <span className="muted">
                      {" "}
                      · expira{" "}
                      {new Date(c.license.expiresAt).toLocaleDateString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      })}
                    </span>
                  )}
                </>
              ) : (
                <span className="muted">sem vinculo</span>
              )}
            </div>
          </div>
          <div className="entity-actions">
            <Link className="btn secondary" href={`/clients/${c.id}`}>
              Detalhes
            </Link>
            <button
              type="button"
              disabled={busyId === c.id || !c.online}
              onClick={() => requestBackup(c.id, c.displayName)}
            >
              {busyId === c.id ? "Enviando..." : "Backup remoto"}
            </button>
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
          danger={modal.danger}
          onlyOk={modal.onlyOk}
          confirmLabel={modal.onlyOk ? "OK" : modal.danger ? "Excluir" : "Confirmar"}
          onConfirm={modal.onConfirm}
          onClose={() => setModal(null)}
        />
      )}

      {hasMore && (
        <div className="pager show-more">
          <span className="muted">
            Mostrando {slice.length} de {filtered.length}
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => setVisible((v) => v + PAGE_SIZE)}
          >
            Mostrar mais ({Math.min(PAGE_SIZE, filtered.length - visible)} )
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setVisible(filtered.length)}
          >
            Mostrar todos
          </button>
        </div>
      )}
    </div>
  );
}
