import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseLicenseKey } from "@/lib/license-crypto";

/**
 * Ativacao online da licenca (anti multi-uso).
 * Body: { key, machineId, machineName? }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const key = String(body.key || "").trim();
    const machineId = String(body.machineId || "").trim();
    const machineName = String(body.machineName || "").trim() || null;

    if (!key || !machineId) {
      return NextResponse.json({ ok: false, error: "key e machineId obrigatorios" }, { status: 400 });
    }

    const payload = parseLicenseKey(key);
    if (!payload) {
      return NextResponse.json({ ok: false, error: "Chave invalida ou adulterada" }, { status: 400 });
    }

    // Expiracao local
    const exp = new Date(payload.exp + "T23:59:59Z");
    if (new Date() > exp) {
      return NextResponse.json({ ok: false, error: "Licenca expirada" }, { status: 403 });
    }

    let license = await prisma.license.findFirst({
      where: { OR: [{ licenseKey: key }, { publicId: payload.id }] },
      include: { activations: { where: { active: true } } },
    });

    // Se a chave e valida mas ainda nao esta no banco (gerada offline), registra
    if (!license) {
      license = await prisma.license.create({
        data: {
          licenseKey: key,
          publicId: payload.id,
          customerName: payload.cus || "Cliente",
          note: payload.note || null,
          days: payload.days,
          expiresAt: exp,
          status: "issued",
          maxMachines: payload.max || 1,
        },
        include: { activations: { where: { active: true } } },
      });
    }

    if (license.status === "revoked") {
      return NextResponse.json({ ok: false, error: "Licenca revogada pelo administrador" }, { status: 403 });
    }

    // Ja ativada nesta mesma maquina?
    const existingHere = license.activations.find((a) => a.machineId === machineId);
    if (existingHere) {
      await prisma.activation.update({
        where: { id: existingHere.id },
        data: { lastSeenAt: new Date(), machineName: machineName || existingHere.machineName },
      });
      await prisma.license.update({ where: { id: license.id }, data: { status: "active" } });
      return NextResponse.json({
        ok: true,
        message: "Licenca ja ativa nesta maquina",
        publicId: license.publicId,
        expiresAt: license.expiresAt,
        customerName: license.customerName,
      });
    }

    // Outra maquina ja usa e atingiu limite?
    if (license.activations.length >= license.maxMachines) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Esta licenca ja esta em uso em outro computador. " +
            "Solicite ao administrador a liberacao ou uma nova licenca.",
        },
        { status: 409 }
      );
    }

    await prisma.activation.create({
      data: {
        licenseId: license.id,
        machineId,
        machineName,
        active: true,
      },
    });
    await prisma.license.update({ where: { id: license.id }, data: { status: "active" } });

    return NextResponse.json({
      ok: true,
      message: "Licenca ativada com sucesso",
      publicId: license.publicId,
      expiresAt: license.expiresAt,
      customerName: license.customerName,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false, error: "Erro interno" }, { status: 500 });
  }
}
