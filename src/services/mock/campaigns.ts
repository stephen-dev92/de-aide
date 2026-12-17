// MOCK campaigns. Every record is a sample (isSample: true) and none of it is on chain.
// Deadlines are relative to today so the demo never goes stale.
import { delay } from '../delay';
import type { CampaignService } from '../campaigns';
import type { CampaignStatus, Campaign, ChainEvent, Milestone, MilestoneStatus, Pledge, PledgeStatus } from '../../types';
import { pledgeWeight, quorumThreshold } from '../../lib/voteRules';
import { mockWallet } from './wallet';
import { randomHex } from '../delay';
import { fakeCid } from './ipfs';
import { pledgeWeight, topSharePercent } from '../../lib/voteConcentration';

const DAY = 864e5;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();
const agoDays = (n: number) => new Date(Date.now() - n * DAY).toISOString();

// The first milestone is paid when the goal is met, with no vote. Every later one is unlocked by a vote,
// so only those carry vote weights and a proof. A proof describes the milestone before it.
function ms(index: number, title: string, description: string, amountUsdc: number, status: MilestoneStatus): Milestone {
  const voted = index > 0 && status !== 'locked';
  return {
    index,
    title,
    description,
    amountUsdc,
    status,
    yesWeight: voted ? Math.round(amountUsdc * 0.8) : 0,
    noWeight: status === 'in_vote' ? Math.round(amountUsdc * 0.1) : 0,
    quorumWeight: 0, // set from the goal in CAMPAIGNS below
    proofCid: voted ? fakeCid(`sample-${title}-${amountUsdc}`) : undefined,
    proofNotes: voted ? 'Receipts and photos uploaded by the creator. Sample data.' : undefined,
    voteEndsAt: status === 'in_vote' ? inDays(4) : undefined,
  };
}

