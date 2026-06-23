import crypto from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeInviteCode(prefix = "CAS"): string {
  let code = "";
  for (let i = 0; i < 7; i++) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return `${prefix}-${code}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailFingerprint(email: string): string {
  const clean = normalizeEmail(email);
  const [rawLocal, rawDomain] = clean.split("@");
  const domain = rawDomain || "";
  let local = rawLocal || "";

  const plusIndex = local.indexOf("+");
  if (plusIndex >= 0) local = local.slice(0, plusIndex);

  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.replace(/\./g, "");
  }

  return sha256(`${local}@${domain}`);
}

export function getEmailDomain(email: string): string {
  return normalizeEmail(email).split("@")[1] || "";
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hashSensitive(value: string | null | undefined): string | null {
  if (!value) return null;
  const secret = process.env.FRAUD_HASH_SECRET || "cascade-dev-secret";
  return crypto.createHash("sha256").update(`${secret}:${value}`).digest("hex");
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export function userAgent(request: Request): string {
  return request.headers.get("user-agent") || "unknown";
}

export function waitDays(): number {
  const n = Number(process.env.REFERRAL_WAIT_DAYS || "7");
  return Number.isFinite(n) ? n : 7;
}

export function eligibleDateFromNow(): string {
  const d = new Date();
  d.setDate(d.getDate() + waitDays());
  return d.toISOString();
}

export function whopJoinUrl(referralCode?: string): string {
  const base = process.env.WHOP_PRODUCT_JOIN_URL || "https://whop.com";
  if (!referralCode) return base;

  const url = new URL(base);
  url.searchParams.set("ref", referralCode);
  url.searchParams.set("source", "cascade_referral_league");
  return url.toString();
}
