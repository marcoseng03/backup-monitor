import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const unreadOnly = url.searchParams.get("unread") === "1";

  const alerts = await prisma.alert.findMany({
    where: unreadOnly ? { read: false } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  let settings = await prisma.alertSettings.findUnique({ where: { id: "default" } });
  if (!settings) {
    settings = await prisma.alertSettings.create({ data: { id: "default" } });
  }

  return NextResponse.json({
    alerts,
    unread: alerts.filter((a) => !a.read).length,
    settings,
  });
}

export async function PATCH(req: Request) {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "mark_read") {
    const id = String(body.id || "");
    if (id === "all") {
      await prisma.alert.updateMany({ data: { read: true } });
    } else if (id) {
      await prisma.alert.update({ where: { id }, data: { read: true } });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "save_settings") {
    const s = body.settings || {};
    const settings = await prisma.alertSettings.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        backupFailed: s.backupFailed !== false,
        diskLowGb: Number(s.diskLowGb ?? 5),
        diskLowEnabled: s.diskLowEnabled !== false,
        licenseDaysBefore: Number(s.licenseDaysBefore ?? 7),
        licenseExpiringEnabled: s.licenseExpiringEnabled !== false,
        offlineMinutes: Number(s.offlineMinutes ?? 30),
        offlineEnabled: s.offlineEnabled !== false,
        integrityFailed: s.integrityFailed !== false,
      },
      update: {
        backupFailed: s.backupFailed !== false,
        diskLowGb: Number(s.diskLowGb ?? 5),
        diskLowEnabled: s.diskLowEnabled !== false,
        licenseDaysBefore: Number(s.licenseDaysBefore ?? 7),
        licenseExpiringEnabled: s.licenseExpiringEnabled !== false,
        offlineMinutes: Number(s.offlineMinutes ?? 30),
        offlineEnabled: s.offlineEnabled !== false,
        integrityFailed: s.integrityFailed !== false,
      },
    });
    return NextResponse.json({ ok: true, settings });
  }

  return NextResponse.json({ error: "Acao invalida" }, { status: 400 });
}
