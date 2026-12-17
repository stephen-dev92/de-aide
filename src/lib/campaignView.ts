// Labels and small derived values for the campaign page.
import type { ChainEventType, Milestone, PledgeStatus } from '../types';
import { usdc } from './format';
import { VOTE_CAP_BPS, pledgeWeight, weightCap } from './voteRules';

export const EVENT_LABEL: Record<ChainEventType, string> = {
  CampaignCreated: 'Campaign created',
  Contributed: 'Contributed',
  VoteCast: 'Vote cast',
  ReleaseRequested: 'Release requested',
  MilestoneReleased: 'Milestone released',
  FundsWithdrawn: 'Funds withdrawn',
  RefundsOpened: 'Refunds opened',
  RefundClaimed: 'Refund claimed',
  PayoutAddressChanged: 'Payout address changed',
};

export const PLEDGE_LABEL: Record<PledgeStatus, string> = {
  locked: 'Locked in escrow',
  vote_open: 'Vote open',
  refundable: 'Refundable',
  refunded: 'Refunded',
  settled: 'Settled',
};

export const MILESTONE_LABEL: Record<Milestone['status'], string> = {
  locked: 'Locked',
  in_vote: 'Vote open',
  released: 'Released',
};

/** Shortens a transaction hash: 0x1234…abcd. */
export const shortHash = (hash: string) => `${hash.slice(0, 8)}…${hash.slice(-4)}`;

/** Shortens an IPFS content id (CID) for display: bafybeigd…k3q2x7. */
export const shortCid = (cid: string) => `${cid.slice(0, 10)}…${cid.slice(-6)}`;

/**
 * The name of a proof. A milestone's proof describes the milestone before it, so the proof on
 * milestone 2 is "Proof of milestone 1". The last milestone's proof is the completion report.
 */
export function proofName(index: number, count: number) {
  return index === count - 1 ? 'Completion report' : `Proof of milestone ${index}`;
}

/** What a vote on this milestone approves, in plain words. `index` is the milestone being unlocked. */
export function unlockText(index: number, count: number) {
  return index === count - 1
    ? 'Approve the completion report to release the final holdback.'
    : `Approve how milestone ${index} was spent to unlock milestone ${index + 1}.`;
}

/** Yes share of the votes cast so far, as a percent. 0 when nobody has voted. */
export function yesShare(m: Milestone) {
  const total = m.yesWeight + m.noWeight;
  return total > 0 ? Math.round((m.yesWeight / total) * 100) : 0;
}

/** How far the vote is toward quorum, capped at 100. */
export function quorumPercent(m: Milestone) {
  const cast = m.yesWeight + m.noWeight;
  return m.quorumWeight > 0 ? Math.min(100, Math.round((cast / m.quorumWeight) * 100)) : 0;
}

/** Time left in a vote, for example "3 days left" or "5 hours left". */
export function voteTimeLeft(iso: string | undefined) {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return 'Vote closed';
  const hours = Math.ceil(ms / 36e5);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  const days = Math.ceil(hours / 24);
  return `${days} days left`;
}

/** Largest share of the goal one backer can count in a milestone vote. Same rule as CampaignEscrow.CAP_BPS. */
export const VOTE_CAP_PERCENT = VOTE_CAP_BPS / 100;

/**
 * A backer's vote weight in words, against the goal. The escrow counts the pledge, capped at
 * VOTE_CAP_PERCENT of the goal (CampaignEscrow.pledgeWeight). Both amounts are USDC.
 */
export function voteWeightText(pledgeUsdc: number, goalUsdc: number) {
  const weight = pledgeWeight(pledgeUsdc, goalUsdc);
  const capText = `${VOTE_CAP_PERCENT}% of the goal`;
  if (weight < pledgeUsdc) {
    return `${usdc(weight)}, the most one backer can count, which is ${capText}. You gave ${usdc(pledgeUsdc)}.`;
  }
  return `${usdc(weight)}, all of your pledge. One backer can count up to ${usdc(weightCap(goalUsdc))}, which is ${capText}.`;
}
