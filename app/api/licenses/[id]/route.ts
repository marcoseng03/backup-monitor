import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { makePayload, signPayload } from "@/lib/license-crypto";

type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json();
  const action = String(body.action || "");

  const license = await prisma.license.findUnique({ where: { id: params.id } });
  if (!license) return NextResponse.json({ error: "Licenca nao encontrada" }, { status: 404 });

  if (action === "revoke") {
    await prisma.$transaction([
      prisma.license.update({
        where: { id: params.id },
        data: { status: "revoked", pushKeyToClients: false },
      }),
      prisma.activation.updateMany({
        where: { licenseId: params.id },
        data: { active: false },
      }),
    ]);
    return NextResponse.json({
      ok: true,
      status: "revoked",
      message:
        "Licenca revogada. Clientes com app online serao bloqueados no proximo heartbeat (~1 min).",
    });
  }

  if (action === "renew") {
    // Nova validade a partir de hoje
    let days = Number(body.days);
    if (!Number.isFinite(days)) days = license.days || 365;
    // 0 = indeterminado
    const payload = makePayload({
      licenseId: license.publicId,
      days: days,
      customer: license.customerName,
      note: license.note || "",
      maxActivations: license.maxMachines || 1,
    });
    const newKey = signPayload(payload);
    const expiresAt = new Date(payload.exp + "T23:59:59Z");

    const updated = await prisma.license.update({
      where: { id: params.id },
      data: {
        licenseKey: newKey,
        days: payload.days,
        expiresAt,
        status: "active",
        pushKeyToClients: true,
      },
      include: { activations: { where: { active: true } }, clients: true },
    });

    return NextResponse.json({
      ok: true,
      license: updated,
      key: newKey,
      message:
        "Licenca renovada. Nova chave sera enviada automaticamente aos apps online no proximo heartbeat.",
    });
  }

  if (action === "reactivate") {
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

    return NextResponse.json({ ok: true, license: updated });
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
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const license = await prisma.license.findUnique({
    where: { id: params.id },
    include: { activations: true, clients: true },
  });
  if (!license) return NextResponse.json({ error: "Nao encontrada" }, { status: 404 });
  return NextResponse.json({ license });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const license = await prisma.license.findUnique({ where: { id: params.id } });
  if (!license) return NextResponse.json({ error: "Licenca nao encontrada" }, { status: 404 });

  await prisma.client.updateMany({
    where: { licenseId: params.id },
    data: { licenseId: null },
  });
  await prisma.license.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
