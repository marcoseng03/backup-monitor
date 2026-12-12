import { MonitorBoard } from "./monitor-board";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <div>
      <h1>Monitoramento</h1>
      <p className="muted">
        Horarios em fuso de Brasil. Atualiza a cada 10s.
        <strong> App online</strong> = o Backup System enviou sinal nos ultimos 2 minutos
        (nao indica se o Windows esta ligado).
      </p>
      <MonitorBoard />
    </div>
  );
}
