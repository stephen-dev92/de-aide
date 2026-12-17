// Display helpers for campaigns. Shared by Explore, Campaign and Dashboard.
import type { Campaign, CampaignStatus, Category } from '../types';

export const CATEGORY_LABEL: Record<Category, string> = {
  energy: 'Energy',
  health: 'Health',
  education: 'Education',
  water: 'Water',
  infrastructure: 'Infrastructure',
  other: 'Other',
};

/** The label a reader sees. For "other", the creator's own name wins when they gave one. */
export function categoryText(category: Category | '', otherCategory?: string): string {
  if (!category) return '';
  const own = otherCategory?.trim();
  return category === 'other' && own ? own : CATEGORY_LABEL[category];
}

export const STATUS_LABEL: Record<CampaignStatus, string> = {
  raising: 'Raising',
  in_vote: 'Vote open',
  active: 'In escrow',
  refunding: 'Refunding',
  complete: 'Complete',
};

/** Whole percent funded, capped at 100. */
export const percentFunded = (c: Campaign) =>
  c.goalUsdc > 0 ? Math.min(100, Math.round((c.raisedUsdc / c.goalUsdc) * 100)) : 0;

/** Days until the deadline, rounded up. Negative once the deadline has passed. */
export const daysLeft = (iso: string) => Math.ceil((Date.parse(iso) - Date.now()) / 864e5);

export const releasedCount = (c: Campaign) => c.milestones.filter((m) => m.status === 'released').length;

/** One line under the card: what the campaign is doing right now. */
export function statusLine(c: Campaign): string {
  switch (c.status) {
    case 'raising': {
      const days = daysLeft(c.deadline);
      const time = days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : 'Deadline passed';
      return `${time} · ${c.backerCount} backers`;
    }
    case 'in_vote': {
      const open = c.milestones.find((m) => m.status === 'in_vote');
      return open ? `Milestone ${open.index + 1} vote open` : 'Milestone vote open';
    }
    case 'active':
      return `${releasedCount(c)} of ${c.milestones.length} milestones released`;
    case 'refunding':
      return 'Refunds open for backers';
    case 'complete':
      return 'All milestones released';
  }
}
