import type { Campaign } from '../../types';
import { usdc } from '../../lib/format';
import { quorumPercent, yesShare, voteTimeLeft } from '../../lib/campaignView';
import { MilestoneTag, proofHref } from './parts';

/** The release timeline: one row per milestone, with proof and vote results where they exist. */
export function Milestones({ c }: { c: Campaign }) {
  return (
    <ol className="mlist" aria-label="Milestones">
      {c.milestones.map((m) => (
        <li key={m.index} className={`mitem mitem--${m.status}`}>
          <div className="mhead">
            <span className="mnum" aria-hidden="true">{m.index + 1}</span>
            <h3>{m.title}</h3>
            <MilestoneTag status={m.status} />
          </div>
          <p>{m.description}</p>
          <div className="mmeta">
            <span>{usdc(m.amountUsdc)}</span>
            {m.proofUri && (
              <a href={proofHref(m.proofUri)} target="_blank" rel="noopener noreferrer">
                Proof<span className="sr-only"> for milestone {m.index + 1} (opens in a new tab)</span>
              </a>
            )}
          </div>
          {m.proofNotes && <p className="mnote">{m.proofNotes}</p>}
          {m.status === 'in_vote' && (
            <div className="mvote">
              <div
                className="vbar"
                role="img"
                aria-label={`Yes ${yesShare(m)}%, no ${100 - yesShare(m)}%`}
              >
                <span className="vbar-yes" style={{ width: `${yesShare(m)}%` }} />
              </div>
              <p className="mmeta">
                <span>Yes {usdc(m.yesWeight)}</span>
                <span>No {usdc(m.noWeight)}</span>
                <span>Quorum {quorumPercent(m)}%</span>
                <span>{voteTimeLeft(m.voteEndsAt)}</span>
              </p>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
