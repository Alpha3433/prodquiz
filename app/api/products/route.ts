import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { serializeProduct } from "@/lib/serialize";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

/** List products (with tags) for the builder's product picker / tag autocomplete. */
export async function GET(req: NextRequest) {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  const q = req.nextUrl.searchParams.get("q")?.toLowerCase();
  const products = await prisma.product.findMany({
    where: { shopId: shop.id },
    orderBy: { title: "asc" },
    take: 500,
  });

  const filtered = q
    ? products.filter(
        (p) => p.title.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q))
      )
    : products;

  const allTags = Array.from(new Set(products.flatMap((p) => p.tags))).sort();

  return json({
    products: filtered.map((p) => ({ ...serializeProduct(p), tags: p.tags, available: p.available })),
    tags: allTags,
  });
}
