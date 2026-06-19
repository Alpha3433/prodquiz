import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  klaviyoApiKey: z.string().nullable().optional(),
  klaviyoListId: z.string().nullable().optional(),
});

/** Update per-shop integration settings (Klaviyo). */
export async function PUT(req: NextRequest) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Invalid body", 400);

  const updated = await prisma.shop.update({
    where: { id: shop.id },
    data: {
      klaviyoApiKey: parsed.data.klaviyoApiKey ?? undefined,
      klaviyoListId: parsed.data.klaviyoListId ?? undefined,
    },
  });

  return json({
    ok: true,
    shop: {
      domain: updated.domain,
      klaviyoApiKey: updated.klaviyoApiKey ? "********" : null,
      klaviyoListId: updated.klaviyoListId,
    },
  });
}
