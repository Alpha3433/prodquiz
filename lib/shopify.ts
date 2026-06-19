import crypto from "crypto";
import { prisma } from "./prisma";

const API_VERSION = "2024-07";

export function shopifyConfigured(): boolean {
  return Boolean(process.env.SHOPIFY_API_KEY && process.env.SHOPIFY_API_SECRET);
}

export function isValidShopDomain(shop: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop);
}

/** Build the Shopify OAuth authorize URL. */
export function buildAuthUrl(shop: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.SHOPIFY_API_KEY ?? "",
    scope: process.env.SHOPIFY_SCOPES ?? "read_products",
    redirect_uri: `${process.env.APP_URL}/api/auth/callback`,
    state,
  });
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
}

/** Verify the HMAC signature on an OAuth callback query string. */
export function verifyOAuthHmac(query: Record<string, string>): boolean {
  const { hmac, signature, ...rest } = query;
  if (!hmac) return false;
  const message = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("&");
  const digest = crypto
    .createHmac("sha256", process.env.SHOPIFY_API_SECRET ?? "")
    .update(message)
    .digest("hex");
  return safeEqualHex(digest, hmac);
}

/** Verify a webhook HMAC (base64) against the raw request body. */
export function verifyWebhookHmac(rawBody: string, hmacHeader: string | null): boolean {
  if (!hmacHeader) return false;
  const digest = crypto
    .createHmac("sha256", process.env.SHOPIFY_API_SECRET ?? "")
    .update(rawBody, "utf8")
    .digest("base64");
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader));
  } catch {
    return false;
  }
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

/** Exchange an authorization code for a permanent access token. */
export async function exchangeCodeForToken(
  shop: string,
  code: string
): Promise<{ access_token: string; scope: string }> {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_API_KEY,
      client_secret: process.env.SHOPIFY_API_SECRET,
      code,
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed: ${res.status} ${await res.text()}`);
  return res.json();
}

interface ShopifyRestProduct {
  id: number;
  title: string;
  handle: string;
  body_html?: string;
  product_type?: string;
  vendor?: string;
  tags?: string;
  status?: string;
  images?: { src: string }[];
  image?: { src: string } | null;
  variants?: { price: string; available?: boolean }[];
}

/**
 * Sync products from a Shopify store into the local Product cache.
 * No-op when the shop has no access token (demo mode).
 */
export async function syncProducts(shopId: string): Promise<{ synced: number; skipped: boolean }> {
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop?.accessToken) return { synced: 0, skipped: true };

  let url: string | null = `https://${shop.domain}/admin/api/${API_VERSION}/products.json?limit=250`;
  let synced = 0;

  while (url) {
    const res: Response = await fetch(url, {
      headers: { "X-Shopify-Access-Token": shop.accessToken },
    });
    if (!res.ok) throw new Error(`Product fetch failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { products: ShopifyRestProduct[] };

    for (const p of data.products) {
      const tags = (p.tags ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const imageUrl = p.image?.src ?? p.images?.[0]?.src ?? null;
      const price = p.variants?.[0]?.price ? Number(p.variants[0].price) : null;

      await prisma.product.upsert({
        where: { shopId_shopifyId: { shopId, shopifyId: String(p.id) } },
        create: {
          shopId,
          shopifyId: String(p.id),
          title: p.title,
          handle: p.handle,
          description: p.body_html ?? null,
          imageUrl,
          price,
          url: `https://${shop.domain}/products/${p.handle}`,
          productType: p.product_type ?? null,
          vendor: p.vendor ?? null,
          tags,
          available: p.status === "active",
        },
        update: {
          title: p.title,
          handle: p.handle,
          description: p.body_html ?? null,
          imageUrl,
          price,
          url: `https://${shop.domain}/products/${p.handle}`,
          productType: p.product_type ?? null,
          vendor: p.vendor ?? null,
          tags,
          available: p.status === "active",
          syncedAt: new Date(),
        },
      });
      synced++;
    }

    url = parseNextLink(res.headers.get("link"));
  }

  return { synced, skipped: false };
}

/** Parse the `next` URL out of a Shopify cursor-pagination Link header. */
function parseNextLink(link: string | null): string | null {
  if (!link) return null;
  for (const part of link.split(",")) {
    const m = part.match(/<([^>]+)>;\s*rel="next"/);
    if (m) return m[1];
  }
  return null;
}
