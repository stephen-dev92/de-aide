// Draft rules for the Create wizard: empty values, validation, and local storage.
// Pages show the messages; the rules live here so they can be tested without rendering.
import type { CampaignDraft, DraftMilestone } from '../types';
import { usdc } from './format';
import { isWalletAddress } from './address';

export const STEPS = ['Basics', 'Goal and deadline', 'Milestones', 'Review and deploy'] as const;

export const LIMITS = {
  titleMax: 80,
  cityMax: 60,
  summaryMax: 160,
  storyMax: 2000,
  goalMin: 100,
  goalMax: 1_000_000,
  deadlineMaxDays: 365,
  milestonesMin: 2,
  milestonesMax: 5,
  /** The first milestone is paid when the goal is met, so it is capped at this share of the goal. */
  firstMilestonePercent: 35,
  otherCategoryMax: 40,
  /** Pictures up to 10 MB are accepted and shrunk in the browser before they are kept (see lib/cover.ts). */
  coverMaxBytes: 10 * 1024 * 1024,
} as const;

export const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const STORAGE_KEY = 'de-aide:draft';

export type Errors = Record<string, string>;

const blankMilestone = (): DraftMilestone => ({ title: '', description: '', amountUsdc: 0 });

export function emptyDraft(): CampaignDraft {
  return {
    title: '',
    category: '',
    otherCategory: '',
    city: '',
    summary: '',
    story: '',
    goalUsdc: 0,
    deadline: '',
    payoutAddress: '',
    milestones: [blankMilestone(), blankMilestone()],
  };
}

/** Local date as YYYY-MM-DD. Avoids the UTC shift that toISOString() would add. */
export function isoDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateBounds() {
  const min = new Date();
  min.setDate(min.getDate() + 1);
  const max = new Date();
  max.setDate(max.getDate() + LIMITS.deadlineMaxDays);
  return { min: isoDate(min), max: isoDate(max) };
}

export const milestonesTotal = (d: CampaignDraft) => d.milestones.reduce((a, m) => a + m.amountUsdc, 0);

/** The most the first milestone can hold: its share of the goal, in whole USDC, rounded down. */
export const firstMilestoneCap = (goal: number) => Math.floor((goal * LIMITS.firstMilestonePercent) / 100);

export function basicsErrors(d: CampaignDraft): Errors {
  const e: Errors = {};
  if (!d.title.trim()) e.title = 'Give the campaign a title.';
  else if (d.title.length > LIMITS.titleMax) e.title = `Keep the title under ${LIMITS.titleMax} characters.`;
  if (!d.category) e.category = 'Choose a category.';
  else if (d.category === 'other') {
    const name = d.otherCategory.trim();
    if (!name) e['other-category'] = 'Name the category, for example "Sanitation".';
    else if (name.length > LIMITS.otherCategoryMax) {
      e['other-category'] = `Keep the category name under ${LIMITS.otherCategoryMax} characters.`;
    }
  }
  if (!d.city.trim()) e.city = 'Enter the city or town where the work happens.';
  else if (d.city.length > LIMITS.cityMax) e.city = `Keep the city under ${LIMITS.cityMax} characters.`;
  if (!d.summary.trim()) e.summary = 'Write a one-line summary.';
  else if (d.summary.length > LIMITS.summaryMax) e.summary = `Keep the summary under ${LIMITS.summaryMax} characters.`;
  if (!d.story.trim()) e.story = 'Tell backers what the money is for.';
  else if (d.story.length > LIMITS.storyMax) e.story = `Keep the story under ${LIMITS.storyMax} characters.`;
  return e;
}

