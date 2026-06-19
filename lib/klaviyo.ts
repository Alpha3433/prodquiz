// Minimal Klaviyo client. Creates/updates a profile and (optionally) subscribes
// it to a list using Klaviyo's current JSON:API endpoints.

const KLAVIYO_BASE = "https://a.klaviyo.com/api";
const REVISION = "2024-10-15";

export interface KlaviyoLeadInput {
  apiKey: string;
  listId?: string | null;
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  consent: boolean;
  properties?: Record<string, unknown>;
}

export interface KlaviyoResult {
  ok: boolean;
  status: number;
  error?: string;
}

function headers(apiKey: string) {
  return {
    Authorization: `Klaviyo-API-Key ${apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    revision: REVISION,
  };
}

/**
 * Upsert a profile and optionally subscribe it (email/SMS) to a list.
 * Returns ok=false with a message rather than throwing, so quiz capture never
 * fails because of a downstream integration hiccup.
 */
export async function syncLeadToKlaviyo(input: KlaviyoLeadInput): Promise<KlaviyoResult> {
  const { apiKey, email, phone } = input;
  if (!apiKey) return { ok: false, status: 0, error: "Missing Klaviyo API key" };
  if (!email && !phone) return { ok: false, status: 0, error: "Lead has no email or phone" };

  try {
    // 1) Create or update the profile (idempotent upsert).
    const profileRes = await fetch(`${KLAVIYO_BASE}/profile-import`, {
      method: "POST",
      headers: headers(apiKey),
      body: JSON.stringify({
        data: {
          type: "profile",
          attributes: {
            ...(email ? { email } : {}),
            ...(phone ? { phone_number: phone } : {}),
            ...(input.firstName ? { first_name: input.firstName } : {}),
            properties: input.properties ?? {},
          },
        },
      }),
    });

    if (!profileRes.ok && profileRes.status !== 409) {
      return { ok: false, status: profileRes.status, error: await safeText(profileRes) };
    }

    // 2) Subscribe to a list if one was provided and consent was given.
    if (input.listId && input.consent) {
      const subRes = await fetch(`${KLAVIYO_BASE}/profile-subscription-bulk-create-jobs`, {
        method: "POST",
        headers: headers(apiKey),
        body: JSON.stringify({
          data: {
            type: "profile-subscription-bulk-create-job",
            attributes: {
              profiles: {
                data: [
                  {
                    type: "profile",
                    attributes: {
                      ...(email ? { email } : {}),
                      ...(phone ? { phone_number: phone } : {}),
                      subscriptions: {
                        ...(email
                          ? { email: { marketing: { consent: "SUBSCRIBED" } } }
                          : {}),
                        ...(phone
                          ? { sms: { marketing: { consent: "SUBSCRIBED" } } }
                          : {}),
                      },
                    },
                  },
                ],
              },
            },
            relationships: { list: { data: { type: "list", id: input.listId } } },
          },
        }),
      });

      if (!subRes.ok) {
        return { ok: false, status: subRes.status, error: await safeText(subRes) };
      }
      return { ok: true, status: subRes.status };
    }

    return { ok: true, status: profileRes.status };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

async function safeText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return `HTTP ${res.status}`;
  }
}