// Sample campaigns. Each one pays out to its creator, so the payout address is filled in below.
const SAMPLES: Omit<Campaign, 'payoutAddress'>[] = [
  {
    id: 'solar-yaba',
    title: 'Solar kits for Yaba market stalls',
    category: 'energy',
    city: 'Lagos',
    summary: 'Forty market traders get a small solar kit so their freezers and phones stay on after dark.',
    story: 'Power cuts in Yaba cost traders their stock and their evening trade. This campaign buys panels, batteries and inverters, installed stall by stall.',
    creator: { address: '0x4B1e9c2A7f03d8E6b5a1C9d0F2e7A8b3C4d51E09' },
    goalUsdc: 7500,
    raisedUsdc: 6100,
    deadline: inDays(34),
    status: 'raising',
    milestones: [
      ms(0, 'Survey and procurement', 'Site survey for all forty stalls and purchase of panels and batteries.', 2500, 'locked'),
      ms(1, 'Installation, first twenty stalls', 'Install and commission the first half of the kits.', 2500, 'locked'),
      ms(2, 'Installation, remaining stalls', 'Finish the second half and hand over maintenance logs.', 2500, 'locked'),
    ],
    backerCount: 41,
    isSample: true,
    createdAt: agoDays(21),
  },
  {
    id: 'vaccine-fridge-ibadan',
    title: 'Vaccine fridge for a clinic in Ibadan',
    category: 'health',
    city: 'Ibadan',
    summary: 'A solar vaccine refrigerator for a primary clinic that has lost doses to power failures.',
    story: 'The clinic on the Bodija road keeps children’s vaccines cold with a generator it cannot always fuel. A solar fridge removes that risk.',
    creator: { address: '0x9a2F6e0B1c7D4a83E5f0C2b9d1A6e7F8c3B40a21' },
    goalUsdc: 4000,
    raisedUsdc: 4000,
    deadline: inDays(-3),
    status: 'in_vote',
    milestones: [
      ms(0, 'Purchase and delivery', 'Buy the solar vaccine fridge and deliver it to the clinic.', 1000, 'released'),
      ms(1, 'Installation and temperature log', 'Install, connect the panel and run thirty days of temperature logs.', 1500, 'in_vote'),
      ms(2, 'Staff training', 'Train two nurses on the fridge and the alarm system.', 1500, 'locked'),
    ],
    backerCount: 58,
    isSample: true,
    createdAt: agoDays(60),
  },
  {
    id: 'bootcamp-enugu',
    title: 'Coding bootcamp for forty students in Enugu',
    category: 'education',
    city: 'Enugu',
    summary: 'Twelve weeks of hands-on web development for forty learners, with a mentor for every five.',
    story: 'Most applicants to this bootcamp cannot pay tuition up front. Funding covers laptops, mentors and a stipend for the weeks spent in class.',
    creator: { address: '0x1cE7d3A9b0F5e2C8a6D4f1B7e9c0A3d2E8b6F547' },
    goalUsdc: 12000,
    raisedUsdc: 9800,
    deadline: inDays(12),
    status: 'raising',
    milestones: [
      ms(0, 'Cohort one, weeks 1–3', 'Laptops, venue and the first mentor cohort.', 3000, 'locked'),
      ms(1, 'Cohort one, weeks 4–8', 'Project phase with weekly reviews.', 3000, 'locked'),
      ms(2, 'Cohort one, weeks 9–12', 'Capstone builds and demo day.', 3000, 'locked'),
      ms(3, 'Placement support', 'Interview coaching and placement reports for the cohort.', 3000, 'locked'),
    ],
    backerCount: 77,
    isSample: true,
    createdAt: agoDays(35),
  },
  {
    id: 'borehole-kano',
    title: 'Borehole and hand pumps in Dala ward',
    category: 'water',
    city: 'Kano',
    summary: 'One solar-powered borehole and two hand pumps for a ward that walks an hour to the nearest tap.',
    story: 'The ward has no working water point since the last one dried out. The borehole is drilled, tested and handed to a water committee.',
    creator: { address: '0xD05b8a2E6c1F9e3B7d4A0c5f8E2b1C6a9D3e7F14' },
    goalUsdc: 9000,
    raisedUsdc: 9000,
    deadline: inDays(-40),
    status: 'active',
    milestones: [
      ms(0, 'Survey and drilling', 'Geophysical survey and drilling to aquifer depth.', 3000, 'released'),
      ms(1, 'Pump and solar array', 'Install the pump, panels and water tank.', 3000, 'released'),
      ms(2, 'Water test and handover', 'Lab test of the water and handover to the committee.', 3000, 'locked'),
    ],
    backerCount: 112,
    isSample: true,
    createdAt: agoDays(120),
  },
  {
    id: 'mobile-clinic-kaduna',
    title: 'Mobile clinic outreach in Kaduna',
    category: 'health',
    city: 'Kaduna',
    summary: 'Monthly outreach visits to four rural communities with a nurse, a midwife and basic medicines.',
    story: 'The clinic cannot reach villages beyond the district line. This campaign pays for a vehicle fuel budget and four months of outreach.',
    creator: { address: '0x6F3c0eA7b2D9e1C5a8f4B0d6E3c9A2b7F1e8D5a0' },
    goalUsdc: 6000,
    raisedUsdc: 2300,
    deadline: inDays(-9),
    status: 'refunding',
    milestones: [
      ms(0, 'Month one outreach', 'Four village visits with medicines and checks.', 1500, 'locked'),
      ms(1, 'Month two outreach', 'Repeat visits and referral transport.', 1500, 'locked'),
      ms(2, 'Month three outreach', 'Repeat visits and a community health report.', 1500, 'locked'),
      ms(3, 'Month four outreach', 'Final visits and handover of records.', 1500, 'locked'),
    ],
    backerCount: 19,
    isSample: true,
    createdAt: agoDays(90),
  },
  {
    id: 'rainwater-calabar',
    title: 'Rainwater tanks for three schools in Calabar',
    category: 'water',
    city: 'Calabar',
    summary: 'Roof gutters and 5,000-litre tanks for three primary schools that share one broken tap.',
    story: 'Pupils carry water from home to school every day. These tanks catch the rain from the school roofs and feed a handwashing station.',
    creator: { address: '0x2bE9a4C1d7F0e6B3a8D5c2F9b1E4a7d0C6f3B812' },
    goalUsdc: 5000,
    raisedUsdc: 5000,
    deadline: inDays(-60),
    status: 'complete',
    milestones: [
      ms(0, 'Gutters and tanks, school one', 'Gutters, stand and tank at the first school.', 1500, 'released'),
      ms(1, 'Gutters and tanks, school two', 'Same install at the second school.', 1500, 'released'),
      ms(2, 'Gutters, tanks and handwashing', 'Install at the third school with handwashing stations.', 2000, 'released'),
    ],
    backerCount: 64,
    isSample: true,
    createdAt: agoDays(150),
  },
  {
    id: 'library-ph',
    title: 'Community library in Port Harcourt',
    category: 'education',
    city: 'Port Harcourt',
    summary: 'A reading room with two thousand donated books, open to every school in the township.',
    story: 'The township has one library, and it closed in 2024. This campaign reopens the room, buys shelving and pays a part-time librarian.',
    creator: { address: '0x8dA1f5C0e9B3a7D2c6F4e8b1A0d9C3f7E5a2B461' },
    goalUsdc: 3500,
    raisedUsdc: 1200,
    deadline: inDays(5),
    status: 'raising',
    milestones: [
      ms(0, 'Room and shelving', 'Repair the room and build the shelves.', 1000, 'locked'),
      ms(1, 'Books and catalogue', 'Sort and catalogue the donated books.', 1250, 'locked'),
      ms(2, 'Librarian, first six months', 'Stipend for a part-time librarian.', 1250, 'locked'),
    ],
    backerCount: 14,
    isSample: true,
    createdAt: agoDays(18),
  },
  {
    id: 'minigrid-lokoja',
    title: 'Mini-grid for a fishing village near Lokoja',
    category: 'energy',
    city: 'Lokoja',
    summary: 'A solar mini-grid for two hundred households and the smokehouses that dry the catch.',
    story: 'The village runs its smokehouses on firewood and its homes on kerosene. A shared solar grid with metered access cuts both costs.',
    creator: { address: '0xF4c2D8b6A1e0C7f3B9a5d2E8c1F6b4A0e7D93c25' },
    goalUsdc: 20000,
    raisedUsdc: 13500,
    deadline: inDays(48),
    status: 'raising',
    milestones: [
      ms(0, 'Generation and storage', 'Panels, batteries and the inverter house.', 4000, 'locked'),
      ms(1, 'Distribution poles', 'Poles and cable to the first hundred homes.', 4000, 'locked'),
      ms(2, 'Distribution, remaining homes', 'Cable and meters to the rest of the village.', 4000, 'locked'),
      ms(3, 'Smokehouse connections', 'Electric dryers for four smokehouses.', 4000, 'locked'),
      ms(4, 'Operations and maintenance', 'Twelve months of maintenance and metering.', 4000, 'locked'),
    ],
    backerCount: 96,
    isSample: true,
    createdAt: agoDays(44),
  },
  {
    id: 'feeder-road-ogbomoso',
    title: 'Grading and drainage for a feeder road in Ogbomoso',
    category: 'infrastructure',
    city: 'Ogbomoso',
    summary: 'Gravel grading and two culverts on a two-kilometre feeder road that floods every rainy season.',
    story: 'Farm produce from eight villages rots on the feeder road each year. This campaign pays for grading, culverts and a drainage ditch.',
    creator: { address: '0x3aC8e1F5b9D2a6C0e4F7b1D8a3E9c5B2f0A7d6e8' },
    goalUsdc: 15000,
    raisedUsdc: 15000,
    deadline: inDays(-5),
    status: 'in_vote',
    milestones: [
      ms(0, 'Grading, first kilometre', 'Grade and compact the first kilometre.', 5000, 'released'),
      ms(1, 'Culverts and drainage', 'Two culverts and the drainage ditch on the second kilometre.', 5000, 'in_vote'),
      ms(2, 'Final grading and inspection', 'Final grading and an independent inspection.', 5000, 'locked'),
    ],
    backerCount: 88,
    isSample: true,
    createdAt: agoDays(75),
  },
];

