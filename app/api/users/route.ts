import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole, hashPassword, isStrongPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const users = await prisma.adminUser.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "Usuario").trim();
  const password = String(body.password || "");
  const role = ["admin", "operator", "viewer"].includes(body.role) ? body.role : "viewer";

  if (!email || !password) {
    return NextResponse.json({ error: "E-mail e senha obrigatorios" }, { status: 400 });
  }
  const strength = isStrongPassword(password);
  if (!strength.ok) {
    return NextResponse.json({ error: strength.msg }, { status: 400 });
  }

  const exists = await prisma.adminUser.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json({ error: "E-mail ja cadastrado" }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.adminUser.create({
    data: { email, name, passwordHash, role, active: true },
    select: { id: true, email: true, name: true, role: true, active: true },
  });
  return NextResponse.json({ ok: true, user });
}

export async function PATCH(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });

  const data: any = {};
  if (body.name != null) data.name = String(body.name);
  if (body.role && ["admin", "operator", "viewer"].includes(body.role)) data.role = body.role;
  if (body.active != null) data.active = !!body.active;
  if (body.password) {
    const strength = isStrongPassword(String(body.password));
    if (!strength.ok) return NextResponse.json({ error: strength.msg }, { status: 400 });
    data.passwordHash = await hashPassword(String(body.password));
  }

  const user = await prisma.adminUser.update({
    where: { id },
    data,
    select: { id: true, email: true, name: true, role: true, active: true },
  });
  return NextResponse.json({ ok: true, user });
}

export async function DELETE(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });
  if (id === admin.id) {
    return NextResponse.json({ error: "Nao e permitido excluir a si mesmo" }, { status: 400 });
  }
  await prisma.adminUser.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
