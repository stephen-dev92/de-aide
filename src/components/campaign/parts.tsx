import type { CampaignStatus, MilestoneStatus } from '../../types';
import { STATUS_LABEL } from '../../lib/campaign';
import { MILESTONE_LABEL } from '../../lib/campaignView';

export function CampaignStatusTag({ status }: { status: CampaignStatus }) {
  return <span className={`ctag ctag--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function MilestoneTag({ status }: { status: MilestoneStatus }) {
  return <span className={`ctag ctag--${status}`}>{MILESTONE_LABEL[status]}</span>;
}

/** Links a milestone's IPFS proof. The gateway is public; the CIDs in the mock are samples. */
export function proofHref(uri: string) {
  return `https://ipfs.io/ipfs/${uri.replace('ipfs://', '')}`;
}