// Every milestone carries its campaign's quorum, half the goal, as the contract sets it at creation.
// A released milestone passed its vote, so its yes weight reaches that quorum.
const CAMPAIGNS: Campaign[] = SAMPLES.map((c) => {
  const quorum = quorumThreshold(c.goalUsdc);
  return {
    ...c,
    payoutAddress: c.creator.address,
    milestones: c.milestones.map((m) => ({
      ...m,
      quorumWeight: quorum,
      yesWeight: m.status === 'released' && m.index > 0 ? Math.max(m.yesWeight, quorum) : m.yesWeight,
    })),
  };
});

const clone = (c: Campaign): Campaign => ({ ...c, milestones: c.milestones.map((m) => ({ ...m })) });

const BACKERS = [
  '0x5C0e2aD9b7F1c4E8a3d6B0f2C9e5A1d7F4b8E302',
  '0xa7D31f0cE9b5a2C8d4F6e1B3a0c7D9f2E5b8A1c4',
  '0xE2b9c6F0a3D7e1B5c8A4d2F9b0E6a3C7d1F8e590',
  '0x0f8B4d2A6c9E1b7F3a5D0e8C2b6A9d4F1c7E3a62',
];

/** One wallet's vote on a milestone, as the escrow records it. The weight is the pledge, capped at 20% of the goal. */
interface Ballot {
  wallet: string;
  pledgeUsdc: number;
  yes: boolean;
}

