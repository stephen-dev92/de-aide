import type { CampaignStatus, MilestoneStatus } from '../../types';
import { STATUS_LABEL } from '../../lib/campaign';
import { MILESTONE_LABEL } from '../../lib/campaignView';

export function CampaignStatusTag({ status }: { status: CampaignStatus }) {
  return <span className={`ctag ctag--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function MilestoneTag({ status }: { status: MilestoneStatus }) {
  return <span className={`ctag ctag--${status}`}>{MILESTONE_LABEL[status]}</span>;
}

/** Links a proof by its IPFS content id (CID). The gateway is public; the CIDs in the mock are made up. */
export function proofHref(cid: string) {
  return `https://ipfs.io/ipfs/${cid}`;
}
