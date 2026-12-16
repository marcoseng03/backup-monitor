import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Cron Vercel: verifica se esta na hora agendada (America/Sao_Paulo)
 * e enfileira update_app em todos os clientes.
 * Protegido por CRON_SECRET (Authorization: Bearer ...).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  const auth = req.headers.get("authorization") || "";
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  if (secret && auth !== `Bearer ${secret}` && !isVercelCron) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rel = await prisma.appRelease.findUnique({ where: { id: "current" } });
  if (!rel?.autoUpdateEnabled || !rel.downloadUrl) {
    return NextResponse.json({ ok: true, skipped: true, reason: "auto-update desligado ou sem URL" });
  }

  // Hora em Sao Paulo
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).filter((p) => p.type !== "literal").map((p) => [p.type, p.value])
  );
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);

  // Janela de 15 min (cron a cada 15 min)
  const targetH = rel.autoUpdateHour ?? 4;
  const targetM = rel.autoUpdateMinute ?? 0;
  const nowMin = hour * 60 + minute;
  const tgtMin = targetH * 60 + targetM;
  if (Math.abs(nowMin - tgtMin) > 14 && Math.abs(nowMin - tgtMin) < 24 * 60 - 14) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: `fora da janela (agora ${hour}:${minute}, alvo ${targetH}:${targetM})`,
    });
  }

  // Evita repetir no mesmo dia
  if (rel.lastAutoUpdateAt) {
    const last = new Date(rel.lastAutoUpdateAt);
    const sameDay =
      last.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) ===
      now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    if (sameDay) {
      return NextResponse.json({ ok: true, skipped: true, reason: "ja executou hoje" });
    }
  }

  const payload = JSON.stringify({
    version: rel.version,
    downloadUrl: rel.downloadUrl,
    notes: rel.notes,
  });

  const clients = await prisma.client.findMany({ select: { id: true } });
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

  await prisma.appRelease.update({
    where: { id: "current" },
    data: { lastAutoUpdateAt: now },
  });

  return NextResponse.json({
    ok: true,
    queued: clients.length,
    version: rel.version,
  });
}