// Wallets that vote in the sample votes. A wallet can back more than one campaign.
const VOTERS = [
  '0x7b3E9c1a5D0f2B8e4C6a9D1f3E7b0A2c5D8e4F61',
  '0xC4a0f8D2e6B1c9A3d7F5e0B8a2C6d4E1f9A7b305',
  '0x2dF6a9E0c3B7d1F4a8C5e2B9f6D0a3C7e1B4d582',
  '0x95eA1c4B7d0F3a8E6c2B9d5F1a7C0e4D8b3A6f19',
  '0xe8B2d5F9a1C6e0B4d7A3f8C2b5E9d1A6c0F7e347',
  '0x41cF0b7E3a9D2c6F8e1B5d0A4c7E9f3B2a6D8c10',
  '0xA6d3E8b1F0c5a9D7e2B4f6C1d8A0e3B9c7F5a224',
  '0x18fB5e2D9c0A7b4F3e6C1d8B2a5E9f0D4c7A3b6e',
  '0xd0C7a4F1e8B3c6D9a2E5f0B7c1A4d8E3b6F9a02c',
  '0x6aE4b9C2d7F0a1E5c8B3f6D9e2A7b0C4d1F8e35a',
  '0xF3b1D8a6E0c4B9f2D7a5C1e8B3d6F0a9E4c2b71d',
];

// Ballots for the two votes that are open. Each side's total matches the milestone's yesWeight and
// noWeight, so the tally bars and the concentration figure describe the same votes.
const BALLOTS: Record<string, Record<number, Ballot[]>> = {
  'vaccine-fridge-ibadan': {
    1: [
      { wallet: VOTERS[0], pledgeUsdc: 1000, yes: true }, // pledged 1,000, counted at the 800 cap
      { wallet: VOTERS[1], pledgeUsdc: 200, yes: true },
      { wallet: VOTERS[2], pledgeUsdc: 120, yes: true },
      { wallet: VOTERS[3], pledgeUsdc: 80, yes: true },
      { wallet: VOTERS[4], pledgeUsdc: 100, yes: false },
      { wallet: VOTERS[5], pledgeUsdc: 50, yes: false },
    ],
  },
  'feeder-road-ogbomoso': {
    1: [
      { wallet: VOTERS[0], pledgeUsdc: 1200, yes: true },
      { wallet: VOTERS[1], pledgeUsdc: 900, yes: true },
      { wallet: VOTERS[2], pledgeUsdc: 500, yes: true },
      { wallet: VOTERS[3], pledgeUsdc: 400, yes: true },
      { wallet: VOTERS[4], pledgeUsdc: 300, yes: true },
      { wallet: VOTERS[5], pledgeUsdc: 300, yes: true },
      { wallet: VOTERS[6], pledgeUsdc: 200, yes: true },
      { wallet: VOTERS[7], pledgeUsdc: 200, yes: true },
      { wallet: VOTERS[8], pledgeUsdc: 250, yes: false },
      { wallet: VOTERS[9], pledgeUsdc: 150, yes: false },
      { wallet: VOTERS[10], pledgeUsdc: 100, yes: false },
    ],
  },
};

