const ARKESEL_BASE_URL = "https://sms.arkesel.com/api/v2";

// Arkesel enforces an 11-character limit on sender IDs.
const DEFAULT_SENDER_ID = (process.env.ARKESEL_SENDER_ID || "Booking").slice(0, 11);

function getApiKey(): string {
  const key = process.env.ARKESEL_API_KEY;
  if (!key) {
    throw new Error("ARKESEL_API_KEY is not set in the environment.");
  }
  return key;
}

/**
 * Converts a Ghanaian phone number in local format ("0244000000") to the
 * international format ("+233244000000") Arkesel's API expects. Passes
 * through numbers that already look international.
 */
export function toGhanaInternational(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233")) return `+${digits}`;
  if (digits.startsWith("0")) return `+233${digits.slice(1)}`;
  return `+233${digits}`;
}

interface ArkeselSendResponse {
  status?: string;
  code?: string;
  message?: string;
  data?: { id?: string };
}

/**
 * Sends a single SMS via Arkesel's v2 send endpoint.
 *
 * NOTE: this is written against Arkesel's publicly documented v2 shape
 * (POST /api/v2/sms/send, api-key header, { sender, message, recipients }).
 * Third-party API details can drift — if reminders start failing, check the
 * request/response against your live Arkesel dashboard docs before assuming
 * the rest of this integration is broken.
 */
export async function sendSms(toPhone: string, message: string): Promise<void> {
  const recipient = toGhanaInternational(toPhone);

  const response = await fetch(`${ARKESEL_BASE_URL}/sms/send`, {
    method: "POST",
    headers: {
      "api-key": getApiKey(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: DEFAULT_SENDER_ID,
      message,
      recipients: [recipient],
    }),
  });

  const json = (await response.json().catch(() => ({}))) as ArkeselSendResponse;

  const ok = response.ok && (json.status === "success" || json.code === "ok");
  if (!ok) {
    throw new Error(json.message || `Arkesel send failed with status ${response.status}.`);
  }
}
