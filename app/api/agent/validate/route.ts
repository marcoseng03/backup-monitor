import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseLicenseKey } from "@/lib/license-crypto";

/**
 * Valida se a licenca ainda pode ser usada nesta maquina
 * (revogacao / multi-uso). Offline continua validando assinatura+expiracao localmente.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const key = String(body.key || "").trim();
    const machineId = String(body.machineId || "").trim();

    if (!key || !machineId) {
      return NextResponse.json({ ok: false, error: "Dados incompletos" }, { status: 400 });
    }

    const payload = parseLicenseKey(key);
    if (!payload) {
      return NextResponse.json({ ok: false, valid: false, error: "Chave invalida" });
    }

    const license = await prisma.license.findFirst({
      where: { OR: [{ licenseKey: key }, { publicId: payload.id }] },
      include: { activations: { where: { active: true } } },
    });

    if (!license) {
      // Chave criptograficamente valida mas ainda nao registrada no servidor
      return NextResponse.json({ ok: true, valid: true, registered: false });
    }

    if (license.status === "revoked") {
      return NextResponse.json({ ok: true, valid: false, error: "Licenca revogada" });
    }

    if (new Date() > license.expiresAt) {
      return NextResponse.json({ ok: true, valid: false, error: "Licenca expirada" });
    }

    const mine = license.activations.find((a) => a.machineId === machineId);
    if (mine) {
      return NextResponse.json({ ok: true, valid: true, registered: true });
    }

    if (license.activations.length >= license.maxMachines) {
      return NextResponse.json({
        ok: true,
        valid: false,
        error: "Licenca em uso em outro computador",
      });
    }

    return NextResponse.json({ ok: true, valid: true, registered: true, needsActivation: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false, error: "Erro interno" }, { status: 500 });
  }
}
