import type { CampaignDraft } from '../../types';
import { CATEGORY_LABEL } from '../../lib/campaign';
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
        <div><dt>Category</dt><dd>{draft.category ? CATEGORY_LABEL[draft.category] : ''} · {draft.city}</dd></div>
        <div><dt>Goal</dt><dd>{usdc(draft.goalUsdc)}</dd></div>
        <div><dt>Deadline</dt><dd>{draft.deadline}</dd></div>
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
          <li>Backers vote yes or no on each milestone. Votes are weighted by the USDC each backer contributed.</li>
          <li>A milestone is released only when its vote reaches quorum and backers vote yes.</li>
          <li>If the campaign is inactive for 30 days, backers can claim refunds of what they have not had released.</li>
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
