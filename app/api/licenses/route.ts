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
      clients: { select: { id: true, displayName: true, lastSeenAt: true } },
    },
  });
  return NextResponse.json({ licenses });
}

export async function POST(req: Request) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  try {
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
      },
    });

    return NextResponse.json({ license, key: licenseKey });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Erro ao gerar licenca" }, { status: 500 });
  }
}
