// The escrow's vote rules, mirrored from contracts/src/CampaignEscrow.sol. The contract is the source of
// truth: change these only together with it. Amounts are USDC.

/** Largest share of the goal one backer can count in a milestone vote. CampaignEscrow.CAP_BPS. */
export const VOTE_CAP_BPS = 2_000;
/** Capped weight a milestone vote needs to reach quorum, as a share of the goal. CampaignEscrow.QUORUM_BPS. */
export const QUORUM_BPS = 5_000;
const BPS = 10_000;

/** The most one backer can count in a vote on a campaign with this goal. CampaignEscrow.weightCap(). */
export function weightCap(goalUsdc: number): number {
  return (goalUsdc * VOTE_CAP_BPS) / BPS;
}

/** A backer's vote weight: their pledge, capped at weightCap(goal). CampaignEscrow.pledgeWeight(). */
export function pledgeWeight(pledgeUsdc: number, goalUsdc: number): number {
  return Math.min(pledgeUsdc, weightCap(goalUsdc));
}

/** Capped weight a milestone vote needs to reach quorum. CampaignEscrow.quorumThreshold(). */
export function quorumThreshold(goalUsdc: number): number {
  return (goalUsdc * QUORUM_BPS) / BPS;
}
