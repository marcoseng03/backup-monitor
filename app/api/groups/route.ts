import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const owner = isOwnerEmail(admin.email) || !!(admin as any).seeAllGroups;
  let groups;
  if (owner || (admin as any).role === "admin") {
    groups = await prisma.clientGroup.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { clients: true, members: true } },
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });
  } else {
    const memberships = await prisma.groupMember.findMany({
      where: { userId: admin.id },
      select: { groupId: true },
    });
    const ids = memberships.map((m) => m.groupId);
    groups = await prisma.clientGroup.findMany({
      where: { id: { in: ids } },
      orderBy: { name: "asc" },
      include: {
        _count: { select: { clients: true, members: true } },
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });
  }

  return NextResponse.json({ groups, canManage: owner || (admin as any).role === "admin" });
}

export async function POST(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Nome obrigatorio" }, { status: 400 });
  const description = String(body.description || "").trim() || null;
  const color = String(body.color || "").trim() || null;

  const group = await prisma.clientGroup.create({
    data: { name, description, color },
  });
  return NextResponse.json({ ok: true, group });
}

export async function PATCH(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });

  const data: any = {};
  if (body.name != null) data.name = String(body.name).trim();
  if (body.description != null) data.description = String(body.description).trim() || null;
  if (body.color != null) data.color = String(body.color).trim() || null;

  // assign clients
  if (Array.isArray(body.clientIds)) {
    await prisma.client.updateMany({
      where: { groupId: id },
      data: { groupId: null },
    });
    if (body.clientIds.length) {
      await prisma.client.updateMany({
        where: { id: { in: body.clientIds.map(String) } },
        data: { groupId: id },
      });
    }
  }

  // set single client group
  if (body.setClientId) {
    await prisma.client.update({
      where: { id: String(body.setClientId) },
      data: { groupId: body.groupId === null ? null : id },
    });
  }

  // members
  if (Array.isArray(body.memberUserIds)) {
    await prisma.groupMember.deleteMany({ where: { groupId: id } });
    for (const uid of body.memberUserIds) {
      await prisma.groupMember.create({
        data: { groupId: id, userId: String(uid) },
      });
    }
  }
  if (body.addMemberUserId) {
    await prisma.groupMember.upsert({
      where: {
        userId_groupId: { userId: String(body.addMemberUserId), groupId: id },
      },
      create: { userId: String(body.addMemberUserId), groupId: id },
      update: {},
    });
  }
  if (body.removeMemberUserId) {
    await prisma.groupMember.deleteMany({
      where: { groupId: id, userId: String(body.removeMemberUserId) },
    });
  }

  if (Object.keys(data).length) {
    await prisma.clientGroup.update({ where: { id }, data });
  }

  const group = await prisma.clientGroup.findUnique({
    where: { id },
    include: {
      _count: { select: { clients: true, members: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  return NextResponse.json({ ok: true, group });
}

export async function DELETE(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });
  await prisma.client.updateMany({ where: { groupId: id }, data: { groupId: null } });
  await prisma.clientGroup.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
