import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json();
  const action = String(body.action || "");

  const license = await prisma.license.findUnique({ where: { id: params.id } });
  if (!license) return NextResponse.json({ error: "Licenca nao encontrada" }, { status: 404 });

  if (action === "revoke") {
    await prisma.$transaction([
      prisma.license.update({
        where: { id: params.id },
        data: { status: "revoked" },
      }),
      prisma.activation.updateMany({
        where: { licenseId: params.id },
        data: { active: false },
      }),
    ]);
    return NextResponse.json({ ok: true, status: "revoked" });
  }

  if (action === "activate") {
    // Reabilita registro (nao libera maquina automaticamente)
    await prisma.license.update({
      where: { id: params.id },
      data: { status: license.status === "revoked" ? "issued" : "active" },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "deactivate_machine") {
    const machineId = String(body.machineId || "");
    if (!machineId) return NextResponse.json({ error: "machineId obrigatorio" }, { status: 400 });
    await prisma.activation.updateMany({
      where: { licenseId: params.id, machineId },
      data: { active: false },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acao invalida" }, { status: 400 });
}

export async function GET(_req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const license = await prisma.license.findUnique({
    where: { id: params.id },
    include: { activations: true, clients: true },
  });
  if (!license) return NextResponse.json({ error: "Nao encontrada" }, { status: 404 });
  return NextResponse.json({ license });
}
