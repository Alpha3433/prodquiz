import type { AnswerEntry, ScoredProduct } from "./types";

// Minimal shapes the engine needs (decoupled from Prisma models so it stays
// pure and unit-testable).
export interface EngineOption {
  id: string;
  weights: Record<string, number>;
  productIds: string[];
  collectionHandles: string[];
}

export interface EngineQuestion {
  id: string;
  options: EngineOption[];
}

export interface EngineProduct {
  id: string;
  shopifyId: string;
  tags: string[];
  available: boolean;
  title: string;
}

const DIRECT_PRODUCT_BOOST = 100; // an option explicitly pointing at a product
const COLLECTION_TAG_PREFIX = "collection:"; // convention: collection handles map to tags

/**
 * Score products for a set of answers.
 *
 * For every selected option we accumulate:
 *  - tag weights (option.weights[tag] added to every product carrying that tag)
 *  - collection boosts (option.collectionHandles matched against product tags
 *    using the `collection:<handle>` convention or a plain tag match)
 *  - direct product boosts (option.productIds matched against product.shopifyId)
 *
 * Returns products ranked by score (desc), available first, then title.
 */
export function scoreProducts(
  questions: EngineQuestion[],
  answers: AnswerEntry[],
  products: EngineProduct[]
): ScoredProduct[] {
  const optionById = new Map<string, EngineOption>();
  for (const q of questions) for (const o of q.options) optionById.set(o.id, o);

  // Aggregate signal across all chosen options.
  const tagWeights = new Map<string, number>();
  const collectionBoosts = new Map<string, number>();
  const directBoosts = new Set<string>();

  for (const answer of answers) {
    for (const optId of answer.optionIds) {
      const opt = optionById.get(optId);
      if (!opt) continue;
      for (const [tag, w] of Object.entries(opt.weights ?? {})) {
        const key = tag.toLowerCase();
        tagWeights.set(key, (tagWeights.get(key) ?? 0) + Number(w || 0));
      }
      for (const handle of opt.collectionHandles ?? []) {
        const key = handle.toLowerCase();
        collectionBoosts.set(key, (collectionBoosts.get(key) ?? 0) + 25);
      }
      for (const pid of opt.productIds ?? []) directBoosts.add(String(pid));
    }
  }

  const scored: ScoredProduct[] = products.map((p) => {
    const productTags = (p.tags ?? []).map((t) => t.toLowerCase());
    let score = 0;
    const matchedTags: string[] = [];

    for (const tag of productTags) {
      const w = tagWeights.get(tag);
      if (w) {
        score += w;
        matchedTags.push(tag);
      }
      // collection boost when product tag equals a boosted collection handle
      // (with or without the `collection:` prefix)
      const collKey = tag.startsWith(COLLECTION_TAG_PREFIX)
        ? tag.slice(COLLECTION_TAG_PREFIX.length)
        : tag;
      const cb = collectionBoosts.get(collKey);
      if (cb) score += cb;
    }

    if (directBoosts.has(p.shopifyId)) {
      score += DIRECT_PRODUCT_BOOST;
      matchedTags.push("direct-pick");
    }

    return { productId: p.id, shopifyId: p.shopifyId, score, matchedTags };
  });

  const productById = new Map(products.map((p) => [p.id, p]));

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const pa = productById.get(a.productId)!;
      const pb = productById.get(b.productId)!;
      if (pa.available !== pb.available) return pa.available ? -1 : 1;
      return pa.title.localeCompare(pb.title);
    });
}

/**
 * Top-N recommendation. Falls back to highest-availability products when the
 * answers produced no scored matches (so customers always see results).
 */
export function recommend(
  questions: EngineQuestion[],
  answers: AnswerEntry[],
  products: EngineProduct[],
  count: number
): ScoredProduct[] {
  const ranked = scoreProducts(questions, answers, products);
  if (ranked.length >= count) return ranked.slice(0, count);

  const usedIds = new Set(ranked.map((r) => r.productId));
  const fallback = products
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => (a.available === b.available ? 0 : a.available ? -1 : 1))
    .slice(0, count - ranked.length)
    .map<ScoredProduct>((p) => ({
      productId: p.id,
      shopifyId: p.shopifyId,
      score: 0,
      matchedTags: [],
    }));

  return [...ranked, ...fallback];
}
