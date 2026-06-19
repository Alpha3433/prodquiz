import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/analytics";
import { EVENT_TYPES, type EventType } from "@/lib/types";
import { json, error, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const ALLOWED: EventType[] = [
  EVENT_TYPES.QUIZ_START,
  EVENT_TYPES.QUESTION_VIEW,
  EVENT_TYPES.QUESTION_ANSWER,
  EVENT_TYPES.RECOMMENDATION_CLICK,
  EVENT_TYPES.ADD_TO_CART,
];

const schema = z.object({
  sessionId: z.string(),
  type: z.string(),
  value: z.number().optional(),
  payload: z.record(z.unknown()).optional(),
});

/** Record a storefront analytics event tied to a session. */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid body", 400);
  const { sessionId, type, value, payload } = parsed.data;

  if (!ALLOWED.includes(type as EventType)) return error("Event type not allowed", 400);

  const session = await prisma.quizSession.findUnique({ where: { id: sessionId } });
  if (!session) return error("Session not found", 404);

  await recordEvent({
    shopId: session.shopId,
    quizId: session.quizId,
    sessionId: session.id,
    variantKey: session.variantKey,
    type: type as EventType,
    value: value ?? null,
    payload: payload ?? null,
  });

  return json({ ok: true });
}
