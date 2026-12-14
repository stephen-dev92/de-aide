// Campaign data contract. Pages read campaigns through services/index.ts only.
// The mock lives in services/mock/campaigns.ts; the live version will call the escrow contract and an indexer.
import type { Campaign } from '../types';

export interface CampaignService {
  list(): Promise<Campaign[]>;
  get(id: string): Promise<Campaign | undefined>;
}
