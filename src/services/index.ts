// The only module the UI imports for data and chain access.
// To go live, point these exports at real implementations. Pages do not change.
import type { WalletService } from './wallet';
import { mockWallet } from './mock/wallet';
import { mockTx } from './mock/tx';
import type { CampaignService } from './campaigns';
import { mockCampaigns } from './mock/campaigns';

export const wallet: WalletService = mockWallet;
export const tx = mockTx;
export const campaigns: CampaignService = mockCampaigns;

export type { CampaignService } from './campaigns';

export { WALLET_OPTIONS, type WalletKind, type Session } from './wallet';
export { runTransaction, type ToastSink } from './transactions';
