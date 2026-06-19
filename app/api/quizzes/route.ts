import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { DEFAULT_SETTINGS, DEFAULT_THEME } from "@/lib/types";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const quizzes = await prisma.quiz.findMany({
    where: { shopId: shop.id },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { questions: true, sessions: true } } },
  });
  return json({ quizzes });
}

const createSchema = z.object({ title: z.string().min(1).max(120) });

export async function POST(req: NextRequest) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Title is required", 400);

  const handle = await uniqueHandle(shop.id, slugify(parsed.data.title));

  const quiz = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: parsed.data.title,
      handle,
      settings: DEFAULT_SETTINGS as unknown as object,
      theme: DEFAULT_THEME as unknown as object,
      questions: {
        create: [
          {
            order: 0,
            type: "SINGLE",
            title: "What are you looking for?",
            options: {
              create: [
                { order: 0, label: "Option A", weights: {} },
                { order: 1, label: "Option B", weights: {} },
              ],
            },
          },
        ],
      },
    },
  });

  return json({ quiz }, { status: 201 });
}

async function uniqueHandle(shopId: string, base: string): Promise<string> {
  let handle = base;
  let n = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.quiz.findUnique({
      where: { shopId_handle: { shopId, handle } },
    });
    if (!existing) return handle;
    n += 1;
    handle = `${base}-${n}`;
  }
}
