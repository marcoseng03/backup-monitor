import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { evaluateClientAlerts } from "@/lib/alerts";
import crypto from "crypto";

/**
 * Heartbeat do Backup System.
 * Lista de backups e contagem vao SEMPRE em configJson (funciona sem migracao extra).
 * Campos backupFilesCount/Json sao opcionais (se o schema ja tiver).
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
    const sourcesCount = Number(body.sourcesCount || 0);
    const databasesCount = Number(body.databasesCount || 0);
    const destination = body.destination ? String(body.destination).slice(0, 500) : null;
    const retention = body.retention != null ? Number(body.retention) : null;
    const trialActive = body.trialActive === true || body.trial_active === true;
    const trialDaysLeft = body.trialDaysLeft != null ? Number(body.trialDaysLeft) : (body.trial_days_left != null ? Number(body.trial_days_left) : null);
    const licenseMode = body.licenseMode || body.license_mode || null;

    const retentionFiles = body.retention_files != null ? Number(body.retention_files) : (body.retention_files_days != null ? Number(body.retention_files_days) : null);
    const retentionDatabases = body.retention_databases != null ? Number(body.retention_databases) : (body.retention_databases_days != null ? Number(body.retention_databases_days) : null);

    // --- inventario de arquivos ---
    const rawFiles = Array.isArray(body.backupFiles) ? body.backupFiles : [];
    const cleanedFiles = rawFiles.slice(0, 100).map((f: any) => ({
      name: String(f?.name || "").slice(0, 200),
      sizeMb: f?.sizeMb != null ? Number(f.sizeMb) : null,
      mtime: f?.mtime ? String(f.mtime) : null,
    }));
    const backupFilesCount =
      body.backupFilesCount != null ? Number(body.backupFilesCount) : cleanedFiles.length;

    // configJson sempre inclui inventario (nao depende de colunas novas)
    let configObj: any = {};
    if (body.config && typeof body.config === "object") {
      configObj = { ...body.config };
    }
    configObj.backupFiles = cleanedFiles;
    configObj.backupFilesCount = backupFilesCount;
    if (retention != null && !Number.isNaN(retention)) {
      configObj.retention_days = retention;
    }
    if (retentionFiles != null && !Number.isNaN(retentionFiles)) {
      configObj.retention_files_days = retentionFiles;
    }
    if (licenseMode) configObj.licenseMode = licenseMode;
    configObj.trialActive = trialActive;
    if (trialDaysLeft != null && !Number.isNaN(trialDaysLeft)) configObj.trialDaysLeft = trialDaysLeft;

    if (retentionDatabases != null && !Number.isNaN(retentionDatabases)) {
      configObj.retention_databases_days = retentionDatabases;
    }
    const configJson = JSON.stringify(configObj).slice(0, 50000);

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

    if (!client && machineId) {
      client = await prisma.client.findFirst({
        where: { machineId },
        orderBy: { updatedAt: "desc" },
      });
      if (client) clientCode = client.clientCode;
    }

    const now = new Date();

    // Dados base (sem colunas opcionais)
    const baseData: any = {
      displayName,
      machineId,
      machineName,
      licenseId,
      lastSeenAt: now,
      sourcesCount,
      databasesCount,
      configJson,
      online: true,
    };
    if (lastBackupAt) baseData.lastBackupAt = lastBackupAt;
    if (lastBackupOk !== null) baseData.lastBackupOk = lastBackupOk;
    if (lastBackupMsg !== null) baseData.lastBackupMsg = lastBackupMsg;
    if (diskFreeGb !== null && !Number.isNaN(diskFreeGb)) baseData.diskFreeGb = diskFreeGb;
    if (diskTotalGb !== null && !Number.isNaN(diskTotalGb)) baseData.diskTotalGb = diskTotalGb;
    if (diskPath) baseData.diskPath = diskPath;
    if (destination) baseData.destination = destination;
    if (retention !== null && !Number.isNaN(retention)) baseData.retention = retention;

    // Tenta gravar colunas novas; se o schema nao tiver, ignora
    const withOptional = {
      ...baseData,
      backupFilesCount,
      backupFilesJson: JSON.stringify(cleanedFiles).slice(0, 50000),
    };

    if (!client) {
      clientCode = crypto.randomBytes(24).toString("hex");
      try {
        client = await prisma.client.create({
          data: { ...withOptional, clientCode },
        });
      } catch (e1) {
        console.warn("heartbeat create with optional fields failed, retrying base", e1);
        client = await prisma.client.create({
          data: { ...baseData, clientCode },
        });
      }
    } else {
      try {
        client = await prisma.client.update({
          where: { id: client.id },
          data: withOptional,
        });
      } catch (e2) {
        console.warn("heartbeat update with optional fields failed, retrying base", e2);
        client = await prisma.client.update({
          where: { id: client.id },
          data: baseData,
        });
      }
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
        },
      });
    }

    if (machineId && licenseId) {
      // Garante registro de uso da licenca nesta maquina (conta em Maquinas X/Y)
      const existingAct = await prisma.activation.findUnique({
        where: { licenseId_machineId: { licenseId, machineId } },
      });
      if (existingAct) {
        await prisma.activation.update({
          where: { id: existingAct.id },
          data: {
            active: true,
            lastSeenAt: now,
            machineName: machineName || existingAct.machineName,
          },
        });
      } else {
        // respeita maxMachines: se lotado, nao cria nova, so atualiza lastSeen se ja havia
        const lic = await prisma.license.findUnique({
          where: { id: licenseId },
          include: { activations: { where: { active: true } } },
        });
        if (lic) {
          const used = lic.activations.length;
          if (used < (lic.maxMachines || 1)) {
            await prisma.activation.create({
              data: {
                licenseId,
                machineId,
                machineName: machineName || null,
                active: true,
                lastSeenAt: now,
              },
            });
          }
        }
      }
      await prisma.license.update({
        where: { id: licenseId },
        data: { status: "active" },
      }).catch(() => null);
    }

        try {
      await evaluateClientAlerts({
        id: client.id,
        displayName: client.displayName,
        lastBackupOk: client.lastBackupOk,
        lastBackupMsg: client.lastBackupMsg,
        diskFreeGb: client.diskFreeGb,
        licenseId: client.licenseId,
      });
    } catch (e) {
      console.error("ALERT_EVAL", e);
    }

    let releaseInfo = null;
    try {
      const rel = await prisma.appRelease.findUnique({ where: { id: "current" } });
      if (rel && rel.downloadUrl) {
        releaseInfo = {
          version: rel.version,
          downloadUrl: rel.downloadUrl,
          notes: rel.notes,
          mandatory: rel.mandatory,
        };
      }
    } catch {}

    const commands: string[] = [];
    let commandData: any = null;
    if (client.pendingCommand) {
      commands.push(client.pendingCommand);
      if (client.pendingCommandData) {
        try { commandData = JSON.parse(client.pendingCommandData); } catch { commandData = client.pendingCommandData; }
      }
      await prisma.client.update({
        where: { id: client.id },
        data: { pendingCommand: null, pendingCommandAt: null, pendingCommandData: null },
      });
    }

    // Status da licenca + eventual renovacao (nova chave)
    let licenseInfo: any = null;
    const licId = client.licenseId || licenseId;
    if (licId) {
      const lic = await prisma.license.findUnique({ where: { id: licId } });
      if (lic) {
        const expired = now > lic.expiresAt;
        let st = lic.status;
        if (st !== "revoked" && expired) st = "expired";
        licenseInfo = {
          status: st,
          publicId: lic.publicId,
          customerName: lic.customerName,
          expiresAt: lic.expiresAt.toISOString(),
        };
        if (lic.pushKeyToClients && st === "active") {
          licenseInfo.newKey = lic.licenseKey;
          await prisma.license.update({
            where: { id: lic.id },
            data: { pushKeyToClients: false },
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      clientCode: client.clientCode,
      clientId: client.id,
      serverTime: now.toISOString(),
      commands,
      commandData,
      release: releaseInfo,
      license: licenseInfo,
    });

  } catch (e) {
    console.error("HEARTBEAT_ERROR", e);
    return NextResponse.json({ ok: false, error: "Erro interno" }, { status: 500 });
  }
}
