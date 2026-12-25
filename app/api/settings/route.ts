import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

const DEFAULT_ROLES = [
  { key: "admin", name: "Administrador", rank: 3, perms: ["view", "licenses", "remote", "users", "alerts"], system: true },
  { key: "operator", name: "Operador", rank: 2, perms: ["view", "licenses", "remote", "alerts"], system: true },
  { key: "viewer", name: "Visualizador", rank: 1, perms: ["view", "alerts"], system: true },
];

async function getSettings() {
  let row = await prisma.systemSettings.findUnique({ where: { id: "main" } }).catch(() => null);
  if (!row) {
    try {
      row = await prisma.systemSettings.create({
        data: { id: "main", maxLicenseCreators: 5, customRolesJson: "[]" },
      });
    } catch {
      row = { id: "main", maxLicenseCreators: 5, customRolesJson: "[]" } as any;
    }
  }
  let custom: any[] = [];
  try {
    custom = JSON.parse((row as any).customRolesJson || "[]");
    if (!Array.isArray(custom)) custom = [];
  } catch {
    custom = [];
  }
  const roles = [...DEFAULT_ROLES, ...custom.filter((r) => r && r.key && !DEFAULT_ROLES.some((d) => d.key === r.key))];
  return {
    maxLicenseCreators: (row as any).maxLicenseCreators ?? 5,
    roles,
    customRoles: custom,
  };
}

export async function GET() {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  try {
    const s = await getSettings();
    return NextResponse.json(s);
  } catch (e: any) {
    return NextResponse.json({
      maxLicenseCreators: 5,
      roles: DEFAULT_ROLES,
      customRoles: [],
      warning: e?.message || "SystemSettings ainda nao existe — rode prisma db push",
    });
  }
}

export async function PATCH(req: Request) {
  const admin = await requireRole("admin");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const data: any = {};
  if (body.maxLicenseCreators != null) {
    const n = Math.max(1, Math.min(100, Number(body.maxLicenseCreators) || 5));
    data.maxLicenseCreators = n;
  }
  if (Array.isArray(body.customRoles)) {
    data.customRolesJson = JSON.stringify(body.customRoles);
  }
  try {
    const row = await prisma.systemSettings.upsert({
      where: { id: "main" },
      create: {
        id: "main",
        maxLicenseCreators: data.maxLicenseCreators ?? 5,
        customRolesJson: data.customRolesJson ?? "[]",
      },
      update: data,
    });
    return NextResponse.json({ ok: true, settings: await getSettings() });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Falha ao salvar. Rode prisma db push." }, { status: 500 });
  }
}
