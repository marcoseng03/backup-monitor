import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isOnline, diskAlert } from "@/lib/agent-auth";
import { clientGroupWhere } from "@/lib/groups";

export const dynamic = "force-dynamic";

function inventoryFromClient(c: any) {
  let count = c.backupFilesCount ?? null;
  let files: any[] = [];
  let retention = c.retention ?? null;

  if (c.backupFilesJson) {
    try {
      files = JSON.parse(c.backupFilesJson);
      if (count == null) count = Array.isArray(files) ? files.length : null;
    } catch { /* ignore */ }
  }

  if (c.configJson) {
    try {
      const cfg = JSON.parse(c.configJson);
      if (Array.isArray(cfg.backupFiles) && cfg.backupFiles.length) {
        files = cfg.backupFiles;
        if (count == null) count = cfg.backupFiles.length;
      }
      if (count == null && cfg.backupFilesCount != null) {
        count = Number(cfg.backupFilesCount);
      }
      if (retention == null && cfg.retention_days != null) {
        retention = Number(cfg.retention_days);
      }
    } catch { /* ignore */ }
  }

  return { count, files, retention };
}

export async function GET() {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const groupWhere = await clientGroupWhere({
    id: admin.id,
    email: admin.email,
    role: (admin as any).role,
    seeAllGroups: (admin as any).seeAllGroups,
  });

  const clients = await prisma.client.findMany({
    where: groupWhere as any,
    orderBy: { lastSeenAt: "desc" },
    include: {
      license: { select: { id: true, customerName: true, status: true, expiresAt: true, publicId: true, days: true } },
      events: { orderBy: { createdAt: "desc" }, take: 1 },
      group: { select: { id: true, name: true, color: true } },
    },
  });

  const mapped = clients.map((c) => {
    const inv = inventoryFromClient(c);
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
      retention: inv.retention,
      backupFilesCount: inv.count,
      sourcesCount: c.sourcesCount,
      databasesCount: c.databasesCount,
      license: c.license,
      group: (c as any).group || null,
      groupId: (c as any).groupId || null,
      config: (() => {
        try { return c.configJson ? JSON.parse(c.configJson) : null; } catch { return null; }
      })(),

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
