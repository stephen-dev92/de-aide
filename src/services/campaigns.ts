// Campaign data contract. Pages read campaigns through services/index.ts only.
// The mock lives in services/mock/campaigns.ts; the live version will call the escrow contract and an indexer.
import type { Campaign, ChainEvent, Pledge } from '../types';

export interface CampaignService {
  list(): Promise<Campaign[]>;
  get(id: string): Promise<Campaign | undefined>;
  /** On-chain events for one campaign, oldest first. */
  events(id: string): Promise<ChainEvent[]>;
  /** The backer's pledge on this campaign, or null if the address has not backed it. */
  position(id: string, address: string): Promise<Pledge | null>;
}
