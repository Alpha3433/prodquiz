import { prisma } from "./prisma";
import { isValidShopDomain } from "./shopify";
import type { Shop } from "@prisma/client";

/**
 * Resolve the shop for a storefront request. The widget passes the store's
 * myshopify domain; in DEV_MODE we fall back to the seeded demo shop so the
 * player works locally with no parameters.
 */
export async function resolveShop(shopParam?: string | null): Promise<Shop | null> {
  if (shopParam && isValidShopDomain(shopParam)) {
    const shop = await prisma.shop.findUnique({ where: { domain: shopParam } });
    if (shop) return shop;
  }
  if (process.env.DEV_MODE === "true") {
    return prisma.shop.findFirst({ orderBy: { installedAt: "asc" } });
  }
  return null;
}
