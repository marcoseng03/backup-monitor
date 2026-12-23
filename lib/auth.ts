import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

const COOKIE = "bm_session";

export type UserRole = "admin" | "operator" | "viewer";

const ROLE_RANK: Record<string, number> = {
  viewer: 1,
  operator: 2,
  admin: 3,
};

function secretKey() {
  const s = process.env.AUTH_SECRET || "change-me-in-production-use-long-random-string";
  return new TextEncoder().encode(s);
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string, email: string, role: string = "admin") {
  const token = await new SignJWT({ sub: userId, email, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secretKey());

  cookies().set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function destroySession() {
  cookies().set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function getSession() {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return {
      userId: payload.sub as string,
      email: payload.email as string,
      role: (payload.role as string) || "admin",
    };
  } catch {
    return null;
  }
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.adminUser.findUnique({ where: { id: session.userId } });
  if (!user) return null;
  if ((user as any).active === false) return null;
  return user;
}

/** Exige papel minimo: viewer < operator < admin */
export async function requireRole(minRole: UserRole) {
  const user = await requireAdmin();
  if (!user) return null;
  const role = ((user as any).role as string) || "admin";
  if ((ROLE_RANK[role] || 0) < (ROLE_RANK[minRole] || 99)) return null;
  return user;
}

export function can(role: string | null | undefined, action: "view" | "licenses" | "remote" | "users" | "alerts") {
  const r = role || "viewer";
  if (r === "admin") return true;
  if (r === "operator") return action !== "users";
  // viewer
  return action === "view" || action === "alerts";
}

export function isStrongPassword(pw: string): { ok: boolean; msg?: string } {
  if (pw.length < 12) return { ok: false, msg: "Minimo 12 caracteres" };
  if (!/[A-Z]/.test(pw)) return { ok: false, msg: "Inclua letra maiuscula" };
  if (!/[a-z]/.test(pw)) return { ok: false, msg: "Inclua letra minuscula" };
  if (!/[0-9]/.test(pw)) return { ok: false, msg: "Inclua numero" };
  if (!/[^A-Za-z0-9]/.test(pw)) return { ok: false, msg: "Inclua caractere especial" };
  return { ok: true };
}
