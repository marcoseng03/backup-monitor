import { prisma } from "@/lib/db";

const OWNER_EMAIL = (process.env.OWNER_EMAIL || "marcosg13@gmail.com").toLowerCase();

export function isOwnerEmail(email?: string | null) {
  return (email || "").toLowerCase() === OWNER_EMAIL;
}

/**
 * Retorna filtro Prisma para Client conforme o usuario.
 * Dono / seeAllGroups / admin com seeAllGroups: sem filtro.
 * Demais: so clientes dos grupos em que e membro (ou groupId null se nenhum grupo — lista vazia).
 */
export async function clientGroupWhere(user: {
  id: string;
  email?: string | null;
  role?: string | null;
  seeAllGroups?: boolean | null;
}) {
  if (isOwnerEmail(user.email) || user.seeAllGroups) {
    return {};
  }
  // admin legado sem flag: se role admin e sem memberships, ve tudo (compat)
  const memberships = await prisma.groupMember.findMany({
    where: { userId: user.id },
    select: { groupId: true },
  });
  if (memberships.length === 0) {
    if (user.role === "admin") return {};
    // sem grupo e nao admin: nao ve clientes
    return { id: { in: [] } };
  }
  return { groupId: { in: memberships.map((m) => m.groupId) } };
}

export async function userGroupIds(userId: string): Promise<string[]> {
  const rows = await prisma.groupMember.findMany({
    where: { userId },
    select: { groupId: true },
  });
  return rows.map((r) => r.groupId);
}
