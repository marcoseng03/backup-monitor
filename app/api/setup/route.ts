import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, isStrongPassword } from "@/lib/auth";

/**
 * Setup inicial do admin (uma unica vez).
 *
 * POST /api/setup
 * Headers: x-setup-secret: valor de SETUP_SECRET (env)
 * Body: { "email": "...", "password": "...", "name": "Administrador" }
 *
 * So funciona se AINDA NAO existir nenhum AdminUser.
 * Depois do primeiro admin, esta rota passa a responder 403.
 */
export async function POST(req: Request) {
  try {
    const setupSecret = process.env.SETUP_SECRET || "";
    const headerSecret = req.headers.get("x-setup-secret") || "";

    if (!setupSecret || headerSecret !== setupSecret) {
      return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
    }

    const count = await prisma.adminUser.count();
    if (count > 0) {
      return NextResponse.json(
        { error: "Setup ja foi concluido. Admin ja existe." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "Administrador").trim();

    if (!email || !password) {
      return NextResponse.json({ error: "email e password obrigatorios" }, { status: 400 });
    }

    const strength = isStrongPassword(password);
    if (!strength.ok) {
      return NextResponse.json({ error: strength.msg }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.adminUser.create({
      data: { email, passwordHash, name },
    });

    return NextResponse.json({
      ok: true,
      message: "Admin criado com sucesso. Voce ja pode fazer login.",
      email: user.email,
    });
  } catch (e: any) {
    console.error("SETUP_ERROR", e);
    return NextResponse.json(
      {
        error: "Erro interno no setup",
        detail: process.env.NODE_ENV === "development" ? String(e?.message || e) : undefined,
      },
      { status: 500 }
    );
  }
}

/** Diagnostico leve (sem dados sensiveis) */
export async function GET(req: Request) {
  const setupSecret = process.env.SETUP_SECRET || "";
  const headerSecret = req.headers.get("x-setup-secret") || "";
  if (!setupSecret || headerSecret !== setupSecret) {
    return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  }

  try {
    const admins = await prisma.adminUser.count();
    const licenses = await prisma.license.count();
    const clients = await prisma.client.count();
    return NextResponse.json({
      ok: true,
      database: "connected",
      adminCount: admins,
      licenseCount: licenses,
      clientCount: clients,
      setupDone: admins > 0,
    });
  } catch (e: any) {
    console.error("SETUP_DIAG_ERROR", e);
    return NextResponse.json(
      {
        ok: false,
        database: "error",
        detail: String(e?.message || e),
      },
      { status: 500 }
    );
  }
}
