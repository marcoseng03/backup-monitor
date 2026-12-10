import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import crypto from "crypto";

/**
 * Heartbeat do Backup System.
 * Header: X-Client-Code (opcional na primeira vez)
 * Body: status completo do cliente
 * Se nao houver clientCode, cria um novo e devolve o codigo.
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
    const lastBackupMsg = body.lastBackupMsg ? String(body.lastBackupMsg).slice(0, 500) : null;
    const diskFreeGb = body.diskFreeGb != null ? Number(body.diskFreeGb) : null;
    const diskTotalGb = body.diskTotalGb != null ? Number(body.diskTotalGb) : null;
    const diskPath = body.diskPath ? String(body.diskPath).slice(0, 300) : null;
    const configJson = body.config ? JSON.stringify(body.config).slice(0, 20000) : null;
    const sourcesCount = Number(body.sourcesCount || 0);
    const databasesCount = Number(body.databasesCount || 0);
    const destination = body.destination ? String(body.destination).slice(0, 500) : null;
    const retention = body.retention != null ? Number(body.retention) : null;

    // Vincula licenca se informada
    let licenseId: string | null = null;
    if (licensePublicId || licenseKey) {
      const lic = await prisma.license.findFirst({
        where: {
          OR: [
            licensePublicId ? { publicId: licensePublicId } : undefined,
            licenseKey ? { licenseKey } : undefined,
          ].filter(Boolean) as any,
        },
      });
      if (lic) licenseId = lic.id;
    }

    let client = clientCode
      ? await prisma.client.findUnique({ where: { clientCode } })
      : null;

    if (!client) {
      clientCode = crypto.randomBytes(24).toString("hex");
      client = await prisma.client.create({
        data: {
          clientCode,
          displayName,
          machineId,
          machineName,
          licenseId,
          lastSeenAt: new Date(),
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
          licenseId: licenseId || client.licenseId,
          lastSeenAt: new Date(),
          lastBackupAt: lastBackupAt || client.lastBackupAt,
          lastBackupOk: lastBackupOk ?? client.lastBackupOk,
          lastBackupMsg: lastBackupMsg ?? client.lastBackupMsg,
          diskFreeGb: diskFreeGb ?? client.diskFreeGb,
          diskTotalGb: diskTotalGb ?? client.diskTotalGb,
          diskPath: diskPath ?? client.diskPath,
          configJson: configJson ?? client.configJson,
          sourcesCount,
          databasesCount,
          destination: destination ?? client.destination,
          retention: retention ?? client.retention,
          online: true,
        },
      });
    }

    // Evento de backup se enviado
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
        },
      });
    }

    // Atualiza lastSeen da ativacao
    if (machineId && licenseId) {
      await prisma.activation.updateMany({
        where: { licenseId, machineId, active: true },
        data: { lastSeenAt: new Date() },
      });
    }

    return NextResponse.json({
      ok: true,
      clientCode: client.clientCode,
      serverTime: new Date().toISOString(),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false, error: "Erro interno" }, { status: 500 });
  }
}
