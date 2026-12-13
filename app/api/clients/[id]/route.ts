import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { isOnline, diskAlert } from "@/lib/agent-auth";

type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      license: true,
      events: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!client) return NextResponse.json({ error: "Nao encontrado" }, { status: 404 });

  return NextResponse.json({
    client: {
      ...client,
      online: isOnline(client.lastSeenAt),
      diskAlert: diskAlert(client.diskFreeGb, client.diskTotalGb),
    },
  });
}

/**
 * Exclui cliente e todo o historico de eventos (BackupEvent em cascade).
 */
export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const client = await prisma.client.findUnique({ where: { id: params.id } });
  if (!client) return NextResponse.json({ error: "Cliente nao encontrado" }, { status: 404 });

  // Garante limpeza dos eventos mesmo se cascade falhar em algum ambiente
  await prisma.backupEvent.deleteMany({ where: { clientId: params.id } });
  await prisma.client.delete({ where: { id: params.id } });

  return NextResponse.json({
    ok: true,
    message: `Cliente "${client.displayName}" e historico removidos.`,
  });
}

/** Limpa so o historico, mantem o cliente */
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  const client = await prisma.client.findUnique({ where: { id: params.id } });
  if (!client) return NextResponse.json({ error: "Cliente nao encontrado" }, { status: 404 });

  if (action === "clear_history") {
    const result = await prisma.backupEvent.deleteMany({ where: { clientId: params.id } });
    return NextResponse.json({
      ok: true,
      removed: result.count,
      message: `${result.count} evento(s) de historico removido(s).`,
    });
  }

  if (action === "rename") {
    const displayName = String(body.displayName || "").trim();
    if (!displayName) {
      return NextResponse.json({ error: "Nome obrigatorio" }, { status: 400 });
    }
    const updated = await prisma.client.update({
      where: { id: params.id },
      data: { displayName },
    });
    return NextResponse.json({ ok: true, client: updated });
  }

  return NextResponse.json({ error: "Acao invalida" }, { status: 400 });
}
