import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

const optionSchema = z.object({
  label: z.string(),
  value: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  weights: z.record(z.number()).default({}),
  productIds: z.array(z.string()).default([]),
  collectionHandles: z.array(z.string()).default([]),
});

const questionSchema = z.object({
  type: z.enum(["SINGLE", "MULTI", "EMAIL", "PHONE", "TEXT", "CONTENT", "LOADING"]),
  title: z.string(),
  subtitle: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  required: z.boolean().default(true),
  settings: z.record(z.unknown()).default({}),
  options: z.array(optionSchema).default([]),
});

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  settings: z.record(z.unknown()).optional(),
  theme: z.record(z.unknown()).optional(),
  trafficWeight: z.number().int().min(0).optional(),
  questions: z.array(questionSchema).optional(),
});

async function ownedQuiz(id: string) {
  const shop = await getCurrentShop();
  if (!shop) return { shop: null, quiz: null };
  const quiz = await prisma.quiz.findFirst({ where: { id, shopId: shop.id } });
  return { shop, quiz };
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { shop, quiz } = await ownedQuiz(params.id);
  if (!shop) return error("Unauthorized", 401);
  if (!quiz) return error("Not found", 404);

  const full = await prisma.quiz.findUnique({
    where: { id: quiz.id },
    include: { questions: { orderBy: { order: "asc" }, include: { options: { orderBy: { order: "asc" } } } } },
  });
  return json({ quiz: full });
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const { shop, quiz } = await ownedQuiz(params.id);
  if (!shop) return error("Unauthorized", 401);
  if (!quiz) return error("Not found", 404);

  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid body", 400);
  const body = parsed.data;

  await prisma.$transaction(async (tx) => {
    await tx.quiz.update({
      where: { id: quiz.id },
      data: {
        title: body.title ?? undefined,
        description: body.description ?? undefined,
        settings: (body.settings as object) ?? undefined,
        theme: (body.theme as object) ?? undefined,
        trafficWeight: body.trafficWeight ?? undefined,
      },
    });

    // Full replace of the question/option tree when provided.
    if (body.questions) {
      await tx.question.deleteMany({ where: { quizId: quiz.id } });
      for (let qi = 0; qi < body.questions.length; qi++) {
        const q = body.questions[qi];
        await tx.question.create({
          data: {
            quizId: quiz.id,
            order: qi,
            type: q.type,
            title: q.title,
            subtitle: q.subtitle ?? null,
            imageUrl: q.imageUrl ?? null,
            required: q.required,
            settings: q.settings as object,
            options: {
              create: q.options.map((o, oi) => ({
                order: oi,
                label: o.label,
                value: o.value ?? null,
                imageUrl: o.imageUrl ?? null,
                weights: o.weights as object,
                productIds: o.productIds,
                collectionHandles: o.collectionHandles,
              })),
            },
          },
        });
      }
    }
  });

  const full = await prisma.quiz.findUnique({
    where: { id: quiz.id },
    include: { questions: { orderBy: { order: "asc" }, include: { options: { orderBy: { order: "asc" } } } } },
  });
  return json({ quiz: full });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const { shop, quiz } = await ownedQuiz(params.id);
  if (!shop) return error("Unauthorized", 401);
  if (!quiz) return error("Not found", 404);

  await prisma.quiz.delete({ where: { id: quiz.id } });
  return json({ ok: true });
}
