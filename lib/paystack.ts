import crypto from "crypto";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

function getSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not set in the environment.");
  }
  return key;
}

interface InitializeTransactionArgs {
  email: string;
  amountInPesewas: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

interface PaystackInitializeResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

/**
 * Starts a Paystack transaction and returns the hosted checkout URL.
 * Paystack's checkout page itself offers card, Mobile Money (MTN, Telecel,
 * AirtelTigo), and bank transfer for Ghana-registered businesses, so this
 * app doesn't need to build separate UI for each payment channel — the
 * customer picks on Paystack's page and we find out the result via webhook.
 */
export async function initializeTransaction({
  email,
  amountInPesewas,
  reference,
  callbackUrl,
  metadata,
}: InitializeTransactionArgs): Promise<PaystackInitializeResponse["data"]> {
  const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountInPesewas,
      currency: "GHS",
      reference,
      callback_url: callbackUrl,
      metadata,
    }),
  });

  const json = (await response.json()) as PaystackInitializeResponse;

  if (!response.ok || !json.status) {
    throw new Error(json.message || "Failed to initialize Paystack transaction.");
  }

  return json.data;
}

/**
 * Verifies that a webhook payload actually came from Paystack by
 * recomputing the HMAC-SHA512 signature over the raw request body and
 * comparing it to the `x-paystack-signature` header. Always check this
 * before trusting a webhook payload — the callback_url redirect alone is
 * not enough, since that happens in the customer's browser and can be
 * skipped, replayed, or spoofed.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  if (!signatureHeader) return false;

  const hash = crypto.createHmac("sha512", getSecretKey()).update(rawBody).digest("hex");
  const hashBuffer = Buffer.from(hash);
  const signatureBuffer = Buffer.from(signatureHeader);

  if (hashBuffer.length !== signatureBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, signatureBuffer);
}

export function generateBookingReference(): string {
  return `bkg_${crypto.randomBytes(12).toString("hex")}`;
}
