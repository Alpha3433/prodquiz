import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { Shop } from "@prisma/client";

const COOKIE_NAME = "pq_shop";

function secret(): string {
  return process.env.APP_SECRET ?? "dev-insecure-secret";
}

/** Sign a shop domain into a tamper-proof cookie value. */
export function signShop(domain: string): string {
  const sig = crypto.createHmac("sha256", secret()).update(domain).digest("hex");
  return `${Buffer.from(domain).toString("base64url")}.${sig}`;
}

function verifyShopCookie(value: string | undefined): string | null {
  if (!value) return null;
  const [b64, sig] = value.split(".");
  if (!b64 || !sig) return null;
  const domain = Buffer.from(b64, "base64url").toString("utf8");
  const expected = crypto.createHmac("sha256", secret()).update(domain).digest("hex");
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  return domain;
}

export const SHOP_COOKIE = COOKIE_NAME;

/**
 * Resolve the active shop for an admin request.
 * - Production: read & verify the signed cookie set during OAuth.
 * - DEV_MODE: fall back to the first (seeded demo) shop so the admin is usable
 *   locally without completing the Shopify install flow.
 */
export async function getCurrentShop(): Promise<Shop | null> {
  const cookieStore = cookies();
  const domain = verifyShopCookie(cookieStore.get(COOKIE_NAME)?.value);

  if (domain) {
    const shop = await prisma.shop.findUnique({ where: { domain } });
    if (shop) return shop;
  }

  if (process.env.DEV_MODE === "true") {
    return prisma.shop.findFirst({ orderBy: { installedAt: "asc" } });
  }

  return null;
}
