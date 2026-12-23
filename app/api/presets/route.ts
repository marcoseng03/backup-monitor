import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SEED = [
  {
    name: "Padrao MySQL",
    kind: "mysql",
    description: "Template MySQL — ajuste host, senha e mysqldump no cliente",
    config: {
      destination_type: "local",
      destination: "D:\\\\BACKUPS",
      sources: [],
      databases: [
        {
          type: "mysql",
          name: "principal",
          host: "localhost",
          port: 3306,
          user: "root",
          password: "",
          database: "nome_do_banco",
          tool_path: "C:\\\\Program Files\\\\MySQL\\\\MySQL Server 8.0\\\\bin\\\\mysqldump.exe",
        },
      ],
      retention_files_days: 7,
      retention_databases_days: 14,
      verify_backup: true,
      schedule_files: { frequency: "daily", hour: 2, minute: 0, every_hours: 1, enabled: true, active: true },
      schedule_databases: { frequency: "daily", hour: 3, minute: 30, every_hours: 1, enabled: true, active: true },
      apply_windows_schedule: true,
    },
  },
  {
    name: "Padrao SQL Server",
    kind: "mssql",
    description: "Template SQL Server (sqlcmd / caminho da ferramenta no PC)",
    config: {
      destination_type: "local",
      destination: "D:\\\\BACKUPS",
      sources: [],
      databases: [
        {
          type: "mssql",
          name: "principal",
          host: "localhost",
          port: 1433,
          user: "sa",
          password: "",
          database: "nome_do_banco",
          tool_path: "C:\\\\Program Files\\\\Microsoft SQL Server\\\\Client SDK\\\\ODBC\\\\170\\\\Tools\\\\Binn\\\\SQLCMD.EXE",
        },
      ],
      retention_files_days: 7,
      retention_databases_days: 14,
      verify_backup: true,
      schedule_files: { frequency: "daily", hour: 2, minute: 0, every_hours: 1, enabled: true, active: true },
      schedule_databases: { frequency: "daily", hour: 3, minute: 30, every_hours: 1, enabled: true, active: true },
      apply_windows_schedule: true,
    },
  },
  {
    name: "Padrao Oracle",
    kind: "oracle",
    description: "Template Oracle (expdp/exp no caminho da ferramenta)",
    config: {
      destination_type: "local",
      destination: "D:\\\\BACKUPS",
      sources: [],
      databases: [
        {
          type: "oracle",
          name: "ORCL",
          host: "localhost",
          port: 1521,
          user: "system",
          password: "",
          database: "ORCL",
          tool_path: "C:\\\\app\\\\oracle\\\\product\\\\19.0.0\\\\dbhome_1\\\\bin\\\\exp.exe",
        },
      ],
      retention_files_days: 7,
      retention_databases_days: 14,
      verify_backup: true,
      schedule_files: { frequency: "daily", hour: 2, minute: 0, every_hours: 1, enabled: true, active: true },
      schedule_databases: { frequency: "daily", hour: 3, minute: 30, every_hours: 1, enabled: true, active: true },
      apply_windows_schedule: true,
    },
  },
  {
    name: "Padrao Firebird",
    kind: "firebird",
    description: "Template Firebird (gbak)",
    config: {
      destination_type: "local",
      destination: "D:\\\\BACKUPS",
      sources: [],
      databases: [
        {
          type: "firebird",
          name: "principal",
          host: "localhost",
          port: 3050,
          user: "SYSDBA",
          password: "masterkey",
          database: "C:\\\\dados\\\\banco.fdb",
          tool_path: "C:\\\\Program Files\\\\Firebird\\\\Firebird_3_0\\\\gbak.exe",
        },
      ],
      retention_files_days: 7,
      retention_databases_days: 14,
      verify_backup: true,
      schedule_files: { frequency: "daily", hour: 2, minute: 0, every_hours: 1, enabled: true, active: true },
      schedule_databases: { frequency: "daily", hour: 3, minute: 30, every_hours: 1, enabled: true, active: true },
      apply_windows_schedule: true,
    },
  },
  {
    name: "Padrao PostgreSQL",
    kind: "postgres",
    description: "Template PostgreSQL (pg_dump)",
    config: {
      destination_type: "local",
      destination: "D:\\\\BACKUPS",
      sources: [],
      databases: [
        {
          type: "postgres",
          name: "principal",
          host: "localhost",
          port: 5432,
          user: "postgres",
          password: "",
          database: "nome_do_banco",
          tool_path: "C:\\\\Program Files\\\\PostgreSQL\\\\16\\\\bin\\\\pg_dump.exe",
        },
      ],
      retention_files_days: 7,
      retention_databases_days: 14,
      verify_backup: true,
      schedule_files: { frequency: "daily", hour: 2, minute: 0, every_hours: 1, enabled: true, active: true },
      schedule_databases: { frequency: "daily", hour: 3, minute: 30, every_hours: 1, enabled: true, active: true },
      apply_windows_schedule: true,
    },
  },
];

export async function GET() {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  let presets = await prisma.configPreset.findMany({ orderBy: { name: "asc" } });
  if (presets.length === 0) {
    for (const s of SEED) {
      await prisma.configPreset.create({
        data: {
          name: s.name,
          kind: s.kind,
          description: s.description,
          configJson: JSON.stringify(s.config),
        },
      });
    }
    presets = await prisma.configPreset.findMany({ orderBy: { name: "asc" } });
  }

  return NextResponse.json({
    presets: presets.map((p) => ({
      ...p,
      config: (() => {
        try {
          return JSON.parse(p.configJson);
        } catch {
          return null;
        }
      })(),
    })),
  });
}

export async function POST(req: Request) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Nome obrigatorio" }, { status: 400 });
  const kind = String(body.kind || "general");
  const description = body.description ? String(body.description) : null;
  const config = body.config;
  if (!config || typeof config !== "object") {
    return NextResponse.json({ error: "config obrigatorio" }, { status: 400 });
  }

  const created = await prisma.configPreset.create({
    data: {
      name,
      kind,
      description,
      configJson: JSON.stringify(config).slice(0, 100000),
    },
  });
  return NextResponse.json({ ok: true, preset: created });
}

export async function DELETE(req: Request) {
  const admin = await requireRole("operator");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id obrigatorio" }, { status: 400 });
  await prisma.configPreset.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
