import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recommend, type EngineProduct } from "@/lib/recommendation";
import { recordEvent } from "@/lib/analytics";
import { serializeProduct } from "@/lib/serialize";
import { withDefaultSettings, EVENT_TYPES, type AnswerEntry } from "@/lib/types";
import { json, error, preflight } from "@/lib/http";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const schema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      optionIds: z.array(z.string()).default([]),
      text: z.string().optional(),
    })
  ),
});

/**
 * Finalize a session: persist answers, run the recommendation engine, mark the
 * session complete, and return the recommended products.
 *
 *   POST /api/public/sessions/<id>/submit
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid body", 400);
  const answers = parsed.data.answers as AnswerEntry[];

  const session = await prisma.quizSession.findUnique({
    where: { id: params.id },
    include: { quiz: { include: { questions: { include: { options: true } } } } },
  });
  if (!session) return error("Session not found", 404);

  const products = await prisma.product.findMany({ where: { shopId: session.shopId } });
  const engineProducts: EngineProduct[] = products.map((p) => ({
    id: p.id,
    shopifyId: p.shopifyId,
    tags: p.tags,
    available: p.available,
    title: p.title,
  }));

  const engineQuestions = session.quiz.questions.map((q) => ({
    id: q.id,
    options: q.options.map((o) => ({
      id: o.id,
      weights: (o.weights ?? {}) as Record<string, number>,
      productIds: o.productIds,
      collectionHandles: o.collectionHandles,
    })),
  }));

  const settings = withDefaultSettings(session.quiz.settings);
  const ranked = recommend(engineQuestions, answers, engineProducts, settings.results.count);

  const productById = new Map(products.map((p) => [p.id, p]));
  const recommended = ranked
    .map((r) => {
      const product = productById.get(r.productId);
      if (!product) return null;
      return { ...serializeProduct(product), score: r.score, matchedTags: r.matchedTags };
    })
    .filter(Boolean);

  await prisma.quizSession.update({
    where: { id: session.id },
    data: {
      answers: answers as unknown as object,
      recommendedProductIds: ranked.map((r) => r.productId),
      status: "COMPLETED",
      completedAt: new Date(),
    },
  });

  await Promise.all([
    recordEvent({
      shopId: session.shopId,
      quizId: session.quizId,
      sessionId: session.id,
      variantKey: session.variantKey,
      type: EVENT_TYPES.COMPLETE,
    }),
    recordEvent({
      shopId: session.shopId,
      quizId: session.quizId,
      sessionId: session.id,
      variantKey: session.variantKey,
      type: EVENT_TYPES.RESULTS_VIEW,
    }),
  ]);

  return json({ ok: true, recommendations: recommended });
}
