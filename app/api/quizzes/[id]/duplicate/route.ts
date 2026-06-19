import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { buildQuestionsCreate } from "@/lib/clone";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Duplicate a quiz as a new standalone draft. */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const source = await prisma.quiz.findFirst({ where: { id: params.id, shopId: shop.id } });
  if (!source) return error("Not found", 404);

  const questions = await buildQuestionsCreate(source.id);

  // Find a unique handle.
  let handle = slugify(`${source.title}-copy`);
  let n = 1;
  while (await prisma.quiz.findUnique({ where: { shopId_handle: { shopId: shop.id, handle } } })) {
    n += 1;
    handle = slugify(`${source.title}-copy-${n}`);
  }

  const quiz = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: `${source.title} (copy)`,
      handle,
      description: source.description,
      status: "DRAFT",
      settings: source.settings as object,
      theme: source.theme as object,
      questions: { create: questions },
    },
  });

  return json({ quiz }, { status: 201 });
}
