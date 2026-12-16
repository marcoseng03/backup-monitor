import { prisma } from "@/lib/db";
import { sendPushToAll } from "@/lib/push";

async function recentDuplicate(clientId: string | null, type: string, minutes = 60) {
  const since = new Date(Date.now() - minutes * 60 * 1000);
  const found = await prisma.alert.findFirst({
    where: {
      type,
      clientId: clientId || undefined,
      createdAt: { gte: since },
    },
  });
  return !!found;
}

export async function evaluateClientAlerts(client: {
  id: string;
  displayName: string;
  lastBackupOk?: boolean | null;
  lastBackupMsg?: string | null;
  diskFreeGb?: number | null;
  licenseId?: string | null;
}) {
  let settings = await prisma.alertSettings.findUnique({ where: { id: "default" } });
  if (!settings) {
    settings = await prisma.alertSettings.create({ data: { id: "default" } });
  }

  const created: string[] = [];

  if (settings.backupFailed && client.lastBackupOk === false) {
    if (!(await recentDuplicate(client.id, "backup_failed", 120))) {
      const isIntegrity = (client.lastBackupMsg || "").toLowerCase().includes("corromp");
      const type = isIntegrity && settings.integrityFailed ? "integrity" : "backup_failed";
      await prisma.alert.create({
        data: {
          clientId: client.id,
          clientName: client.displayName,
          type,
          level: "critical",
          title: isIntegrity ? "Backup corrompido/incompleto" : "Backup falhou",
          message: client.lastBackupMsg || "Ultimo backup reportou falha.",
        },
      });
      created.push(type);
    }
  }

  if (
    settings.diskLowEnabled &&
    client.diskFreeGb != null &&
    client.diskFreeGb < settings.diskLowGb
  ) {
    if (!(await recentDuplicate(client.id, "disk_low", 360))) {
      await prisma.alert.create({
        data: {
          clientId: client.id,
          clientName: client.displayName,
          type: "disk_low",
          level: client.diskFreeGb < 2 ? "critical" : "warning",
          title: "Disco baixo no destino",
          message: `${client.displayName}: ${client.diskFreeGb.toFixed(1)} GB livres (limite ${settings.diskLowGb} GB).`,
        },
      });
      created.push("disk_low");
    }
  }

  if (settings.licenseExpiringEnabled && client.licenseId) {
    const lic = await prisma.license.findUnique({ where: { id: client.licenseId } });
    if (lic && lic.status !== "revoked") {
      const days = (lic.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      if (days >= 0 && days <= settings.licenseDaysBefore) {
        if (!(await recentDuplicate(client.id, "license_expiring", 24 * 60))) {
          await prisma.alert.create({
            data: {
              clientId: client.id,
              clientName: client.displayName,
              type: "license_expiring",
              level: days <= 2 ? "critical" : "warning",
              title: "Licenca perto do vencimento",
              message: `${lic.customerName}: expira em ~${Math.ceil(days)} dia(s) (${lic.expiresAt.toISOString().slice(0, 10)}).`,
            },
          });
          created.push("license_expiring");
        }
      }
    }
  }

  // Notificacoes push (Android/Chrome PWA)
  if (created.length) {
    try {
      const last = created[created.length - 1];
      await sendPushToAll(
        "Backup Monitor",
        `${client.displayName}: ${created.join(", ")}`,
        "/alerts"
      );
    } catch (e) {
      console.error("PUSH_ALERT", e);
    }
  }

  return created;
}

