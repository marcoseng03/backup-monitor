/**
 * Mesma logica do BackupSystem/license/crypto_utils.py
 * Formato: BS-1.<payload_b64>.<hmac20>
 */
import crypto from "crypto";

const DEFAULT_SECRET =
  process.env.LICENSE_SECRET ||
  "BackupSystem-Lic-2026-Neokoros-ChangeMe-X9kP2mQ7";

export function getSecret(): Buffer {
  return Buffer.from(DEFAULT_SECRET, "utf-8");
}

function b64url(data: Buffer | string): string {
  const buf = typeof data === "string" ? Buffer.from(data, "utf-8") : data;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64urlDecode(text: string): Buffer {
  const pad = "=".repeat((4 - (text.length % 4)) % 4);
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64");
}

export type LicensePayload = {
  id: string;
  iat: string;
  exp: string;
  cus: string;
  max: number;
  note: string;
  days: number;
  v: number;
};

export function makePayload(opts: {
  licenseId: string;
  days: number;
  customer: string;
  note?: string;
  maxActivations?: number;
}): LicensePayload {
  const now = new Date();
  let exp: Date;
  let daysFlag: number;
  if (!opts.days || opts.days <= 0) {
    exp = new Date("2099-12-31T00:00:00Z");
    daysFlag = 0;
  } else {
    exp = new Date(now.getTime() + opts.days * 86400000);
    daysFlag = opts.days;
  }
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return {
    id: opts.licenseId,
    iat: fmt(now),
    exp: fmt(exp),
    cus: (opts.customer || "").slice(0, 60),
    max: opts.maxActivations ?? 1,
    note: (opts.note || "").slice(0, 80),
    days: daysFlag,
    v: 1,
  };
}

function stableStringify(payload: LicensePayload): string {
  // Compatível com Python: json.dumps(..., sort_keys=True, separators=(",", ":"))
  const keys = Object.keys(payload).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + JSON.stringify((payload as any)[k])).join(",") + "}";
}

export function signPayload(payload: LicensePayload, secret = getSecret()): string {
  const dataBuf = Buffer.from(stableStringify(payload), "utf-8");
  const sig = crypto.createHmac("sha256", secret).update(dataBuf).digest("hex").slice(0, 20);
  const body = b64url(dataBuf);
  return `BS-1.${body}.${sig}`;
}

export function parseLicenseKey(key: string, secret = getSecret()): LicensePayload | null {
  if (!key) return null;
  const cleaned = key.trim().replace(/\s+/g, "");
  if (!cleaned.toUpperCase().startsWith("BS-")) return null;
  try {
    const parts = cleaned.split(".");
    if (parts.length !== 3) return null;
    const [prefix, body, sig] = parts;
    if (prefix.toUpperCase() !== "BS-1") return null;
    const data = b64urlDecode(body);
    const expected = crypto.createHmac("sha256", secret).update(data).digest("hex").slice(0, 20);
    if (expected.toLowerCase() !== sig.toLowerCase()) return null;
    const payload = JSON.parse(data.toString("utf-8")) as LicensePayload;
    if (!payload.id || !payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function randomPublicId(): string {
  return crypto.randomBytes(6).toString("hex").toUpperCase();
}
