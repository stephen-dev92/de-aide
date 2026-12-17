import type { CampaignDraft } from '../../types';
import { categoryText } from '../../lib/campaign';
import { VOTE_CAP_PERCENT } from '../../lib/campaignView';
import { LIMITS } from '../../lib/draft';
import { usdc } from '../../lib/format';
import { Button } from '../ui/Button';

interface Props {
  draft: CampaignDraft;
  connected: boolean;
  deploying: boolean;
  error: string;
  onDeploy: () => void;
}

/** Summary of everything the user entered, the backer rules, and the deploy button. */
export function ReviewStep({ draft, connected, deploying, error, onDeploy }: Props) {
  const total = draft.milestones.reduce((a, m) => a + m.amountUsdc, 0);
  return (
    <div className="review">
      <dl className="review-list">
        <div><dt>Title</dt><dd>{draft.title}</dd></div>
        <div><dt>Category</dt><dd>{categoryText(draft.category, draft.otherCategory)} · {draft.city}</dd></div>
        <div><dt>Goal</dt><dd>{usdc(draft.goalUsdc)}</dd></div>
        <div><dt>Deadline</dt><dd>{draft.deadline}</dd></div>
        <div><dt>Payout address</dt><dd className="mono">{draft.payoutAddress}</dd></div>
        <div><dt>Milestones</dt><dd>{draft.milestones.length} totalling {usdc(total)}</dd></div>
      </dl>

      <ol className="review-milestones">
        {draft.milestones.map((m, i) => (
          <li key={i}>
            <span>{i + 1}. {m.title}</span>
            <span className="mono">{usdc(m.amountUsdc)}</span>
          </li>
        ))}
      </ol>

      <section className="rules" aria-labelledby="rules-title">
        <h3 id="rules-title">Backer rules</h3>
        <ul>
          <li>The first milestone is paid when the goal is met. It can be at most {LIMITS.firstMilestonePercent}% of the goal.</li>
          <li>Each milestone after the first unlocks after backers approve proof of how the one before it was spent.</li>
          <li>The last milestone is a final holdback. It unlocks after backers approve a completion report.</li>
          <li>Votes are weighted by what each backer contributed to the whole campaign. No backer counts for more than {VOTE_CAP_PERCENT}% of the goal.</li>
          <li>A vote passes only when it reaches quorum and a majority votes yes. If a vote closes without passing, it fails and opens refunds for everything still locked.</li>
          <li>Refunds go back to the wallet each backer paid from. Backers are told this before they pay.</li>
          <li>If 30 days pass without the creator requesting the next release, refunds open for everything still locked. The 30 days count from the last release or request.</li>
          <li>If the goal is not reached by the deadline, backers can claim full refunds.</li>
        </ul>
      </section>

      <div className="deploy">
        <Button variant="primary" disabled={deploying} onClick={onDeploy}>
          {deploying ? 'Deploying…' : connected ? 'Deploy campaign' : 'Connect wallet to deploy'}
        </Button>
        <p className="cpanel-hint">
          Deploying sends one transaction from your wallet. The campaign then has its own page.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
