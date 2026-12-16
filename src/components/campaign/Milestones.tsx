import type { Campaign } from '../../types';
import { usdc } from '../../lib/format';
import { proofName, quorumPercent, shortCid, voteTimeLeft, yesShare } from '../../lib/campaignView';
import { MilestoneTag, proofHref } from './parts';

/** The release timeline: one row per milestone, with proof and vote results where they exist. */
export function Milestones({ c }: { c: Campaign }) {
  const count = c.milestones.length;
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
            {m.proofCid && (
              <a href={proofHref(m.proofCid)} target="_blank" rel="noopener noreferrer">
                {proofName(m.index, count)} <span className="mono">{shortCid(m.proofCid)}</span>
                <span className="sr-only"> (opens in a new tab)</span>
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
