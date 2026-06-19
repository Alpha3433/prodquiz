import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({ status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]) });

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid status", 400);

  const quiz = await prisma.quiz.findFirst({ where: { id: params.id, shopId: shop.id } });
  if (!quiz) return error("Not found", 404);

  const updated = await prisma.quiz.update({
    where: { id: quiz.id },
    data: { status: parsed.data.status },
  });
  return json({ quiz: updated });
}
