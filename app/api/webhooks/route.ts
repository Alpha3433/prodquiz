import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookHmac } from "@/lib/shopify";
import { json, error } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Shopify webhook receiver. Register topics like `app/uninstalled` and
 * `products/update` to point here. HMAC-verified against the raw body.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const hmac = req.headers.get("x-shopify-hmac-sha256");
  if (!verifyWebhookHmac(raw, hmac)) return error("Invalid HMAC", 401);

  const topic = req.headers.get("x-shopify-topic") ?? "";
  const shopDomain = req.headers.get("x-shopify-shop-domain") ?? "";
  const shop = await prisma.shop.findUnique({ where: { domain: shopDomain } });
  if (!shop) return json({ ok: true });

  if (topic === "app/uninstalled") {
    // Revoke our token; keep analytics data.
    await prisma.shop.update({ where: { id: shop.id }, data: { accessToken: null } });
  }

  // products/create|update|delete could re-sync here. Kept minimal for now.
  return json({ ok: true });
}