/** The ballots on one milestone's vote. Empty when nobody has voted on it. */
const ballotsFor = (campaignId: string, milestoneIndex: number): Ballot[] =>
  BALLOTS[campaignId]?.[milestoneIndex] ?? [];

/** Deterministic fake transaction hash, so the same campaign always shows the same events. */
function fakeHash(seed: string, n: number): `0x${string}` {
  let x = n + 1;
  for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) % 4294967291;
  let out = '';
  for (let i = 0; i < 64; i++) {
    x = (x * 1103515245 + 12345) % 4294967291;
    out += (x % 16).toString(16);
  }
  return `0x${out}`;
}

/** Builds a plausible event history from the campaign's current state. Sample only. */
function eventsFor(c: Campaign): ChainEvent[] {
  const raw: Omit<ChainEvent, 'id' | 'txHash' | 'blockNumber' | 'timestamp'>[] = [];
  const share = [0.5, 0.3, 0.2];
  let paid = 0;
  share.forEach((s, i) => {
    const amount = i === share.length - 1 ? c.raisedUsdc - paid : Math.round(c.raisedUsdc * s);
    paid += amount;
    if (amount > 0) raw.push({ type: 'Contributed', campaignId: c.id, actor: BACKERS[i], amountUsdc: amount });
  });
  for (const m of c.milestones) {
    if (m.status === 'locked') continue;
    // The first milestone is paid when the goal is met, so it has no release request.
    if (m.index > 0) raw.push({ type: 'ReleaseRequested', campaignId: c.id, actor: c.creator.address, milestoneIndex: m.index });
    if (m.status === 'in_vote') {
      for (const b of ballotsFor(c.id, m.index)) {
        raw.push({
          type: 'VoteCast',
          campaignId: c.id,
          actor: b.wallet,
          milestoneIndex: m.index,
          amountUsdc: pledgeWeight(b.pledgeUsdc, c.goalUsdc),
          voteYes: b.yes,
        });
      }
    }
    if (m.status === 'released') {
      raw.push({ type: 'MilestoneReleased', campaignId: c.id, actor: c.creator.address, milestoneIndex: m.index, amountUsdc: m.amountUsdc });
    }
  }
  const base = 9_412_000 + c.id.length * 137;
  return raw.map((e, i) => ({
    ...e,
    id: `${c.id}-${i}`,
    blockNumber: base + i * 212,
    txHash: fakeHash(c.id, i),
    timestamp: agoDays(Math.max(0, 60 - i * 2)),
  }));
}

/** Pledge status for each campaign status, as a backer would see it. */
const POSITION_STATUS: Record<CampaignStatus, PledgeStatus> = {
  raising: 'locked',
  in_vote: 'vote_open',
  active: 'locked',
  refunding: 'refundable',
  complete: 'settled',
};

// Wallet-level demo rules, based on the last hex digit of the address. Sample only.
const hexDigit = (address: string) => parseInt(address.slice(-1), 16);
/** Even digit: the wallet has backed every campaign with 250 USDC. */
const isBacker = (address: string) => hexDigit(address) % 2 === 0;
/** Odd digit: the wallet also owns two demo campaigns, on top of any it created. */
const isDemoOwner = (address: string) => hexDigit(address) % 2 === 1;
const DEMO_OWNED = ['vaccine-fridge-ibadan', 'solar-yaba'];
const PLEDGE_AMOUNT = 250;

function pledgeOn(c: Campaign): Pledge {
  return {
    campaignId: c.id,
    amountUsdc: PLEDGE_AMOUNT,
    status: POSITION_STATUS[c.status],
    refundableUsdc: c.status === 'refunding' ? PLEDGE_AMOUNT : 0,
    voteWeight: pledgeWeight(PLEDGE_AMOUNT, c.goalUsdc),
  };
}

function pledgesOf(address: string): Pledge[] {
  return isBacker(address) ? CAMPAIGNS.map(pledgeOn) : [];
}

function ownedBy(address: string): Campaign[] {
  const a = address.toLowerCase();
  return CAMPAIGNS.filter(
    (c) => c.creator.address.toLowerCase() === a || (isDemoOwner(address) && DEMO_OWNED.includes(c.id)),
  );
}

