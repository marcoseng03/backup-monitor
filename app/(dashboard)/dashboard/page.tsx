import { MonitorBoard } from "./monitor-board";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <div>
      <h1>Monitoramento</h1>
      <p className="muted">
        Status dos clientes em tempo quase real. Horarios em fuso de Brasil (America/Sao_Paulo).
        A lista atualiza sozinha a cada 10 segundos.
      </p>
      <MonitorBoard />
    </div>
  );
}
