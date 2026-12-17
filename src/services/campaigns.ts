// Campaign data contract. Pages read campaigns through services/index.ts only.
// The mock lives in services/mock/campaigns.ts; the live version will call the escrow contract and an indexer.
import type { CampaignDraft, Campaign, ChainEvent, Pledge } from '../types';

export interface CampaignService {
  list(): Promise<Campaign[]>;
  get(id: string): Promise<Campaign | undefined>;
  /**
   * Deploys a campaign from a validated draft and returns its id. The creator is the connected
   * wallet: on chain it is the transaction sender, so the caller does not pass an address.
   */
  create(draft: CampaignDraft): Promise<string>;
  /** Every pledge the wallet holds, one per campaign it has backed. */
  pledges(address: string): Promise<Pledge[]>;
  /** Campaigns this wallet created. */
  owned(address: string): Promise<Campaign[]>;
  /** The wallet's own on-chain events, oldest first. */
  activity(address: string): Promise<ChainEvent[]>;
  /** On-chain events for one campaign, oldest first. */
  events(id: string): Promise<ChainEvent[]>;
  /** The backer's pledge on this campaign, or null if the address has not backed it. */
  position(id: string, address: string): Promise<Pledge | null>;
}
