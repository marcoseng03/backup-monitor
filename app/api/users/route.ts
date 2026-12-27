import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole, hashPassword, isStrongPassword } from "@/lib/auth";


async function countLicenseCreators() {
  return prisma.adminUser.count({
    where: { active: true, role: { in: ["admin", "operator"] } },
  });
}

async function getMaxLicenseCreators() {
  try {
    const row = await prisma.systemSettings.findUnique({ where: { id: "main" } });
    return row?.maxLicenseCreators ?? 5;
  } catch {
    return 5;
  }
}

const OWNER_EMAIL = (process.env.OWNER_EMAIL || "marcosg13@gmail.com").toLowerCase();

function isOwnerEmail(email: string | null | undefined) {
  return (email || "").toLowerCase() === OWNER_EMAIL;
}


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
      maxLicensesCreate: true,
      seeAllGroups: true,
      createdAt: true,
      groupMemberships: {
        select: { groupId: true, group: { select: { id: true, name: true } } },
      },
    },
  });
  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      isOwner: isOwnerEmail(u.email),
      groupIds: (u.groupMemberships || []).map((m: any) => m.groupId),
      groups: (u.groupMemberships || []).map((m: any) => m.group),
    })),
    ownerEmail: OWNER_EMAIL,
  });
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
  let maxLicensesCreate: number | null = null;
  if (body.maxLicensesCreate === 0 || body.maxLicensesCreate === "0") maxLicensesCreate = 0;
  else if (body.maxLicensesCreate != null && body.maxLicensesCreate !== "" && body.maxLicensesCreate !== "unlimited") {
    maxLicensesCreate = Math.max(0, Math.min(100000, Number(body.maxLicensesCreate)));
  }
  // viewer default 0 licenses unless specified
  if (role === "viewer" && body.maxLicensesCreate === undefined) maxLicensesCreate = 0;
  if ((role === "admin" || role === "operator") && body.maxLicensesCreate === undefined) maxLicensesCreate = null;

  const user = await prisma.adminUser.create({
    data: { email, name, passwordHash, role, active: true, maxLicensesCreate },
    select: { id: true, email: true, name: true, role: true, active: true, maxLicensesCreate: true },
  });
  return NextResponse.json({ ok: true, user });
}

export async function PATCH(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });

  const target = await prisma.adminUser.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "Usuario nao encontrado" }, { status: 404 });
  if (isOwnerEmail(target.email)) {
    // Dono: nao desativa, nao rebaixa role, nao exclui (delete e outra rota)
    if (body.active === false) {
      return NextResponse.json({ error: "O usuario dono nao pode ser desativado." }, { status: 403 });
    }
    if (body.role && body.role !== "admin") {
      return NextResponse.json({ error: "O usuario dono deve permanecer como admin." }, { status: 403 });
    }
  }

  const data: any = {};
  if (body.name != null) data.name = String(body.name);
  if (body.role && ["admin", "operator", "viewer"].includes(body.role)) {
    data.role = body.role;
  }
  if (body.role && !["admin", "operator", "viewer"].includes(body.role)) {
    // perfil customizado (chave livre)
    data.role = String(body.role).slice(0, 40);
  }
  if (body.active != null) data.active = !!body.active;
  if (body.seeAllGroups != null) {
    data.seeAllGroups = !!body.seeAllGroups;
  }
  if (body.maxLicensesCreate !== undefined) {
    if (body.maxLicensesCreate === null || body.maxLicensesCreate === "" || body.maxLicensesCreate === "unlimited") {
      data.maxLicensesCreate = null;
    } else {
      data.maxLicensesCreate = Math.max(0, Math.min(100000, Number(body.maxLicensesCreate)));
    }
  }
  if (body.password) {
    const strength = isStrongPassword(String(body.password));
    if (!strength.ok) return NextResponse.json({ error: strength.msg }, { status: 400 });
    data.passwordHash = await hashPassword(String(body.password));
  }

  if (Array.isArray(body.groupIds)) {
    await prisma.groupMember.deleteMany({ where: { userId: id } });
    for (const gid of body.groupIds) {
      if (!gid) continue;
      try {
        await prisma.groupMember.create({
          data: { userId: id, groupId: String(gid) },
        });
      } catch (e) {
        console.error("groupMember create", e);
      }
    }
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
  const target = await prisma.adminUser.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "Usuario nao encontrado" }, { status: 404 });
  if (isOwnerEmail(target.email)) {
    return NextResponse.json({ error: "O usuario dono do sistema nao pode ser excluido." }, { status: 403 });
  }
  if (id === admin.id) {
    return NextResponse.json({ error: "Nao e permitido excluir a si mesmo" }, { status: 400 });
  }
  await prisma.adminUser.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
