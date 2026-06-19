import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { withDefaultSettings, withDefaultTheme } from "@/lib/types";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

const optionSchema = z.object({
  label: z.string(),
  value: z.string().nullish(),
  imageUrl: z.string().nullish(),
  weights: z.record(z.number()).default({}),
  productIds: z.array(z.string()).default([]),
  collectionHandles: z.array(z.string()).default([]),
});

const questionSchema = z.object({
  type: z.enum(["SINGLE", "MULTI", "EMAIL", "PHONE", "TEXT", "CONTENT", "LOADING"]).default("SINGLE"),
  title: z.string(),
  subtitle: z.string().nullish(),
  imageUrl: z.string().nullish(),
  required: z.boolean().default(true),
  settings: z.record(z.unknown()).default({}),
  options: z.array(optionSchema).default([]),
});

const importSchema = z.object({
  title: z.string().min(1),
  handle: z.string().optional(),
  description: z.string().nullish(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  settings: z.record(z.unknown()).optional(),
  theme: z.record(z.unknown()).optional(),
  questions: z.array(questionSchema).default([]),
});

/** Create a full quiz from a JSON definition (questions, options, theme, etc.). */
export async function POST(req: NextRequest) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const parsed = importSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return error(`Invalid quiz JSON: ${parsed.error.issues[0]?.message ?? "bad format"}`, 400);
  }
  const body = parsed.data;

  const handle = await uniqueHandle(shop.id, slugify(body.handle || body.title));

  const quiz = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: body.title,
      handle,
      description: body.description ?? null,
      status: body.status,
      settings: withDefaultSettings(body.settings) as unknown as object,
      theme: withDefaultTheme(body.theme) as unknown as object,
      questions: {
        create: body.questions.map((q, qi) => ({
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
        })),
      },
    },
  });

  return json({ quiz }, { status: 201 });
}

async function uniqueHandle(shopId: string, base: string): Promise<string> {
  let handle = base;
  let n = 1;
  while (await prisma.quiz.findUnique({ where: { shopId_handle: { shopId, handle } } })) {
    n += 1;
    handle = `${base}-${n}`;
  }
  return handle;
}
