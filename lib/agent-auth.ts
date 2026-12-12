import { prisma } from "./db";

/** Valida token do agente (clientCode) enviado no header X-Client-Code */
export async function getClientByCode(code: string | null) {
  if (!code || code.length < 16) return null;
  return prisma.client.findUnique({ where: { clientCode: code } });
}

/** Offline se o app nao enviou heartbeat neste intervalo.
 *  Nao indica se o Windows esta ligado — so se o Backup System reportou.
 */
export function onlineThresholdMs() {
  return 2 * 60 * 1000; // 2 minutos
}

export function isOnline(lastSeenAt: Date | null | undefined) {
  if (!lastSeenAt) return false;
  return Date.now() - lastSeenAt.getTime() < onlineThresholdMs();
}

export function diskAlert(freeGb: number | null | undefined, totalGb: number | null | undefined) {
  if (freeGb == null) return null;
  if (freeGb < 5) return "critical";
  if (totalGb && totalGb > 0 && freeGb / totalGb < 0.1) return "warning";
  if (freeGb < 15) return "warning";
  return null;
}
