import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  exchangeCodeForToken,
  isValidShopDomain,
  syncProducts,
  verifyOAuthHmac,
} from "@/lib/shopify";
import { signShop, SHOP_COOKIE } from "@/lib/session";
import { error } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Shopify OAuth callback: verify, exchange token, persist shop, sync products. */
export async function GET(req: NextRequest) {
  const query = Object.fromEntries(req.nextUrl.searchParams.entries());
  const { shop, code, state } = query;

  if (!shop || !isValidShopDomain(shop) || !code) return error("Invalid callback", 400);
  if (!verifyOAuthHmac(query)) return error("HMAC validation failed", 401);

  const expectedState = req.cookies.get("pq_oauth_state")?.value;
  if (!expectedState || expectedState !== state) return error("State mismatch", 401);

  const { access_token, scope } = await exchangeCodeForToken(shop, code);

  const record = await prisma.shop.upsert({
    where: { domain: shop },
    create: { domain: shop, accessToken: access_token, scope, name: shop.split(".")[0] },
    update: { accessToken: access_token, scope },
  });

  // Best-effort initial product sync (don't block install on failure).
  try {
    await syncProducts(record.id);
  } catch {
    /* surfaced later via the admin "Sync products" button */
  }

  const res = NextResponse.redirect(`${process.env.APP_URL}/admin?shop=${shop}`);
  res.cookies.set(SHOP_COOKIE, signShop(shop), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  res.cookies.delete("pq_oauth_state");
  return res;
}
