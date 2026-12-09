// Dipakai di middleware & route handler (Edge/Node runtime) — pakai Web Crypto.
export const COOKIE = "nadi_session";
export const USER_COOKIE = "nadi_user";

function toHex(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getAuthSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    process.env.SMTP_APP_PASSWORD ||
    process.env.APP_PASSWORD ||
    "nadi-fallback-secret"
  );
}

export function isAuthEnabled() {
  return Boolean(
    process.env.APP_PASSWORD ||
      process.env.AUTH_SECRET ||
      process.env.SMTP_USER ||
      (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  );
}

async function sign(payload: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return toHex(sig);
}

/** Constant-time string comparison to avoid timing leaks. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export interface SessionPayload {
  u: string;
  id?: string;
  email?: string;
  exp: number;
}

export async function createSessionToken(
  username: string,
  maxAgeSec: number,
  extra?: { id?: string; email?: string },
) {
  const secret = getAuthSecret();
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec;
  const payload = btoa(
    JSON.stringify({ u: username, id: extra?.id, email: extra?.email, exp }),
  );
  const sig = await sign(payload, `${secret}::nadi-session-secret`);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined,
): Promise<SessionPayload | null> {
  const secret = getAuthSecret();
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = await sign(payload, `${secret}::nadi-session-secret`);
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(atob(payload)) as Partial<SessionPayload>;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      u: parsed.u || "Pengguna",
      id: parsed.id,
      email: parsed.email,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export async function createVerifyToken(data: {
  name: string;
  email: string;
  passwordHash: string;
}) {
  const secret = getAuthSecret();
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24 jam
  const payload = btoa(JSON.stringify({ ...data, exp }));
  const sig = await sign(payload, `${secret}::nadi-verify-secret`);
  return `${payload}.${sig}`;
}

export async function verifyEmailToken(
  token: string,
): Promise<{ name: string; email: string; passwordHash: string } | null> {
  const secret = getAuthSecret();
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = await sign(payload, `${secret}::nadi-verify-secret`);
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(atob(payload)) as {
      name?: string;
      email?: string;
      passwordHash?: string;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.name || !parsed.email || !parsed.passwordHash) return null;
    return { name: parsed.name, email: parsed.email, passwordHash: parsed.passwordHash };
  } catch {
    return null;
  }
}
