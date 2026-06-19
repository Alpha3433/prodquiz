import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { syncProducts } from "@/lib/shopify";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Pull the latest products from Shopify into the local cache. */
export async function POST() {
  const shop = await getCurrentShop();
  if (!shop) return error("Unauthorized", 401);

  try {
    const result = await syncProducts(shop.id);
    const count = await prisma.product.count({ where: { shopId: shop.id } });
    return json({ ...result, total: count });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Sync failed", 500);
  }
}
