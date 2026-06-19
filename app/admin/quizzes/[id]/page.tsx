import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { withDefaultSettings, withDefaultTheme } from "@/lib/types";
import QuizBuilder from "@/components/admin/QuizBuilder";

export const dynamic = "force-dynamic";

export default async function BuilderPage({ params }: { params: { id: string } }) {
  const shop = (await getCurrentShop())!;

  const quiz = await prisma.quiz.findFirst({
    where: { id: params.id, shopId: shop.id },
    include: {
      questions: { orderBy: { order: "asc" }, include: { options: { orderBy: { order: "asc" } } } },
    },
  });
  if (!quiz) notFound();

  const products = await prisma.product.findMany({
    where: { shopId: shop.id },
    orderBy: { title: "asc" },
    take: 500,
  });
  const tags = Array.from(new Set(products.flatMap((p) => p.tags))).sort();

  const initial = {
    id: quiz.id,
    title: quiz.title,
    handle: quiz.handle,
    description: quiz.description ?? "",
    status: quiz.status,
    settings: withDefaultSettings(quiz.settings),
    theme: withDefaultTheme(quiz.theme),
    questions: quiz.questions.map((q) => ({
      type: q.type,
      title: q.title,
      subtitle: q.subtitle ?? "",
      imageUrl: q.imageUrl ?? "",
      required: q.required,
      settings: (q.settings ?? {}) as Record<string, unknown>,
      options: q.options.map((o) => ({
        label: o.label,
        value: o.value ?? "",
        imageUrl: o.imageUrl ?? "",
        weights: Object.entries((o.weights ?? {}) as Record<string, number>).map(([tag, value]) => ({
          tag,
          value: Number(value),
        })),
        productIds: o.productIds,
        collectionHandles: o.collectionHandles,
      })),
    })),
  };

  return (
    <QuizBuilder
      initial={initial}
      availableTags={tags}
      products={products.map((p) => ({ id: p.shopifyId, title: p.title }))}
    />
  );
}
