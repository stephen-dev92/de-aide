import type { ChainEvent } from '../../types';
import { shortAddress, usdc } from '../../lib/format';
import { EVENT_LABEL, shortHash } from '../../lib/campaignView';
import { EmptyState } from '../ui/States';

/** On-chain events, newest first. The page passes them oldest first, as the chain orders them. */
export function Activity({ events }: { events: ChainEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        title="No on-chain activity yet"
        body="Contributions, votes and releases show up here once the escrow records them."
      />
    );
  }

  const newest = [...events].reverse();
  return (
    <ol className="alog" aria-label="On-chain events, newest first">
      {newest.map((e) => (
        <li key={e.id} className="aitem">
          <div>
            <strong>{EVENT_LABEL[e.type]}</strong>
            {e.milestoneIndex !== undefined && <span> · milestone {e.milestoneIndex + 1}</span>}
            {e.amountUsdc !== undefined && <span> · {usdc(e.amountUsdc)}</span>}
          </div>
          <div className="ameta">
            <span className="mono">{shortAddress(e.actor)}</span> · Block {e.blockNumber.toLocaleString('en-US')} ·{' '}
            <span className="mono">{shortHash(e.txHash)}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
