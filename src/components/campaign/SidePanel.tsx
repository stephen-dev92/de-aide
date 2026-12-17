import { useState } from 'react';
import type { Campaign, Pledge } from '../../types';
import { useWallet } from '../../state/WalletContext';
import { useTx } from '../../hooks/useTx';
import { Button } from '../ui/Button';
import { Counter } from '../ui/Counter';
import { billsFor, emitFlow } from '../../scene/flow';
import { daysLeft, percentFunded } from '../../lib/campaign';
import { PLEDGE_LABEL, proofName, quorumPercent, shortCid, unlockText, voteTimeLeft, voteWeightText, yesShare } from '../../lib/campaignView';
import { usdc } from '../../lib/format';
import { proofHref } from './parts';

interface Props {
  c: Campaign;
  position: Pledge | null;
  onContributed: (amount: number) => void;
}

/** The action panel. What it offers depends on the campaign's status. */
export function SidePanel({ c, position, onContributed }: Props) {
  return (
    <div className="cpanel">
      {c.status === 'raising' && <RaisingPanel c={c} onContributed={onContributed} />}
      {c.status === 'in_vote' && <VotePanel c={c} position={position} />}
      {c.status === 'refunding' && <RefundPanel position={position} />}
      {c.status === 'active' && <EscrowPanel c={c} />}
      {c.status === 'complete' && <CompletePanel c={c} />}
      {position && (
        <section className="cpos" aria-labelledby="cpos-title">
          <p className="cpanel-kick" id="cpos-title">Your position</p>
          <p className="cpanel-value">{usdc(position.amountUsdc)} backed</p>
          <p className="cpanel-meta">{PLEDGE_LABEL[position.status]}</p>
          {position.refundableUsdc > 0 && <p className="cpanel-meta">Refundable: {usdc(position.refundableUsdc)}</p>}
        </section>
      )}
    </div>
  );
}

const QUICK_AMOUNTS = [50, 100, 250];

