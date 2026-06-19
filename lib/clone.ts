import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/** Build a nested `questions.create` payload that deep-copies a quiz's tree. */
export async function buildQuestionsCreate(
  sourceQuizId: string
): Promise<Prisma.QuestionCreateWithoutQuizInput[]> {
  const questions = await prisma.question.findMany({
    where: { quizId: sourceQuizId },
    orderBy: { order: "asc" },
    include: { options: { orderBy: { order: "asc" } } },
  });

  return questions.map((q) => ({
    order: q.order,
    type: q.type,
    title: q.title,
    subtitle: q.subtitle,
    imageUrl: q.imageUrl,
    required: q.required,
    settings: q.settings as object,
    options: {
      create: q.options.map((o) => ({
        order: o.order,
        label: o.label,
        value: o.value,
        imageUrl: o.imageUrl,
        weights: o.weights as object,
        productIds: o.productIds,
        collectionHandles: o.collectionHandles,
      })),
    },
  }));
}

/** Next available variant key (A, B, C, ...) for an experiment group. */
export function nextVariantKey(existing: string[]): string {
  const used = new Set(existing);
  for (let i = 0; i < 26; i++) {
    const key = String.fromCharCode(65 + i);
    if (!used.has(key)) return key;
  }
  return `V${existing.length + 1}`;
}
