"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Flags = {
  showView: boolean;
  showLicenses: boolean;
  showRemote: boolean;
  showUsers: boolean;
  showAlerts: boolean;
};

export function AppNav({
  role,
  flags,
}: {
  role: string;
  flags: Flags;
}) {
  const pathname = usePathname() || "";
  const isTv = pathname.startsWith("/tv");
  const isMonitor = pathname.startsWith("/dashboard") || pathname === "/";

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setPinned(localStorage.getItem("nav_pinned") === "1");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    // fecha ao navegar
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!panelRef.current) return;
      if (panelRef.current.contains(e.target as Node)) return;
      if ((e.target as HTMLElement)?.closest?.(".nav-toggle")) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // Modo TV: barra principal some (a propria pagina TV tem controles)
  if (isTv) return null;

  const links: { href: string; label: string; show: boolean }[] = [
    { href: "/dashboard", label: "Monitor", show: flags.showView },
    { href: "/tv", label: "Modo TV", show: flags.showView },
    { href: "/licenses", label: "Licencas", show: flags.showLicenses },
    { href: "/clients", label: "Clientes", show: flags.showView },
    { href: "/groups", label: "Grupos", show: flags.showView },
    { href: "/remote", label: "Remoto", show: flags.showRemote },
    { href: "/alerts", label: "Alertas", show: flags.showAlerts },
    { href: "/releases", label: "Atualizacoes", show: flags.showUsers },
    { href: "/users", label: "Usuarios", show: flags.showUsers },
  ];

  const showInline = pinned && !isMonitor;

  function togglePin() {
    const next = !pinned;
    setPinned(next);
    try {
      localStorage.setItem("nav_pinned", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  return (
    <header className={`app-nav ${isMonitor ? "app-nav-monitor" : ""}`}>
      <div className="app-nav-bar">
        <Link href="/dashboard" className="brand">
          Backup Monitor
        </Link>

        {showInline && (
          <nav className="app-nav-inline" aria-label="Principal">
            {links
              .filter((l) => l.show)
              .map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={pathname.startsWith(l.href) ? "active" : undefined}
                >
                  {l.label}
                </Link>
              ))}
          </nav>
        )}

        <div className="app-nav-right">
          <span className="nav-role muted">{role}</span>
          <button
            type="button"
            className="nav-toggle secondary"
            aria-expanded={open}
            aria-label="Abrir menu"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Fechar" : "Menu"}
          </button>
          <button
            type="button"
            className="secondary nav-logout"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
              window.location.href = "/login";
            }}
          >
            Sair
          </button>
        </div>
      </div>

      {open && (
        <div className="app-nav-panel" ref={panelRef}>
          <div className="app-nav-panel-grid">
            {links
              .filter((l) => l.show)
              .map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`app-nav-item ${pathname.startsWith(l.href) ? "active" : ""}`}
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </Link>
              ))}
          </div>
          <div className="app-nav-panel-footer">
            <label className="check-line">
              <input type="checkbox" checked={pinned} onChange={togglePin} />
              Manter links visiveis no topo (exceto no Monitor)
            </label>
            <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
              No Monitor o menu fica recolhido para limpar a tela. Use o botao Menu quando precisar.
            </p>
          </div>
        </div>
      )}
    </header>
  );
}
