// Labels and small derived values for the campaign page.
import type { ChainEventType, Milestone, PledgeStatus } from '../types';

export const EVENT_LABEL: Record<ChainEventType, string> = {
  Contributed: 'Contributed',
  VoteCast: 'Vote cast',
  ReleaseRequested: 'Release requested',
  FundsReleased: 'Funds released',
  RefundClaimed: 'Refund claimed',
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
