import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    publicKey: process.env.VAPID_PUBLIC_KEY || "",
    configured: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
  });
}

export async function POST(req: Request) {
  const admin = await requireRole("viewer");
  if (!admin) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const sub = body.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return NextResponse.json({ error: "subscription invalida" }, { status: 400 });
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint: String(sub.endpoint) },
    create: {
      endpoint: String(sub.endpoint),
      p256dh: String(sub.keys.p256dh),
      auth: String(sub.keys.auth),
      userAgent: req.headers.get("user-agent")?.slice(0, 300) || null,
    },
    update: {
      p256dh: String(sub.keys.p256dh),
      auth: String(sub.keys.auth),
      userAgent: req.headers.get("user-agent")?.slice(0, 300) || null,
    },
  });

  return NextResponse.json({ ok: true });
}
