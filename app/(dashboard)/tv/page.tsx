"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
  backupFilesCount?: number | null;
  trialActive?: boolean;
  trialDaysLeft?: number | null;
  licenseMode?: string | null;
  license?: { customerName: string; status: string; expiresAt?: string } | null;
};

function fmt(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  try {
    const end = new Date(iso);
    // normaliza para fim do dia local
    const now = new Date();
    const ms = end.getTime() - now.getTime();
    return Math.ceil(ms / (1000 * 60 * 60 * 24));
  } catch {
    return null;
  }
}

function licenseLabel(c: ClientRow): string {
  if (c.trialActive) {
    const d = c.trialDaysLeft;
    if (d == null) return "Trial";
    if (d <= 0) return "Trial expirado";
    return `Trial · ${d} dia${d === 1 ? "" : "s"} restante${d === 1 ? "" : "s"}`;
  }
  const exp = c.license?.expiresAt;
  const left = daysUntil(exp);
  const status = c.license?.status || "";
  if (status === "revoked") return "Revogada";
  if (status === "expired" || (left != null && left < 0)) {
    return left != null ? `Vencida ha ${Math.abs(left)} dia(s)` : "Vencida";
  }
  if (c.licenseMode === "licensed" || c.license) {
    if (left == null) return "Licenciado";
    if (left === 0) return "Vence hoje";
    if (left === 1) return "Vence amanha (1 dia)";
    return `Licenciado · ${left} dias restantes`;
  }
  if (c.licenseMode) return String(c.licenseMode);
  return "Sem licenca";
}

function severity(c: ClientRow): "critical" | "warn" | "ok" {
  if (c.lastBackupOk === false) return "critical";
  if (c.diskAlert || (c.diskFreeGb != null && c.diskFreeGb < 5)) return "critical";
  if (!c.online) return "warn";
  if (c.trialActive && (c.trialDaysLeft ?? 99) <= 5) return "warn";
  if (c.license?.status && c.license.status !== "active") return "warn";
  const licDays = daysUntil(c.license?.expiresAt);
  if (licDays != null && licDays >= 0 && licDays <= 15) return "warn";
  if (c.lastBackupOk == null) return "warn";
  return "ok";
}

