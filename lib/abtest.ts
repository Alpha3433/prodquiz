// Weighted variant selection for A/B tests. Quizzes that share an
// experimentGroup compete for traffic in proportion to their trafficWeight.

export interface VariantCandidate {
  id: string;
  variantKey: string;
  trafficWeight: number;
}

export function pickVariant<T extends VariantCandidate>(candidates: T[]): T {
  if (candidates.length === 0) throw new Error("No variant candidates");
  if (candidates.length === 1) return candidates[0];

  const total = candidates.reduce((acc, c) => acc + Math.max(0, c.trafficWeight), 0);
  if (total <= 0) return candidates[Math.floor(Math.random() * candidates.length)];

  let r = Math.random() * total;
  for (const c of candidates) {
    r -= Math.max(0, c.trafficWeight);
    if (r <= 0) return c;
  }
  return candidates[candidates.length - 1];
}
