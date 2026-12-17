import type { Campaign } from '../../types';
import { STATUS_LABEL, categoryText, percentFunded } from '../../lib/campaign';
import { shortAddress, usdc } from '../../lib/format';
import { Counter } from '../ui/Counter';
import { CampaignStatusTag } from './parts';
import { VoteConcentrationLine, type VoteLineState } from './VoteConcentrationLine';

interface Props {
  c: Campaign;
  vote: VoteLineState;
  onRetryVote: () => void;
}

/** Title block, creator, summary, a funding bar split by milestone status, and the open vote's concentration. */
export function CampaignHero({ c, vote, onRetryVote }: Props) {
  const pct = percentFunded(c);
  const sum = (s: Campaign['milestones'][number]['status']) =>
    c.milestones.filter((m) => m.status === s).reduce((a, m) => a + m.amountUsdc, 0);

  // Each segment's width is its share of the goal, scaled to the percent funded.
  const width = (s: Parameters<typeof sum>[0]) => (c.goalUsdc > 0 ? (sum(s) / c.goalUsdc) * pct : 0);
  const released = width('released');
  const inVote = width('in_vote');
  const locked = width('locked');

  return (
    <header className="chero">
      {c.coverUrl && <img className="chero-cover" src={c.coverUrl} alt={`Cover for ${c.title}`} />}
      <p className="kick">{categoryText(c.category, c.otherCategory)} · {c.city}</p>
      <div className="chero-tags">
        <CampaignStatusTag status={c.status} />
        {c.isSample && <span className="ctag">Sample</span>}
      </div>
      <h1 className="page-title">{c.title}</h1>
      <p className="chero-creator">
        Created by <span className="mono">{c.creator.ensName ?? shortAddress(c.creator.address)}</span>
      </p>
      <p className="page-lede">{c.summary}</p>

      <div
        className="fund"
        role="img"
        aria-label={`${pct}% funded, ${usdc(c.raisedUsdc)} of ${usdc(c.goalUsdc)}. Released ${usdc(sum('released'))}, in vote ${usdc(sum('in_vote'))}, locked ${usdc(sum('locked'))}.`}
      >
        <span className="fund-rel" style={{ width: `${released}%` }} />
        <span className="fund-vote" style={{ width: `${inVote}%` }} />
        <span className="fund-lock" style={{ width: `${locked}%` }} />
      </div>
      <ul className="fund-legend" aria-hidden="true">
        <li><i className="fund-rel" />Released {usdc(sum('released'))}</li>
        <li><i className="fund-vote" />In vote {usdc(sum('in_vote'))}</li>
        <li><i className="fund-lock" />Locked {usdc(sum('locked'))}</li>
      </ul>
      <p className="chero-funded">
        <strong><Counter value={c.raisedUsdc} suffix=" USDC" /></strong> raised of {usdc(c.goalUsdc)} · {pct}% · {STATUS_LABEL[c.status]}
      </p>
      <VoteConcentrationLine state={vote} onRetry={onRetryVote} />
    </header>
  );
}
