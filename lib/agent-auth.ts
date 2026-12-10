import { prisma } from "./db";

/** Valida token do agente (clientCode) enviado no header X-Client-Code */
export async function getClientByCode(code: string | null) {
  if (!code || code.length < 16) return null;
  return prisma.client.findUnique({ where: { clientCode: code } });
}

export function onlineThresholdMs() {
  // Considera offline se nao reportou em 15 minutos
  return 15 * 60 * 1000;
}

export function isOnline(lastSeenAt: Date | null | undefined) {
  if (!lastSeenAt) return false;
  return Date.now() - lastSeenAt.getTime() < onlineThresholdMs();
}

export function diskAlert(freeGb: number | null | undefined, totalGb: number | null | undefined) {
  if (freeGb == null) return null;
  if (freeGb < 5) return "critical"; // menos de 5 GB
  if (totalGb && totalGb > 0 && freeGb / totalGb < 0.1) return "warning"; // < 10%
  if (freeGb < 15) return "warning";
  return null;
}
