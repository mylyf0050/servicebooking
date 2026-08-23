import crypto from "crypto";
import bcrypt from "bcryptjs";

export const SESSION_COOKIE = "dashboard_session";
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours — matches maxAge in the login route

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SESSION_SECRET is not set in the environment.");
  }
  return secret;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

interface SessionPayload {
  businessSlug: string;
  exp: number;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("hex");
}

export function createSessionToken(businessSlug: string): string {
  const payload: SessionPayload = { businessSlug, exp: Date.now() + SESSION_DURATION_MS };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

/**
 * Verifies a session token against a specific business slug — a token
 * signed for one business is never valid for another, even if somehow
 * replayed. This is the actual security boundary for the dashboard: it's
 * called both in proxy.ts (fast redirect for logged-out visitors) and
 * again inside the dashboard page / mutation routes themselves, since
 * proxy/middleware layers have historically had bypass edge cases and
 * shouldn't be trusted as the sole gate on their own.
 */
export function verifySessionToken(
  token: string | undefined | null,
  businessSlug: string,
): boolean {
  if (!token) return false;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;

  const expectedSignature = sign(encoded);
  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);
  if (sigBuffer.length !== expectedBuffer.length) return false;
  if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) return false;

  try {
    const payload: SessionPayload = JSON.parse(Buffer.from(encoded, "base64url").toString());
    return payload.businessSlug === businessSlug && payload.exp > Date.now();
  } catch {
    return false;
  }
}
