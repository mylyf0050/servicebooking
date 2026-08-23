import type { NextRequest } from "next/server";

/**
 * Verifies a request to a /api/cron/* route carries the shared secret, so
 * these endpoints can't be triggered by anyone who finds the URL — which
 * matters here since one sends SMS (real cost per message) and the other
 * cancels bookings. Works with Vercel Cron's Authorization header and with
 * any external scheduler configured to send the same header.
 *
 * Fails closed: if CRON_SECRET isn't set, every request is rejected rather
 * than silently left unprotected.
 */
export function isAuthorizedCronRequest(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${secret}`;
}