/** Two steps, as with an ERC-20 token: approve the escrow to spend USDC, then contribute. */
function RaisingPanel({ c, onContributed }: { c: Campaign; onContributed: (amount: number) => void }) {
  const { session, requireWallet } = useWallet();
  const run = useTx();
  const [raw, setRaw] = useState('250');
  const [approved, setApproved] = useState<number | null>(null);
  const [busy, setBusy] = useState<null | 'approve' | 'contribute'>(null);
  const [error, setError] = useState('');

  const remaining = c.goalUsdc - c.raisedUsdc;
  const amount = Number(raw);
  const days = daysLeft(c.deadline);
  const hint =
    raw.trim() === ''
      ? 'Enter an amount in whole USDC.'
      : !Number.isInteger(amount) || amount <= 0
        ? 'Use whole USDC, at least 1.'
        : amount > remaining
          ? `The goal needs ${usdc(remaining)} more. Enter up to that.`
          : `Up to ${usdc(remaining)} to reach the goal.`;
  const valid = raw.trim() !== '' && Number.isInteger(amount) && amount > 0 && amount <= remaining;

  const pick = (n: number) => {
    setRaw(String(Math.min(n, remaining)));
    setApproved(null);
    setError('');
  };

  const approve = () =>
    requireWallet(async () => {
      setBusy('approve');
      setError('');
      try {
        await run(`Approve ${amount} USDC`);
        setApproved(amount);
      } catch {
        setError('Approval did not go through. The notification has the details.');
      } finally {
        setBusy(null);
      }
    });

  const contribute = () =>
    requireWallet(async () => {
      setBusy('contribute');
      setError('');
      try {
        await run(`Contribute ${amount} USDC`);
        emitFlow('in', billsFor(amount)); // the notes fly into the vault
        onContributed(amount);
        setApproved(null);
        setRaw('250');
      } catch {
        setError('The contribution did not go through. The notification has the details.');
      } finally {
        setBusy(null);
      }
    });

  return (
    <section className="cpanel-section" aria-labelledby="back-title">
      <p className="cpanel-kick" id="back-title">Back this campaign</p>
      <p className="cpanel-value">
        <Counter value={c.raisedUsdc} suffix=" USDC" /> <span className="cpanel-of">of {usdc(c.goalUsdc)}</span>
      </p>
      <div className="pbar" role="progressbar" aria-label="Funded" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentFunded(c)}>
        <span style={{ width: `${percentFunded(c)}%` }} />
      </div>
      <p className="cpanel-meta">
        {c.backerCount} backers · {days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : 'Deadline passed'}
      </p>

      {remaining <= 0 ? (
        <p className="cpanel-note">The goal is reached. New contributions are closed.</p>
      ) : (
        <>
          <div className="ffield">
            <label htmlFor="back-amount">Amount (USDC)</label>
            <input
              id="back-amount"
              inputMode="numeric"
              value={raw}
              aria-invalid={!valid}
              aria-describedby="back-hint"
              onChange={(e) => {
                setRaw(e.target.value.replace(/[^0-9]/g, ''));
                setApproved(null);
                setError('');
              }}
            />
            <p id="back-hint" className={valid ? 'cpanel-hint' : 'cpanel-hint form-error'}>{hint}</p>
          </div>
          <div className="fchips" role="group" aria-label="Quick amounts">
            {QUICK_AMOUNTS.map((n) => (
              <button key={n} type="button" className="fchip" aria-pressed={raw === String(n)} onClick={() => pick(n)}>
                {n} USDC
              </button>
            ))}
          </div>
          <p className="cpanel-meta">Step {approved === null ? 1 : 2} of 2</p>
          {approved === null ? (
            <Button variant="primary" disabled={!valid || busy !== null} onClick={approve}>
              {busy === 'approve' ? 'Approving…' : session ? 'Approve USDC' : 'Connect wallet to back'}
            </Button>
          ) : (
            <Button variant="primary" disabled={busy !== null} onClick={contribute}>
              {busy === 'contribute' ? 'Contributing…' : `Contribute ${approved} USDC`}
            </Button>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </>
      )}
      <p className="cpanel-note">Your money stays in escrow. The first milestone is paid when the goal is met. Each later one unlocks only after backers approve proof.</p>
      <p className="cpanel-note">Refunds go back to the wallet you pay from, so keep access to that wallet.</p>
    </section>
  );
}

/** The open milestone vote: proof, live tally, quorum, and the vote buttons. */
function VotePanel({ c, position }: { c: Campaign; position: Pledge | null }) {
  const { session, requireWallet } = useWallet();
  const run = useTx();
  const [busy, setBusy] = useState<null | 'yes' | 'no'>(null);
  const [voted, setVoted] = useState<null | 'yes' | 'no'>(null);
  const [error, setError] = useState('');

  const open = c.milestones.find((m) => m.status === 'in_vote');
  if (!open) return <p className="cpanel-note">No milestone vote is open right now.</p>;

  const yes = yesShare(open);
  const quorum = quorumPercent(open);
  // Only backers vote. Without a wallet the button opens the connect flow instead.
  const canVote = !session || position !== null;

  const cast = (choice: 'yes' | 'no') =>
    requireWallet(async () => {
      setBusy(choice);
      setError('');
      try {
        await run(`Vote ${choice} on milestone ${open.index + 1}`);
        emitFlow('ring'); // a pulse through the vault
        setVoted(choice);
      } catch {
        setError('Your vote did not go through. The notification has the details.');
      } finally {
        setBusy(null);
      }
    });

  return (
    <section className="cpanel-section" aria-labelledby="vote-title">
      <p className="cpanel-kick" id="vote-title">Vote on milestone {open.index + 1}</p>
      <p className="cpanel-title">{open.title}</p>
      <p className="cpanel-note">{unlockText(open.index, c.milestones.length)}</p>
      {open.proofCid && (
        <p className="cpanel-meta">
          <a href={proofHref(open.proofCid)} target="_blank" rel="noopener noreferrer">
            {proofName(open.index, c.milestones.length)} <span className="mono">{shortCid(open.proofCid)}</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      )}
      {open.proofNotes && <p className="cpanel-note">{open.proofNotes}</p>}

      <div className="vbar" role="img" aria-label={`Yes ${yes}%, no ${100 - yes}%`}>
        <span className="vbar-yes" style={{ width: `${yes}%` }} />
      </div>
      <p className="cpanel-meta">
        Yes {usdc(open.yesWeight)} ({yes}%) · No {usdc(open.noWeight)}
      </p>
      <p className="cpanel-meta">Quorum {quorum}% · {voteTimeLeft(open.voteEndsAt)}</p>
      <p className="cpanel-meta">
        Your vote weight: {position ? voteWeightText(position.voteWeight, c.raisedUsdc) : 'none, because you have not backed this campaign'}
      </p>

      {voted ? (
        <p className="cpanel-note" role="status">You voted {voted}. The tally updates once the transaction confirms.</p>
      ) : (
        <div className="cpanel-actions">
          <Button variant="primary" disabled={!canVote || busy !== null} onClick={() => cast('yes')}>
            {busy === 'yes' ? 'Voting…' : session ? 'Vote yes' : 'Connect wallet to vote'}
          </Button>
          <Button disabled={!canVote || busy !== null} onClick={() => cast('no')}>
            {busy === 'no' ? 'Voting…' : 'Vote no'}
          </Button>
        </div>
      )}
      {session && !position && <p className="cpanel-note">Back the campaign to get a vote weight.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}

/** Refunds for a campaign that did not reach its goal, or stopped receiving votes. */
function RefundPanel({ position }: { position: Pledge | null }) {
  const { session, requireWallet } = useWallet();
  const run = useTx();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  const refundable = position?.refundableUsdc ?? 0;

  const claim = () =>
    requireWallet(async () => {
      setState('busy');
      setError('');
      try {
        await run(`Claim refund of ${refundable} USDC`);
        emitFlow('out', billsFor(refundable)); // notes flow back out to the backer
        setState('done');
      } catch {
        setState('idle');
        setError('The refund did not go through. The notification has the details.');
      }
    });

  return (
    <section className="cpanel-section" aria-labelledby="refund-title">
      <p className="cpanel-kick" id="refund-title">Refunds are open</p>
      <p className="cpanel-note">
        This campaign did not reach its goal, or stopped receiving votes. Backers can take their money back.
      </p>
      <p className="cpanel-meta">Refunds go back to the wallet each backer paid from.</p>
      {!session && <p className="cpanel-meta">Connect your wallet to see your refund.</p>}
      {session && !position && <p className="cpanel-meta">You have no pledge on this campaign.</p>}
      {session && position && <p className="cpanel-value">{usdc(refundable)} refundable to you</p>}
      {(!session || (position && refundable > 0)) && (
        <Button variant="primary" disabled={state !== 'idle'} onClick={claim}>
          {!session ? 'Connect wallet to claim' : state === 'busy' ? 'Claiming…' : state === 'done' ? 'Refund claimed' : 'Claim refund'}
        </Button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}

/** Funds sitting in escrow while milestones are being released. */
function EscrowPanel({ c }: { c: Campaign }) {
  const released = c.milestones.filter((m) => m.status === 'released');
  const releasedUsdc = released.reduce((a, m) => a + m.amountUsdc, 0);
  const next = c.milestones.find((m) => m.status !== 'released');
  return (
    <section className="cpanel-section" aria-labelledby="escrow-title">
      <p className="cpanel-kick" id="escrow-title">In escrow</p>
      <p className="cpanel-value">{usdc(c.raisedUsdc - releasedUsdc)}</p>
      <p className="cpanel-meta">{released.length} of {c.milestones.length} milestones released · {usdc(releasedUsdc)} released</p>
      {next && (
        <>
          <p className="cpanel-note">Next: milestone {next.index + 1}, {next.title}.</p>
          <p className="cpanel-note">{unlockText(next.index, c.milestones.length)}</p>
        </>
      )}
    </section>
  );
}

function CompletePanel({ c }: { c: Campaign }) {
  return (
    <section className="cpanel-section" aria-labelledby="done-title">
      <p className="cpanel-kick" id="done-title">Complete</p>
      <p className="cpanel-value">All {c.milestones.length} milestones released</p>
      <p className="cpanel-meta">{usdc(c.raisedUsdc)} was paid out to the creator in steps.</p>
    </section>
  );
}
