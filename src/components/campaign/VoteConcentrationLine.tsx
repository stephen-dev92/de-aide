import type { VoteConcentration } from '../../services';
import { Skeleton } from '../ui/States';

/** The vote line's state on the page: still loading, failed, or the service's answer (null when no vote is open). */
export type VoteLineState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; concentration: VoteConcentration | null };

/**
 * How much of the open milestone vote its largest wallets hold. Each empty state says why there is no
 * number; the figure appears only when there is a vote with ballots to measure.
 */
export function VoteConcentrationLine({ state, onRetry }: { state: VoteLineState; onRetry: () => void }) {
  if (state.status === 'loading') {
    return (
      <p className="chero-vote">
        <span className="sr-only" role="status">Loading vote concentration</span>
        <Skeleton height={14} width="60%" />
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p className="chero-vote chero-vote--error" role="alert">
        Vote concentration did not load.{' '}
        <button type="button" className="text-btn" onClick={onRetry}>Try again</button>
      </p>
    );
  }

  const c = state.concentration;
  if (c === null) {
    return <p className="chero-vote chero-vote--empty">No milestone vote is open right now.</p>;
  }
  if (c.top3Percent === null) {
    return (
      <p className="chero-vote chero-vote--empty">
        Milestone {c.milestoneIndex + 1} is open for voting, but no wallet has voted yet.
      </p>
    );
  }

  const voted = c.voters === 1 ? '1 wallet has voted' : `${c.voters} wallets have voted`;
  return (
    <p className="chero-vote">
      {c.voters <= 3 ? 'Every wallet that voted holds' : 'Top 3 wallets hold'} <strong>{c.top3Percent}%</strong> of the vote
      <span className="chero-vote-meta">Milestone {c.milestoneIndex + 1} · {voted}</span>
    </p>
  );
}
