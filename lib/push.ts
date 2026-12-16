import { prisma } from "@/lib/db";

type WebPushModule = {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string
  ) => Promise<unknown>;
};

export async function sendPushToAll(title: string, body: string, url = "/alerts") {
  const publicKey = process.env.VAPID_PUBLIC_KEY || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY || "";
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@localhost";

  if (!publicKey || !privateKey) {
    console.warn("PUSH: VAPID keys nao configuradas");
    return { sent: 0, skipped: true };
  }

  let webpush: WebPushModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mod: any = await import("web-push");
    webpush = (mod.default || mod) as WebPushModule;
  } catch {
    console.warn("PUSH: pacote web-push nao instalado");
    return { sent: 0, skipped: true };
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const subs = await prisma.pushSubscription.findMany();
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: s.endpoint,
          keys: { p256dh: s.p256dh, auth: s.auth },
        },
        JSON.stringify({ title, body, url })
      );
      sent++;
    } catch (e: unknown) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) {
        await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => null);
      }
      console.error("PUSH fail", code || e);
    }
  }
  return { sent, skipped: false };
}
