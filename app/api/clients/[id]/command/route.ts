import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

type Ctx = { params: { id: string } };

const ALLOWED = new Set(["run_backup", "apply_config", "sync_now", "update_app"]);

/** Agenda comando remoto para o agente (ex: run_backup). */
export async function POST(req: Request, { params }: Ctx) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const command = String(body.command || "").trim();
  if (!ALLOWED.has(command)) {
    return NextResponse.json({ error: "Comando invalido" }, { status: 400 });
  }

  const client = await prisma.client.findUnique({ where: { id: params.id } });
  if (!client) return NextResponse.json({ error: "Cliente nao encontrado" }, { status: 404 });

  const dataPayload = body.data != null ? JSON.stringify(body.data).slice(0, 50000) : null;

  await prisma.client.update({
    where: { id: params.id },
    data: {
      pendingCommand: command,
      pendingCommandAt: new Date(),
      pendingCommandData: dataPayload,
    },
  });

  return NextResponse.json({
    ok: true,
    message:
      command === "run_backup"
        ? "Comando de backup agendado. O app deve executar no proximo sinal (ate ~1 min se estiver aberto)."
        : "Comando agendado.",
  });
}
