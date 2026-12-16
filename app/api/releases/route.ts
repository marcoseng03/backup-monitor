import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function getOrCreate() {
  let rel = await prisma.appRelease.findUnique({ where: { id: "current" } });
  if (!rel) {
    rel = await prisma.appRelease.create({
      data: { id: "current", version: "1.2.0", downloadUrl: "", notes: "" },
    });
  }
  return rel;
}

export async function GET() {
  const rel = await getOrCreate();
  return NextResponse.json({
    version: rel.version,
    downloadUrl: rel.downloadUrl,
    notes: rel.notes,
    mandatory: rel.mandatory,
  });
}

export async function PUT(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const rel = await prisma.appRelease.upsert({
    where: { id: "current" },
    create: {
      id: "current",
      version: String(body.version || "1.2.0"),
      downloadUrl: String(body.downloadUrl || ""),
      notes: body.notes ? String(body.notes) : null,
      mandatory: !!body.mandatory,
    },
    update: {
      version: String(body.version || "1.2.0"),
      downloadUrl: String(body.downloadUrl || ""),
      notes: body.notes ? String(body.notes) : null,
      mandatory: !!body.mandatory,
    },
  });
  return NextResponse.json({ ok: true, release: rel });
}
