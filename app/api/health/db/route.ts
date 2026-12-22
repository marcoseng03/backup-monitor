import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Diagnostico publico minimo — nao expoe senha. */
export async function GET() {
  const raw = process.env.DATABASE_URL || "";
  const host = (() => {
    try {
      const m = raw.match(/@([^/:?]+)/);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  })();
  const hasDirect = !!process.env.DIRECT_URL;
  const hasAuthSecret = !!process.env.AUTH_SECRET;

  let dbOk = false;
  let code: string | null = null;
  let message: string | null = null;
  let adminCount: number | null = null;

  try {
    adminCount = await prisma.adminUser.count();
    dbOk = true;
  } catch (e: any) {
    code = String(e?.code || "ERR");
    message = String(e?.message || e).slice(0, 200);
  }

  return NextResponse.json({
    dbOk,
    host,
    hasDatabaseUrl: !!raw,
    hasDirectUrl: hasDirect,
    hasAuthSecret,
    adminCount,
    code,
    message,
  });
}
