import { Link } from 'react-router-dom';
import type { Campaign, MilestoneStatus } from '../../types';
import { STATUS_LABEL, categoryText, percentFunded, statusLine } from '../../lib/campaign';
import { usdc } from '../../lib/format';
import { useTilt } from '../../hooks/useTilt';

const SLAB_CLASS: Record<MilestoneStatus, string> = {
  released: 'is-released',
  in_vote: 'is-vote',
  locked: '',
};

/** Small stack of slabs, one per milestone, in the same colours as the vault. */
export function SlabStack({ statuses }: { statuses: MilestoneStatus[] }) {
  return (
    <div className="slab-stack" aria-hidden="true">
      {statuses.map((status, i) => (
        <i key={i} className={SLAB_CLASS[status]} />
      ))}
    </div>
  );
}

export function CampaignCard({ campaign: c }: { campaign: Campaign }) {
  const pct = percentFunded(c);
  // The card tilts toward the pointer and lights up under it. Mouse only; see hooks/useTilt.ts.
  const tilt = useTilt<HTMLAnchorElement>();
  return (
    <Link to={`/c/${c.id}`} className="ccard" ref={tilt}>
      {c.coverUrl && <img className="ccard-cover" src={c.coverUrl} alt="" />}
      <SlabStack statuses={c.milestones.map((m) => m.status)} />
      <div className="ccard-meta">
        <span className="ccard-kick">{categoryText(c.category, c.otherCategory)} · {c.city}</span>
        <span className={`ctag ctag--${c.status}`}>{STATUS_LABEL[c.status]}</span>
      </div>
      <h3 className="ccard-title">{c.title}</h3>
      <p className="ccard-sum">{c.summary}</p>
      <div
        className="pbar"
        role="progressbar"
        aria-label={`${c.title} funded`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="ccard-foot">
        <span>{usdc(c.raisedUsdc)} of {usdc(c.goalUsdc)}</span>
        <span>{pct}%</span>
      </div>
      <p className="ccard-status">{statusLine(c)}</p>
    </Link>
  );
}
