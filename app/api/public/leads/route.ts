import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { syncLeadToKlaviyo } from "@/lib/klaviyo";
import { recordEvent } from "@/lib/analytics";
import { withDefaultSettings, EVENT_TYPES } from "@/lib/types";
import { json, error, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const schema = z.object({
  sessionId: z.string(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  firstName: z.string().optional(),
  consent: z.boolean().default(false),
  data: z.record(z.unknown()).optional(),
});

/** Capture a lead (zero-party data) and sync it to Klaviyo. */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid body", 400);
  const { sessionId, email, phone, firstName, consent, data } = parsed.data;

  if (!email && !phone) return error("Provide an email or phone", 400);

  const session = await prisma.quizSession.findUnique({
    where: { id: sessionId },
    include: { shop: true, quiz: true },
  });
  if (!session) return error("Session not found", 404);

  const lead = await prisma.lead.create({
    data: {
      shopId: session.shopId,
      quizId: session.quizId,
      sessionId: session.id,
      email: email || null,
      phone: phone || null,
      firstName: firstName || null,
      marketingConsent: consent,
      data: (data ?? {}) as object,
    },
  });

  // Resolve Klaviyo config: per-quiz override → shop default → env fallback.
  const settings = withDefaultSettings(session.quiz.settings);
  const apiKey = session.shop.klaviyoApiKey ?? process.env.KLAVIYO_API_KEY ?? "";
  const listId =
    settings.klaviyoListId ?? session.shop.klaviyoListId ?? process.env.KLAVIYO_LIST_ID ?? null;

  let synced = false;
  if (apiKey) {
    const result = await syncLeadToKlaviyo({
      apiKey,
      listId,
      email: email || null,
      phone: phone || null,
      firstName: firstName || null,
      consent,
      properties: { source: "prodquiz", quiz: session.quiz.title, ...(data ?? {}) },
    });
    synced = result.ok;
    if (synced) {
      await prisma.lead.update({ where: { id: lead.id }, data: { syncedToKlaviyo: true } });
    }
  }

  await recordEvent({
    shopId: session.shopId,
    quizId: session.quizId,
    sessionId: session.id,
    variantKey: session.variantKey,
    type: EVENT_TYPES.LEAD_CAPTURE,
  });

  return json({ ok: true, leadId: lead.id, syncedToKlaviyo: synced });
}