export default function TvModePage() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(12);
  const [chromeVisible, setChromeVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function revealChrome() {
    setChromeVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChromeVisible(false), 4500);
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: ClientRow[] = data.clients || [];
      // prioritiza criticos / avisos
      list.sort((a, b) => {
        const rank = { critical: 0, warn: 1, ok: 2 } as const;
        return rank[severity(a)] - rank[severity(b)];
      });
      setClients(list);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (paused || clients.length === 0) return;
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % clients.length);
    }, Math.max(5, seconds) * 1000);
    return () => clearInterval(t);
  }, [paused, clients.length, seconds]);

  useEffect(() => {
    if (idx >= clients.length) setIdx(0);
  }, [clients.length, idx]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        router.push("/dashboard");
        return;
      }
      // qualquer tecla revela controles (exceto so ESC)
      if (e.key !== "Escape") revealChrome();
    }
    function onMove() {
      revealChrome();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchstart", onMove, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchstart", onMove);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [router]);


  const critical = useMemo(
    () => clients.filter((c) => severity(c) === "critical"),
    [clients]
  );
  const warns = useMemo(() => clients.filter((c) => severity(c) === "warn"), [clients]);
  const current = clients[idx] || null;
  const sev = current ? severity(current) : "ok";

  return (
    <div className={`tv-root tv-${sev}`} onClick={revealChrome}>
      {/* zona de toque superior no mobile */}
      <button
        type="button"
        className="tv-edge-hit"
        aria-label="Mostrar menu"
        onClick={(e) => {
          e.stopPropagation();
          revealChrome();
        }}
      />
      <header className={`tv-top tv-chrome ${chromeVisible ? "tv-chrome-visible" : ""}`}>
        <div>
          <strong>Backup Monitor · TV</strong>
          <span className="muted">
            {" "}
            · {clients.length} cliente(s) · atualiza a cada 15s
          </span>
        </div>
        <div className="tv-controls">
          <Link href="/dashboard" className="tv-exit">
            Sair (Esc)
          </Link>
          <label className="check-line">
            <input
              type="checkbox"
              checked={paused}
              onChange={(e) => setPaused(e.target.checked)}
            />
            Pausar
          </label>
          <label className="check-line">
            Segundos/slide
            <input
              type="number"
              min={5}
              max={60}
              value={seconds}
              onChange={(e) => setSeconds(Number(e.target.value) || 12)}
              style={{ width: 64, marginLeft: 8 }}
            />
          </label>
          <Link href="/dashboard" className="btn secondary">
            Sair do TV
          </Link>
        </div>
      </header>

      {(critical.length > 0 || warns.length > 0) && (
        <div className="tv-alerts">
          {critical.map((c) => (
            <div key={c.id} className="tv-alert critical">
              <strong>CRITICO</strong> {c.displayName}
              {c.lastBackupOk === false
                ? " — ultimo backup falhou"
                : c.diskAlert || (c.diskFreeGb != null && c.diskFreeGb < 5)
                  ? ` — disco baixo (${c.diskFreeGb?.toFixed?.(1) ?? c.diskFreeGb} GB)`
                  : ""}
            </div>
          ))}
          {warns.slice(0, 4).map((c) => (
            <div key={c.id} className="tv-alert warn">
              <strong>ATENCAO</strong> {c.displayName}
              {!c.online
                ? " — app offline"
                : c.trialActive
                  ? ` — trial ${c.trialDaysLeft ?? "?"}d`
                  : " — verificar backup"}
            </div>
          ))}
        </div>
      )}

      {current ? (
        <main className="tv-stage">
          <div className="tv-progress">
            {idx + 1} / {clients.length}
          </div>
          <h1 className="tv-name">{current.displayName}</h1>
          <p className="tv-sub muted">
            {current.machineName || "—"}
            {current.license?.customerName ? ` · ${current.license.customerName}` : ""}
          </p>

          <div className="tv-grid">
            <div className="tv-metric">
              <span className="label">App</span>
              <span className={`value badge ${current.online ? "ok" : "muted"}`}>
                {current.online ? "Online" : "Offline"}
              </span>
            </div>
            <div className="tv-metric">
              <span className="label">Ultimo backup</span>
              <span
                className={`value badge ${
                  current.lastBackupOk === true
                    ? "ok"
                    : current.lastBackupOk === false
                      ? "danger"
                      : "muted"
                }`}
              >
                {current.lastBackupOk === true
                  ? "OK"
                  : current.lastBackupOk === false
                    ? "Falha"
                    : "Sem dado"}
              </span>
              <span className="muted small">{fmt(current.lastBackupAt)}</span>
            </div>
            <div className="tv-metric">
              <span className="label">Disco livre</span>
              <span className="value">
                {current.diskFreeGb != null ? `${Number(current.diskFreeGb).toFixed(1)} GB` : "—"}
              </span>
              {current.diskTotalGb != null && (
                <span className="muted small">de {Number(current.diskTotalGb).toFixed(0)} GB</span>
              )}
            </div>
            <div className="tv-metric">
              <span className="label">ZIPs no destino</span>
              <span className="value">{current.backupFilesCount ?? "—"}</span>
            </div>
            <div className="tv-metric">
              <span className="label">Licenca</span>
              <span className="value">{licenseLabel(current)}</span>
              {current.license?.expiresAt && (
                <span className="muted small">
                  ate{" "}
                  {new Date(current.license.expiresAt).toLocaleDateString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </span>
              )}
            </div>
            <div className="tv-metric">
              <span className="label">Destino</span>
              <span className="value small" style={{ wordBreak: "break-all" }}>
                {current.destination || "—"}
              </span>
            </div>
          </div>
        </main>
      ) : (
        <main className="tv-stage">
          <p className="muted">Nenhum cliente para exibir.</p>
        </main>
      )}

      <footer className={`tv-footer muted tv-chrome ${chromeVisible ? "tv-chrome-visible" : ""}`}>
        Toque no topo ou mova o mouse · Esc sai · Prioriza clientes com problema.
      </footer>
    </div>
  );
}
