// Vote concentration: how much of a milestone vote the largest wallets carry.
// The escrow counts each wallet at its pledge, capped at 20% of the goal (CampaignEscrow.CAP_BPS).

/** Largest share of the goal one wallet can carry in a vote, in basis points. */
export const WEIGHT_CAP_BPS = 2_000;
const BPS = 10_000;

/** The most one wallet can carry in a vote on a campaign with this goal, in USDC. */
export function weightCap(goalUsdc: number): number {
  return (goalUsdc * WEIGHT_CAP_BPS) / BPS;
}

/** A wallet's vote weight in USDC: its pledge, capped at weightCap(goal). Mirrors CampaignEscrow.pledgeWeight. */
export function pledgeWeight(pledgeUsdc: number, goalUsdc: number): number {
  return Math.min(pledgeUsdc, weightCap(goalUsdc));
}

/**
 * Whole percent of the total weight held by the `count` largest wallets. Null when no wallet
 * carries any weight, so an empty vote never reads as 0% or NaN.
 */
export function topSharePercent(weights: number[], count = 3): number | null {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return null;
  const top = [...weights].sort((a, b) => b - a).slice(0, count).reduce((sum, w) => sum + w, 0);
  return Math.round((top / total) * 100);
}
