import { useEffect, useState, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePose } from '../scene/usePose';
import { campaignPose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';
import { useWallet } from '../state/WalletContext';
import { campaigns } from '../services';
import { pledgeWeight } from '../lib/voteRules';
import type { Campaign as CampaignData, ChainEvent, MilestoneStatus, Pledge } from '../types';
import { CampaignHero } from '../components/campaign/CampaignHero';
import { SidePanel } from '../components/campaign/SidePanel';
import { Milestones } from '../components/campaign/Milestones';
import { Activity } from '../components/campaign/Activity';
import { CampaignDock } from '../components/campaign/Dock';
import type { VoteLineState } from '../components/campaign/VoteConcentrationLine';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';

type TabId = 'story' | 'milestones' | 'updates' | 'activity';
const TABS: { id: TabId; label: string }[] = [
  { id: 'story', label: 'Story' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'updates', label: 'Updates' },
  { id: 'activity', label: 'Activity' },
];

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

export function Campaign() {
  const { id = '' } = useParams();
  const phone = useIsPhone();
  const { session } = useWallet();
  const address = session?.address;

  const [campaign, setCampaign] = useState<CampaignData | null>(null);
  const [events, setEvents] = useState<ChainEvent[]>([]);
  const [position, setPosition] = useState<Pledge | null>(null);
  const [load, setLoad] = useState<LoadState>('loading');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<TabId>('story');
  const [vote, setVote] = useState<VoteLineState>({ status: 'loading' });
  const [voteAttempt, setVoteAttempt] = useState(0);

  // The vault mirrors the milestones: one slab each, and coins flow only while the campaign is raising.
  const statuses: MilestoneStatus[] = campaign
    ? campaign.milestones.map((m) => m.status)
    : ['locked', 'locked', 'locked'];
  usePose(campaignPose(statuses, phone, campaign?.status === 'raising'));

  useEffect(() => {
    let live = true;
    setLoad('loading');
    Promise.all([campaigns.get(id), campaigns.events(id)]).then(
      ([c, ev]) => {
        if (!live) return;
        if (!c) {
          setLoad('missing');
          return;
        }
        setCampaign(c);
        setEvents(ev);
        setLoad('ready');
      },
      () => { if (live) setLoad('error'); },
    );
    return () => { live = false; };
  }, [id, attempt]);

  // The vote line loads on its own, so a failed vote request does not take the rest of the page down.
  useEffect(() => {
    if (load !== 'ready') return;
    let live = true;
    setVote({ status: 'loading' });
    campaigns.voteConcentration(id).then(
      (concentration) => { if (live) setVote({ status: 'ready', concentration }); },
      () => { if (live) setVote({ status: 'error' }); },
    );
    return () => { live = false; };
  }, [id, load, voteAttempt]);

  // The backer's pledge depends on the connected wallet, so it is loaded on its own.
  useEffect(() => {
    if (!address || load !== 'ready') {
      setPosition(null);
      return;
    }
    let live = true;
    campaigns.position(id, address).then((p) => { if (live) setPosition(p); });
    return () => { live = false; };
  }, [id, address, load]);

  // Show the contribution straight away. The mock does not write state back, so this is local only.
  const onContributed = (amount: number) => {
    setCampaign((c) => c && {
      ...c,
      raisedUsdc: c.raisedUsdc + amount,
      backerCount: position ? c.backerCount : c.backerCount + 1,
    });
    // The vote weight is the pledge capped at 20% of the goal, as the escrow counts it.
    const goal = campaign?.goalUsdc ?? 0;
    setPosition((p) => {
      const amountUsdc = (p?.amountUsdc ?? 0) + amount;
      const voteWeight = pledgeWeight(amountUsdc, goal);
      return p
        ? { ...p, amountUsdc, voteWeight }
        : { campaignId: id, amountUsdc, status: 'locked', refundableUsdc: 0, voteWeight };
    });
  };

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].id);
    document.getElementById(`tab-${TABS[next].id}`)?.focus();
  };

  return (
    <div className="page cpage">
      {load === 'loading' && (
        <div className="cskel" aria-busy="true">
          <p className="sr-only" role="status">Loading campaign</p>
          <Skeleton height={14} width="30%" />
          <Skeleton height={48} width="80%" />
          <Skeleton height={80} />
          <Skeleton height={12} />
        </div>
      )}

      {load === 'missing' && (
        <EmptyState
          title="Campaign not found"
          body="No campaign has this address. It may have been removed, or the link is wrong."
          action={<Link className="btn" to="/explore">Browse campaigns</Link>}
        />
      )}

      {load === 'error' && (
        <ErrorState
          title="This campaign did not load"
          body="Check your connection and try again."
          onRetry={() => setAttempt((a) => a + 1)}
        />
      )}

      {load === 'ready' && campaign && (
        <>
          <CampaignHero c={campaign} vote={vote} onRetryVote={() => setVoteAttempt((a) => a + 1)} />
          <div className="cbody">
            <aside className="cside" aria-label="Campaign actions" id="campaign-panel" tabIndex={-1}>
              <SidePanel c={campaign} position={position} onContributed={onContributed} />
            </aside>

            <div className="cmain">
              <div className="ctablist" role="tablist" aria-label="Campaign sections" onKeyDown={onTabKey}>
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    id={`tab-${t.id}`}
                    type="button"
                    role="tab"
                    className="ctab"
                    aria-selected={tab === t.id}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={tab === t.id ? 0 : -1}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="ctabpanel">
                {tab === 'story' && (
                  <div className="cstory">
                    <p>{campaign.story}</p>
                    <p>
                      The first milestone is paid when the goal is met. Each later one unlocks only after backers
                      approve proof of how the one before it was spent. The last milestone is a final holdback, released
                      after a completion report. If 30 days pass without the creator requesting the next release, backers can claim refunds, and
                      they go back to the wallet each backer paid from.
                    </p>
                  </div>
                )}
                {tab === 'milestones' && <Milestones c={campaign} />}
                {tab === 'updates' && (
                  <EmptyState
                    title="No updates yet"
                    body="Creators post progress notes here. Updates are off chain, so they are not part of the escrow."
                  />
                )}
                {tab === 'activity' && <Activity events={events} />}
              </div>
            </div>
          </div>
          <CampaignDock c={campaign} />
        </>
      )}
    </div>
  );
}
