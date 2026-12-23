import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Enfileira update_app para um cliente ou todos.
 * body: { clientId?: string, all?: boolean }
 */
export async function POST(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const rel = await prisma.appRelease.findUnique({ where: { id: "current" } });
  if (!rel?.downloadUrl) {
    return NextResponse.json(
      { error: "Publique uma release com downloadUrl antes." },
      { status: 400 }
    );
  }

  const payload = JSON.stringify({
    version: rel.version,
    downloadUrl: rel.downloadUrl,
    notes: rel.notes,
  });

  if (body.all) {
    const clients = await prisma.client.findMany({ select: { id: true, displayName: true } });
    await prisma.$transaction(
      clients.map((c) =>
        prisma.client.update({
          where: { id: c.id },
          data: {
            pendingCommand: "update_app",
            pendingCommandAt: new Date(),
            pendingCommandData: payload,
          },
        })
      )
    );
    return NextResponse.json({
      ok: true,
      message: `Atualizacao enfileirada para ${clients.length} cliente(s). Serão aplicados no proximo heartbeat (app online).`,
      count: clients.length,
    });
  }

  const clientId = String(body.clientId || "");
  if (!clientId) {
    return NextResponse.json({ error: "clientId ou all=true" }, { status: 400 });
  }

  await prisma.client.update({
    where: { id: clientId },
    data: {
      pendingCommand: "update_app",
      pendingCommandAt: new Date(),
      pendingCommandData: payload,
    },
  });

  return NextResponse.json({
    ok: true,
    message: "Atualizacao enfileirada para o cliente. Aguardando heartbeat.",
  });
}
