import { NextResponse, type NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { buildAuthUrl, isValidShopDomain, shopifyConfigured } from "@/lib/shopify";
import { error } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Begin Shopify OAuth.
 *   GET /api/auth?shop=<store>.myshopify.com
 */
export async function GET(req: NextRequest) {
  if (!shopifyConfigured()) {
    return error(
      "Shopify is not configured. Set SHOPIFY_API_KEY / SHOPIFY_API_SECRET, or use DEV_MODE.",
      500
    );
  }

  const shop = req.nextUrl.searchParams.get("shop");
  if (!shop || !isValidShopDomain(shop)) {
    return error("Provide a valid ?shop=<store>.myshopify.com", 400);
  }

  const state = nanoid(24);
  const res = NextResponse.redirect(buildAuthUrl(shop, state));
  res.cookies.set("pq_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return res;
}
