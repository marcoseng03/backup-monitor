import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { makePayload, signPayload, randomPublicId } from "@/lib/license-crypto";

export async function GET() {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const licenses = await prisma.license.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      activations: { where: { active: true } },
      clients: { select: { id: true, displayName: true, machineId: true, lastSeenAt: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      clientLicenses: { include: { client: { select: { id: true, displayName: true, machineId: true } } } },
    },
  });
  const me = await prisma.adminUser.findUnique({ where: { id: admin.id } });
  const usedByMe = await prisma.license.count({ where: { createdById: admin.id } });
  return NextResponse.json({
    licenses,
    myQuota: {
      max: me?.maxLicensesCreate ?? null,
      used: usedByMe,
      unlimited: me?.maxLicensesCreate == null,
    },
  });
}

export async function POST(req: Request) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  try {
    // Cota por usuario: null=ilimitado, 0=bloqueado, N=limite
    const me = await prisma.adminUser.findUnique({ where: { id: admin.id } });
    const quota = me?.maxLicensesCreate;
    if (quota === 0) {
      return NextResponse.json({ error: "Seu usuario nao tem permissao para gerar licencas (cota 0)." }, { status: 403 });
    }
    if (quota != null && quota > 0) {
      const used = await prisma.license.count({ where: { createdById: admin.id } });
      if (used >= quota) {
        return NextResponse.json({
          error: `Cota de licencas esgotada para seu usuario (${used}/${quota}).`,
        }, { status: 403 });
      }
    }

    const body = await req.json();
    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").trim() || null;
    const note = String(body.note || "").trim() || null;
    const days = Number(body.days ?? 365);
    const maxMachines = Math.max(1, Number(body.maxMachines ?? 1));

    if (!customerName) {
      return NextResponse.json({ error: "Nome do cliente obrigatorio" }, { status: 400 });
    }

    const publicId = randomPublicId();
    const payload = makePayload({
      licenseId: publicId,
      days: Number.isFinite(days) ? days : 365,
      customer: customerName,
      note: note || "",
      maxActivations: maxMachines,
    });
    const licenseKey = signPayload(payload);
    const expiresAt = new Date(payload.exp + "T23:59:59Z");

    const license = await prisma.license.create({
      data: {
        licenseKey,
        publicId,
        customerName,
        customerEmail,
        note,
        days: payload.days,
        expiresAt,
        status: "issued",
        maxMachines,
        createdById: admin.id,
      },
    });

    return NextResponse.json({ license, key: licenseKey });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Erro ao gerar licenca" }, { status: 500 });
  }
}
