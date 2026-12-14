import { Link } from 'react-router-dom';
import type { Campaign, Pledge } from '../../types';
import { usdc } from '../../lib/format';
import { PLEDGE_LABEL } from '../../lib/campaignView';
import { EmptyState } from '../ui/States';

/** What the backer needs to do next on this campaign, if anything. */
export function pledgeAction(p: Pledge, c: Campaign): { label: string; href?: string } {
  if (c.status === 'in_vote') return { label: 'Vote now', href: `/c/${c.id}` };
  if (p.refundableUsdc > 0) return { label: 'Claim refund', href: `/c/${c.id}` };
  return { label: 'Nothing to do' };
}

interface Props {
  pledges: Pledge[];
  byId: Map<string, Campaign>;
}

/** Every pledge the wallet holds, with its status and the action it needs. */
export function Pledges({ pledges, byId }: Props) {
  if (pledges.length === 0) {
    return (
      <EmptyState
        title="No pledges yet"
        body="Back a campaign on Explore and it appears here, with any vote or refund you need to act on."
        action={<Link className="btn" to="/explore">Explore campaigns</Link>}
      />
    );
  }

  return (
    <ul className="dlist">
      {pledges.map((p) => {
        const c = byId.get(p.campaignId);
        if (!c) return null;
        const action = pledgeAction(p, c);
        return (
          <li key={p.campaignId} className="drow">
            <div className="dmain">
              <Link to={`/c/${c.id}`} className="dlink">{c.title}</Link>
              <p className="dmeta">
                {usdc(p.amountUsdc)} backed · {PLEDGE_LABEL[p.status]}
                {p.refundableUsdc > 0 && ` · ${usdc(p.refundableUsdc)} refundable`}
              </p>
            </div>
            <div className="dact">
              {action.href ? (
                <Link className="btn or" to={action.href}>{action.label}</Link>
              ) : (
                <span className="dmeta">{action.label}</span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
