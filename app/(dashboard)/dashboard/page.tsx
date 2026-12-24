import { MonitorBoard } from "./monitor-board";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <div>
      <div className="title-row" style={{ alignItems: "flex-start", marginBottom: 8 }}>
        <div>
          <h1 style={{ marginTop: 0 }}>Monitoramento</h1>
          <p className="muted" style={{ marginBottom: 0 }}>
            Horarios em fuso de Brasil. Atualiza a cada 10s.
            <strong> App online</strong> = sinal do Backup System nos ultimos 2 minutos.
          </p>
        </div>
        <a className="btn secondary" href="/tv" target="_blank" rel="noreferrer">
          Modo TV
        </a>
      </div>
      <MonitorBoard />
    </div>
  );
}
