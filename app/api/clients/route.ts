import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { isOnline, diskAlert } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const clients = await prisma.client.findMany({
    orderBy: { lastSeenAt: "desc" },
    include: {
      license: { select: { id: true, customerName: true, status: true, expiresAt: true } },
      events: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  const mapped = clients.map((c) => {
    const on = isOnline(c.lastSeenAt);
    const alert = diskAlert(c.diskFreeGb, c.diskTotalGb);
    return {
      id: c.id,
      displayName: c.displayName,
      machineName: c.machineName,
      machineId: c.machineId,
      online: on,
      lastSeenAt: c.lastSeenAt,
      lastBackupAt: c.lastBackupAt,
      lastBackupOk: c.lastBackupOk,
      lastBackupMsg: c.lastBackupMsg,
      diskFreeGb: c.diskFreeGb,
      diskTotalGb: c.diskTotalGb,
      diskAlert: alert,
      destination: c.destination,
      retention: c.retention,
      backupFilesCount: c.backupFilesCount,
      sourcesCount: c.sourcesCount,
      databasesCount: c.databasesCount,
      license: c.license,
      lastEvent: c.events[0] || null,
    };
  });

  return NextResponse.json({
    clients: mapped,
    serverTime: new Date().toISOString(),
    stats: {
      total: mapped.length,
      online: mapped.filter((c) => c.online).length,
      offline: mapped.filter((c) => !c.online).length,
      diskAlerts: mapped.filter((c) => c.diskAlert).length,
    },
  });
}