export function goalErrors(d: CampaignDraft): Errors {
  const e: Errors = {};
  if (!Number.isInteger(d.goalUsdc) || d.goalUsdc < LIMITS.goalMin) {
    e.goal = `Enter a goal of at least ${usdc(LIMITS.goalMin)}, in whole USDC.`;
  } else if (d.goalUsdc > LIMITS.goalMax) {
    e.goal = `The goal can be at most ${usdc(LIMITS.goalMax)}.`;
  }
  const { min, max } = dateBounds();
  if (!d.deadline) e.deadline = 'Pick a deadline.';
  else if (d.deadline < min) e.deadline = 'The deadline must be at least tomorrow.';
  else if (d.deadline > max) e.deadline = `The deadline can be at most ${LIMITS.deadlineMaxDays} days away.`;
  return e;
}

/** The payout address is set at creation. The field starts with the connected wallet. */
export function payoutErrors(d: CampaignDraft): Errors {
  return isWalletAddress(d.payoutAddress)
    ? {}
    : { payout: 'Enter a wallet address: 0x followed by 40 letters or numbers.' };
}

/** Errors for each milestone field, plus the count and the total against the goal. */
export function milestoneErrors(d: CampaignDraft): Errors {
  const e: Errors = {};
  if (d.milestones.length < LIMITS.milestonesMin || d.milestones.length > LIMITS.milestonesMax) {
    e.count = `Use between ${LIMITS.milestonesMin} and ${LIMITS.milestonesMax} milestones.`;
  }
  d.milestones.forEach((m, i) => {
    if (!m.title.trim()) e[`m${i}-title`] = `Milestone ${i + 1} needs a title.`;
    if (!m.description.trim()) e[`m${i}-description`] = `Milestone ${i + 1} needs a description.`;
    if (!Number.isInteger(m.amountUsdc) || m.amountUsdc < 1) {
      e[`m${i}-amount`] = `Milestone ${i + 1} needs an amount of at least 1 USDC.`;
    }
  });
  const first = d.milestones[0];
  if (first && d.goalUsdc > 0 && !e['m0-amount'] && first.amountUsdc > firstMilestoneCap(d.goalUsdc)) {
    e['m0-amount'] =
      `Milestone 1 can be at most ${usdc(firstMilestoneCap(d.goalUsdc))}, which is ${LIMITS.firstMilestonePercent}% of the goal.`;
  }
  if (milestonesTotal(d) !== d.goalUsdc) e.total = totalMessage(d);
  return e;
}

/** Live message: how far the milestones are from the goal. Empty when they add up exactly. */
export function totalMessage(d: CampaignDraft) {
  const diff = milestonesTotal(d) - d.goalUsdc;
  if (diff === 0) return '';
  return diff > 0
    ? `Milestones add up to ${usdc(milestonesTotal(d))}, which is ${usdc(diff)} over the goal. Lower an amount.`
    : `Milestones add up to ${usdc(milestonesTotal(d))}. ${usdc(-diff)} is still unassigned.`;
}

export function hasErrors(e: Errors) {
  return Object.keys(e).length > 0;
}

/** Stored drafts are untrusted input: keep the fields we know, and fall back to blanks for the rest. */
export function loadDraft(): CampaignDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CampaignDraft>;
    if (!parsed || !Array.isArray(parsed.milestones)) return null;
    const blank = emptyDraft();
    return {
      ...blank,
      ...parsed,
      otherCategory: String(parsed.otherCategory ?? ''),
      goalUsdc: Number(parsed.goalUsdc) || 0,
      payoutAddress: String(parsed.payoutAddress ?? '').trim(),
      milestones: parsed.milestones.slice(0, LIMITS.milestonesMax).map((m) => ({
        title: String(m?.title ?? ''),
        description: String(m?.description ?? ''),
        amountUsdc: Number(m?.amountUsdc) || 0,
      })),
    };
  } catch {
    return null;
  }
}

/**
 * Returns false when the browser refuses the write. The cover image is not stored here: a shrunk
 * picture can still be a megabyte or more, so it goes to IndexedDB (see lib/coverStore.ts).
 */
export function saveDraft(d: CampaignDraft): boolean {
  try {
    const text: Partial<CampaignDraft> = { ...d };
    delete text.coverDataUrl;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(text));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  localStorage.removeItem(STORAGE_KEY);
}
