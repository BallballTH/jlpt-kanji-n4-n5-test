/** Session cookie = "<userId>.<issuedAt>.<hmac>". Web Crypto only, so it works in proxy and server. */

export const COOKIE = "km_session";
export const MAX_AGE = 60 * 60 * 24 * 90; // 90 days

function secret(): string {
  const s = process.env.SESSION_SECRET || process.env.APP_PASSWORD;
  if (!s) throw new Error("Set SESSION_SECRET (and APP_PASSWORD) in the environment");
  return s;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function makeToken(userId: number): Promise<string> {
  const body = `${userId}.${Date.now()}`;
  return `${body}.${await hmac(body)}`;
}

/** user id from a valid token, otherwise null */
export async function verifyToken(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  const [uid, issued, sig] = token.split(".");
  if (!uid || !issued || !sig || !/^\d+$/.test(uid)) return null;
  if (Date.now() - Number(issued) > MAX_AGE * 1000) return null;
  if (!safeEqual(await hmac(`${uid}.${issued}`), sig)) return null;
  return Number(uid);
}

/** the owner's password from the environment (claims the original single-account progress) */
export function isAppPassword(input: string): boolean {
  const pw = process.env.APP_PASSWORD;
  return !!pw && safeEqual(input, pw);
}

/** invite code needed to create a new account (SIGNUP_CODE, falls back to APP_PASSWORD) */
export function isSignupCode(input: string): boolean {
  const code = process.env.SIGNUP_CODE || process.env.APP_PASSWORD;
  return !!code && safeEqual(input.trim(), code);
}
