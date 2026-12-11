import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import crypto from "crypto";

/**
 * Heartbeat do Backup System.
 * Sempre atualiza lastSeen/lastBackup quando enviados.
 * Localiza cliente por clientCode OU machineId (evita "ficar so no primeiro").
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    let clientCode = String(req.headers.get("x-client-code") || body.clientCode || "").trim();
    const displayName = String(body.displayName || body.customerName || "Cliente").trim();
    const machineId = String(body.machineId || "").trim() || null;
    const machineName = String(body.machineName || "").trim() || null;
    const licenseKey = String(body.licenseKey || "").trim() || null;
    const licensePublicId = String(body.licensePublicId || "").trim() || null;

    const lastBackupAt = body.lastBackupAt ? new Date(body.lastBackupAt) : null;
    const lastBackupOk = typeof body.lastBackupOk === "boolean" ? body.lastBackupOk : null;
    const lastBackupMsg = body.lastBackupMsg != null ? String(body.lastBackupMsg).slice(0, 500) : null;
    const diskFreeGb = body.diskFreeGb != null ? Number(body.diskFreeGb) : null;
    const diskTotalGb = body.diskTotalGb != null ? Number(body.diskTotalGb) : null;
    const diskPath = body.diskPath ? String(body.diskPath).slice(0, 300) : null;
    const configJson = body.config ? JSON.stringify(body.config).slice(0, 20000) : null;
    const sourcesCount = Number(body.sourcesCount || 0);
    const databasesCount = Number(body.databasesCount || 0);
    const destination = body.destination ? String(body.destination).slice(0, 500) : null;
    const retention = body.retention != null ? Number(body.retention) : null;

    const backupFiles = Array.isArray(body.backupFiles) ? body.backupFiles : null;
    let backupFilesCount: number | null = null;
    let backupFilesJson: string | null = null;
    if (backupFiles) {
      const cleaned = backupFiles.slice(0, 100).map((f: any) => ({
        name: String(f.name || "").slice(0, 200),
        sizeMb: f.sizeMb != null ? Number(f.sizeMb) : null,
        mtime: f.mtime ? String(f.mtime) : null,
      }));
      backupFilesCount = cleaned.length;
      backupFilesJson = JSON.stringify(cleaned).slice(0, 50000);
    } else if (body.backupFilesCount != null) {
      backupFilesCount = Number(body.backupFilesCount);
    }

    let licenseId: string | null = null;
    if (licensePublicId || licenseKey) {
      const lic = await prisma.license.findFirst({
        where: {
          OR: [
            ...(licensePublicId ? [{ publicId: licensePublicId }] : []),
            ...(licenseKey ? [{ licenseKey }] : []),
          ],
        },
      });
      if (lic) licenseId = lic.id;
    }

    let client = clientCode
      ? await prisma.client.findUnique({ where: { clientCode } })
      : null;

    // Se nao achou pelo codigo, tenta pela maquina (mesmo PC, codigo perdido)
    if (!client && machineId) {
      client = await prisma.client.findFirst({
        where: { machineId },
        orderBy: { updatedAt: "desc" },
      });
      if (client) clientCode = client.clientCode;
    }

    const now = new Date();

    if (!client) {
      clientCode = crypto.randomBytes(24).toString("hex");
      client = await prisma.client.create({
        data: {
          clientCode,
          displayName,
          machineId,
          machineName,
          licenseId,
          lastSeenAt: now,
          lastBackupAt,
          lastBackupOk,
          lastBackupMsg,
          diskFreeGb,
          diskTotalGb,
          diskPath,
          configJson,
          sourcesCount,
          databasesCount,
          destination,
          retention,
          backupFilesCount,
          backupFilesJson,
          online: true,
        },
      });
    } else {
      client = await prisma.client.update({
        where: { id: client.id },
        data: {
          displayName: displayName || client.displayName,
          machineId: machineId || client.machineId,
          machineName: machineName || client.machineName,
          licenseId: licenseId ?? client.licenseId,
          lastSeenAt: now,
          // Atualiza sempre que o agente enviar (nao mantem o antigo)
          ...(lastBackupAt ? { lastBackupAt } : {}),
          ...(lastBackupOk !== null ? { lastBackupOk } : {}),
          ...(lastBackupMsg !== null ? { lastBackupMsg } : {}),
          ...(diskFreeGb !== null && !Number.isNaN(diskFreeGb) ? { diskFreeGb } : {}),
          ...(diskTotalGb !== null && !Number.isNaN(diskTotalGb) ? { diskTotalGb } : {}),
          ...(diskPath ? { diskPath } : {}),
          ...(configJson ? { configJson } : {}),
          sourcesCount,
          databasesCount,
          ...(destination ? { destination } : {}),
          ...(retention !== null && !Number.isNaN(retention) ? { retention } : {}),
          ...(backupFilesCount !== null ? { backupFilesCount } : {}),
          ...(backupFilesJson ? { backupFilesJson } : {}),
          online: true,
        },
      });
    }

    if (body.backupEvent) {
      const ev = body.backupEvent;
      await prisma.backupEvent.create({
        data: {
          clientId: client.id,
          success: !!ev.success,
          message: ev.message ? String(ev.message).slice(0, 500) : null,
          zipName: ev.zipName ? String(ev.zipName).slice(0, 200) : null,
          sizeMb: ev.sizeMb != null ? Number(ev.sizeMb) : null,
          removed: ev.removed != null ? Number(ev.removed) : null,
          // createdAt = agora no servidor; mensagem pode trazer horario local
        },
      });
    }

    if (machineId && licenseId) {
      await prisma.activation.updateMany({
        where: { licenseId, machineId, active: true },
        data: { lastSeenAt: now },
      });
    }

    return NextResponse.json({
      ok: true,
      clientCode: client.clientCode,
      clientId: client.id,
      serverTime: now.toISOString(),
    });
  } catch (e) {
    console.error("HEARTBEAT_ERROR", e);
    return NextResponse.json({ ok: false, error: "Erro interno" }, { status: 500 });
  }
}
