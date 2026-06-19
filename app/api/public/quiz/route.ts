import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveShop } from "@/lib/public";
import { pickVariant } from "@/lib/abtest";
import { toPlayerQuiz } from "@/lib/serialize";
import { recordEvent } from "@/lib/analytics";
import { EVENT_TYPES } from "@/lib/types";
import { json, error, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * Storefront entry point. Resolves the shop + quiz by handle, picks an A/B
 * variant, opens a session, records a view, and returns the full player config.
 *
 *   GET /api/public/quiz?handle=<handle>&shop=<domain>&preview=1
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const handle = params.get("handle");
  const preview = params.get("preview") === "1";
  if (!handle) return error("Missing handle", 400);

  const shop = await resolveShop(params.get("shop"));
  if (!shop) return error("Shop not found", 404);

  const statusFilter = preview ? {} : { status: "PUBLISHED" as const };

  const entry = await prisma.quiz.findFirst({
    where: { shopId: shop.id, handle, ...statusFilter },
  });
  if (!entry) return error("Quiz not found", 404);

  // Resolve A/B variant within the experiment group.
  let chosenId = entry.id;
  let variantKey = entry.variantKey;
  if (entry.experimentGroup) {
    const candidates = await prisma.quiz.findMany({
      where: { shopId: shop.id, experimentGroup: entry.experimentGroup, ...statusFilter },
      select: { id: true, variantKey: true, trafficWeight: true },
    });
    if (candidates.length > 0) {
      const chosen = pickVariant(candidates);
      chosenId = chosen.id;
      variantKey = chosen.variantKey;
    }
  }

  const quiz = await prisma.quiz.findUnique({
    where: { id: chosenId },
    include: { questions: { include: { options: true } } },
  });
  if (!quiz) return error("Quiz not found", 404);

  const session = await prisma.quizSession.create({
    data: {
      quizId: quiz.id,
      shopId: shop.id,
      variantKey,
      referrer: req.headers.get("referer") ?? null,
    },
  });

  if (!preview) {
    await recordEvent({
      shopId: shop.id,
      quizId: quiz.id,
      sessionId: session.id,
      variantKey,
      type: EVENT_TYPES.QUIZ_VIEW,
    });
  }

  return json({
    sessionId: session.id,
    variantKey,
    shopDomain: shop.domain,
    quiz: toPlayerQuiz(quiz),
  });
}
