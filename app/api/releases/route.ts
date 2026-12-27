import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import fs from "fs";
import path from "path";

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

function listBundledArtifacts() {
  const dir = path.join(process.cwd(), "public", "releases");
  const items: { name: string; path: string; sizeMb: number }[] = [];
  try {
    if (!fs.existsSync(dir)) return items;
    for (const name of fs.readdirSync(dir)) {
      if (!/\.(zip|exe)$/i.test(name)) continue;
      const full = path.join(dir, name);
      const st = fs.statSync(full);
      if (!st.isFile()) continue;
      items.push({
        name,
        path: `/releases/${name}`,
        sizeMb: Math.round((st.size / (1024 * 1024)) * 100) / 100,
      });
    }
  } catch {
    /* ignore */
  }
  items.sort((a, b) => a.name.localeCompare(b.name));
  return items;
}

export async function GET(req: Request) {
  const rel = await getOrCreate();
  const url = new URL(req.url);
  const origin = url.origin;
  let hidden: string[] = [];
  try {
    hidden = JSON.parse((rel as any).hiddenArtifacts || "[]");
    if (!Array.isArray(hidden)) hidden = [];
  } catch {
    hidden = [];
  }
  const allArtifacts = listBundledArtifacts();
  const artifacts = allArtifacts.filter((a) => !hidden.includes(a.name));

  return NextResponse.json({
    version: rel.version,
    downloadUrl: rel.downloadUrl,
    notes: rel.notes,
    mandatory: rel.mandatory,
    autoUpdateEnabled: (rel as any).autoUpdateEnabled ?? false,
    autoUpdateHour: (rel as any).autoUpdateHour ?? 4,
    autoUpdateMinute: (rel as any).autoUpdateMinute ?? 0,
    lastAutoUpdateAt: (rel as any).lastAutoUpdateAt ?? null,
    artifacts,
    hiddenArtifacts: hidden,
    suggestedUrls: artifacts.map((a) => `${origin}${a.path}`),
  });
}

export async function PUT(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const data = {
    version: String(body.version || "1.2.0"),
    downloadUrl: String(body.downloadUrl || ""),
    notes: body.notes ? String(body.notes) : null,
    mandatory: !!body.mandatory,
    autoUpdateEnabled: !!body.autoUpdateEnabled,
    autoUpdateHour: Number(body.autoUpdateHour ?? 4),
    autoUpdateMinute: Number(body.autoUpdateMinute ?? 0),
  };

  const rel = await prisma.appRelease.upsert({
    where: { id: "current" },
    create: { id: "current", ...data },
    update: data,
  });
  return NextResponse.json({ ok: true, release: rel });
}


/** Oculta artefato da lista. Na Vercel o arquivo so some do Git com push removendo public/releases/nome. */
export async function DELETE(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const name = String(url.searchParams.get("name") || "").trim();
  if (!name || name.includes("..") || name.includes("/") || name.includes("\\")) {
    return NextResponse.json({ error: "nome invalido" }, { status: 400 });
  }

  const rel = await getOrCreate();
  let hidden: string[] = [];
  try {
    hidden = JSON.parse((rel as any).hiddenArtifacts || "[]");
    if (!Array.isArray(hidden)) hidden = [];
  } catch {
    hidden = [];
  }
  if (!hidden.includes(name)) hidden.push(name);

  // tenta apagar do disco (funciona em local / nao na Vercel read-only)
  let deletedFromDisk = false;
  try {
    const full = path.join(process.cwd(), "public", "releases", name);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
      deletedFromDisk = true;
    }
  } catch {
    deletedFromDisk = false;
  }

  let downloadUrl = rel.downloadUrl || "";
  if (downloadUrl.includes(name)) {
    downloadUrl = "";
  }

  await prisma.appRelease.update({
    where: { id: "current" },
    data: {
      hiddenArtifacts: JSON.stringify(hidden),
      downloadUrl,
    } as any,
  });

  return NextResponse.json({
    ok: true,
    deletedFromDisk,
    hidden,
    message: deletedFromDisk
      ? "Arquivo removido do disco e ocultado da lista."
      : "Ocultado da lista. Na Vercel, remova tambem do Git: public/releases/" +
        name +
        " e faca push.",
  });
}
