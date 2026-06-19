import type { NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { buildQuestionsCreate, nextVariantKey } from "@/lib/clone";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Create an A/B test variant of a quiz. The source becomes variant "A" of a new
 * experiment group (if it wasn't already part of one); the copy gets the next
 * variant key. The embed keeps targeting the source quiz's handle — at runtime
 * the resolver finds every quiz in the group and splits traffic by weight.
 */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const source = await prisma.quiz.findFirst({ where: { id: params.id, shopId: shop.id } });
  if (!source) return error("Not found", 404);

  // Ensure the source is anchored to an experiment group.
  let group = source.experimentGroup;
  if (!group) {
    group = `exp_${nanoid(10)}`;
    await prisma.quiz.update({
      where: { id: source.id },
      data: { experimentGroup: group, variantKey: "A", trafficWeight: 50 },
    });
  }

  const siblings = await prisma.quiz.findMany({
    where: { shopId: shop.id, experimentGroup: group },
    select: { variantKey: true },
  });
  const variantKey = nextVariantKey(siblings.map((s) => s.variantKey));

  const questions = await buildQuestionsCreate(source.id);

  // Each variant needs its own unique handle (DB constraint); the embed targets
  // the source quiz's handle, which routes into the whole experiment group.
  let internalHandle = slugify(`${source.handle}-variant-${variantKey.toLowerCase()}`);
  let n = 1;
  while (
    await prisma.quiz.findUnique({ where: { shopId_handle: { shopId: shop.id, handle: internalHandle } } })
  ) {
    n += 1;
    internalHandle = slugify(`${source.handle}-variant-${variantKey.toLowerCase()}-${n}`);
  }

  const variant = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: `${source.title} — Variant ${variantKey}`,
      handle: internalHandle,
      description: source.description,
      status: source.status,
      settings: source.settings as object,
      theme: source.theme as object,
      experimentGroup: group,
      variantKey,
      trafficWeight: 50,
      questions: { create: questions },
    },
  });

  return json({ quiz: variant, experimentGroup: group }, { status: 201 });
}