function activityOf(address: string): ChainEvent[] {
  const raw: Omit<ChainEvent, 'id' | 'txHash' | 'blockNumber' | 'timestamp'>[] = [];
  for (const p of pledgesOf(address)) {
    raw.push({ type: 'Contributed', campaignId: p.campaignId, actor: address, amountUsdc: p.amountUsdc });
  }
  for (const c of ownedBy(address)) {
    for (const m of c.milestones) {
      if (m.status === 'locked') continue;
      if (m.index > 0) raw.push({ type: 'ReleaseRequested', campaignId: c.id, actor: address, milestoneIndex: m.index });
      if (m.status === 'released') {
        raw.push({ type: 'MilestoneReleased', campaignId: c.id, actor: address, milestoneIndex: m.index, amountUsdc: m.amountUsdc });
      }
    }
  }
  return raw.map((e, i) => ({
    ...e,
    id: `own-${i}`,
    blockNumber: 9_412_000 + i * 180,
    txHash: fakeHash(address, i),
    timestamp: agoDays(Math.max(0, 60 - i * 3)),
  }));
}

export const mockCampaigns: CampaignService = {
  async pledges(address) {
    await delay(400, 900);
    return pledgesOf(address).map((p) => ({ ...p }));
  },
  async owned(address) {
    await delay(400, 900);
    return ownedBy(address).map(clone);
  },
  async activity(address) {
    await delay(400, 900);
    return activityOf(address);
  },
  async list() {
    await delay();
    return CAMPAIGNS.map(clone);
  },
  async get(id) {
    await delay();
    const found = CAMPAIGNS.find((c) => c.id === id);
    return found && clone(found);
  },
  async create(draft) {
    await delay(400, 900);
    // The creator is whoever is connected. The mock wallet keeps that in localStorage.
    const session = await mockWallet.restore();
    const slug = draft.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const id = `${slug || 'campaign'}-${randomHex(2)}`;
    const deadline = new Date(`${draft.deadline}T23:59:59`).toISOString();
    const category = draft.category === '' ? 'other' : draft.category;
    CAMPAIGNS.unshift({
      id,
      title: draft.title,
      category,
      otherCategory: category === 'other' ? draft.otherCategory.trim() || undefined : undefined,
      city: draft.city,
      summary: draft.summary,
      story: draft.story,
      coverUrl: draft.coverDataUrl,
      creator: { address: session?.address ?? `0x${randomHex(20)}` },
      payoutAddress: draft.payoutAddress,
      goalUsdc: draft.goalUsdc,
      raisedUsdc: 0,
      deadline,
      status: 'raising',
      milestones: draft.milestones.map((m, i) => ({
        index: i,
        title: m.title,
        description: m.description,
        amountUsdc: m.amountUsdc,
        status: 'locked' as const,
        yesWeight: 0,
        noWeight: 0,
        quorumWeight: quorumThreshold(draft.goalUsdc),
      })),
      backerCount: 0,
      isSample: false,
      createdAt: new Date().toISOString(),
    });
    return id;
  },
  async events(id) {
    await delay(400, 900);
    const found = CAMPAIGNS.find((c) => c.id === id);
    return found ? eventsFor(found) : [];
  },
  async position(id, address) {
    await delay(400, 900);
    const found = CAMPAIGNS.find((c) => c.id === id);
    // Demo rule: wallets whose last hex digit is even have backed every campaign with 250 USDC.
    if (!found || parseInt(address.slice(-1), 16) % 2 !== 0) return null;
    const amount = 250;
    return {
      campaignId: id,
      amountUsdc: amount,
      status: POSITION_STATUS[found.status],
      refundableUsdc: found.status === 'refunding' ? amount : 0,
      voteWeight: pledgeWeight(amount, found.goalUsdc),
    };
  },
  async voteConcentration(id) {
    await delay(400, 900);
    const found = CAMPAIGNS.find((c) => c.id === id);
    const open = found?.milestones.find((m) => m.status === 'in_vote');
    if (!found || !open) return null;
    const ballots = ballotsFor(found.id, open.index);
    return {
      milestoneIndex: open.index,
      voters: ballots.length,
      top3Percent: topSharePercent(ballots.map((b) => pledgeWeight(b.pledgeUsdc, found.goalUsdc))),
    };
  },
};
