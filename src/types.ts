// Domain types. These mirror the planned escrow contract, so the UI can be
// swapped from mocks to real contract calls without changing the pages.
// Money is whole USDC in the UI; the services layer converts from the contract's 6-decimal units.

export type CampaignStatus = 'raising' | 'in_vote' | 'active' | 'refunding' | 'complete';
export type MilestoneStatus = 'locked' | 'in_vote' | 'released';
export type Category = 'energy' | 'health' | 'education' | 'water' | 'infrastructure' | 'other';

export interface Creator {
  address: string;
  ensName?: string;
}

export interface Milestone {
  index: number;
  title: string;
  description: string;
  amountUsdc: number;
  status: MilestoneStatus;
  /**
   * IPFS content id (CID) of the proof that unlocks this milestone: how the milestone before it was
   * spent. The last milestone holds the completion report instead.
   */
  proofCid?: string;
  proofNotes?: string;
  voteEndsAt?: string;    // ISO timestamp, set while in vote
  yesWeight: number;      // backer weight voting yes (in USDC-weighted units)
  noWeight: number;
  quorumWeight: number;
}

export interface Campaign {
  id: string;
  title: string;
  category: Category;
  /** Creator's own name for the "other" category. Off-chain metadata: the contract stores only the enum. */
  otherCategory?: string;
  city: string;
  summary: string;
  story: string;
  /** Cover image as a data URL. Off-chain metadata, like the rest of the page copy. */
  coverUrl?: string;
  creator: Creator;
  /** Where milestone money is paid. Set when the campaign is created; changed only between payments. */
  payoutAddress: string;
  goalUsdc: number;
  raisedUsdc: number;
  deadline: string;       // ISO timestamp
  status: CampaignStatus;
  milestones: Milestone[];
  backerCount: number;
  isSample: boolean;      // true for seeded demo campaigns
  createdAt: string;
}

export type PledgeStatus = 'locked' | 'vote_open' | 'refundable' | 'refunded' | 'settled';

export interface Pledge {
  campaignId: string;
  amountUsdc: number;
  status: PledgeStatus;
  refundableUsdc: number;
  voteWeight: number;
}

export type ChainEventType =
  | 'CampaignCreated'
  | 'Contributed'
  | 'VoteCast'
  | 'ReleaseRequested'
  | 'MilestoneReleased'
  | 'FundsWithdrawn'
  | 'RefundsOpened'
  | 'RefundClaimed'
  | 'PayoutAddressChanged';

/** Why refunds opened: the goal was missed at the deadline, a vote failed, or 30 days passed with no activity. */
export type RefundReason = 'goal_missed' | 'vote_failed' | 'inactive';

export interface ChainEvent {
  id: string;
  type: ChainEventType;
  campaignId: string;
  blockNumber: number;
  txHash: `0x${string}`;
  actor: string;
  amountUsdc?: number;
  milestoneIndex?: number;
  /** For VoteCast: true for a yes vote. */
  voteYes?: boolean;
  /** For RefundsOpened: why refunds opened. */
  refundReason?: RefundReason;
  timestamp: string;
}

export interface Wallet {
  address: string;
  chainId: number;
  ensName?: string;
}

export interface DraftMilestone {
  title: string;
  description: string;
  amountUsdc: number;
}

export interface CampaignDraft {
  title: string;
  category: Category | '';
  otherCategory: string;
  city: string;
  summary: string;
  story: string;
  coverDataUrl?: string;
  goalUsdc: number;
  deadline: string;       // YYYY-MM-DD
  payoutAddress: string;
  milestones: DraftMilestone[];
}
