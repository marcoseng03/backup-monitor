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

  if (action === "reactivate") {
    // Reabre a licenca (chave continua a mesma)
    const now = new Date();
    const status = now > license.expiresAt ? "expired" : "issued";
    await prisma.license.update({
      where: { id: params.id },
      data: { status: status === "expired" ? "issued" : "active" },
    });
    // Se estava expirada no calendario, ainda assim permite reativar registro admin;
    // a validacao de data continua na chave/servidor.
    await prisma.license.update({
      where: { id: params.id },
      data: { status: "active" },
    });
    return NextResponse.json({ ok: true, status: "active" });
  }

  if (action === "update") {
    const customerName = body.customerName != null ? String(body.customerName).trim() : undefined;
    const customerEmail =
      body.customerEmail != null ? String(body.customerEmail).trim() || null : undefined;
    const note = body.note != null ? String(body.note).trim() || null : undefined;

    if (customerName !== undefined && !customerName) {
      return NextResponse.json({ error: "Nome do cliente obrigatorio" }, { status: 400 });
    }

    const updated = await prisma.license.update({
      where: { id: params.id },
      data: {
        ...(customerName !== undefined ? { customerName } : {}),
        ...(customerEmail !== undefined ? { customerEmail } : {}),
        ...(note !== undefined ? { note } : {}),
      },
      include: { activations: { where: { active: true } } },
    });

    return NextResponse.json({
      ok: true,
      license: updated,
      hint:
        "Dados administrativos atualizados. A chave BS-1... nao muda: o nome embutido nela e o da geracao original.",
    });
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

export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const license = await prisma.license.findUnique({ where: { id: params.id } });
  if (!license) return NextResponse.json({ error: "Licenca nao encontrada" }, { status: 404 });

  // Desvincula clientes antes de apagar
  await prisma.client.updateMany({
    where: { licenseId: params.id },
    data: { licenseId: null },
  });
  await prisma.license.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
