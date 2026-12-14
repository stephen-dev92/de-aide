import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Campaign, Milestone } from '../../types';
import { useTx } from '../../hooks/useTx';
import { emitFlow } from '../../scene/flow';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/States';
import { Field, fieldAria } from '../create/Field';
import { CampaignStatusTag, MilestoneTag } from '../campaign/parts';
import { percentFunded, daysLeft, STATUS_LABEL } from '../../lib/campaign';
import { quorumPercent, voteTimeLeft, yesShare } from '../../lib/campaignView';
import { usdc } from '../../lib/format';

/** Requested milestones, keyed by campaign id, so the list can show them before a refresh. */
export type Requested = Record<string, number[]>;

interface Props {
  owned: Campaign[];
  requested: Requested;
  onRequested: (campaignId: string, index: number) => void;
}

export function MyCampaigns({ owned, requested, onRequested }: Props) {
  if (owned.length === 0) {
    return (
      <EmptyState
        title="You have not created a campaign"
        body="Start one with the wizard. It deploys from this wallet, and you manage its releases here."
        action={<Link className="btn" to="/create">Start a campaign</Link>}
      />
    );
  }
  return (
    <div className="dcamps">
      {owned.map((c) => (
        <CampaignManage key={c.id} c={c} requested={requested[c.id] ?? []} onRequested={onRequested} />
      ))}
    </div>
  );
}

function CampaignManage({ c, requested, onRequested }: { c: Campaign; requested: number[]; onRequested: Props['onRequested'] }) {
  const pct = percentFunded(c);
  const days = daysLeft(c.deadline);
  // A release can only be asked for once the goal is funded, so raising campaigns are excluded.
  const canRequest = c.status === 'active' || c.status === 'in_vote';
  return (
    <article className="dcamp">
      <header className="dcamp-head">
        <div>
          <Link to={`/c/${c.id}`} className="dlink">{c.title}</Link>
          <p className="dmeta">
            {usdc(c.raisedUsdc)} of {usdc(c.goalUsdc)} · {pct}% · {c.backerCount} backers ·{' '}
            {days > 0 ? `${days} days left` : 'Deadline passed'}
          </p>
        </div>
        <CampaignStatusTag status={c.status} />
      </header>

      <div className="pbar" role="progressbar" aria-label={`${c.title} funded`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>

      <ol className="dms" aria-label={`Milestones of ${c.title}`}>
        {c.milestones.map((m) => (
          <MilestoneRow key={m.index} m={m} requested={requested.includes(m.index)} />
        ))}
      </ol>

      {canRequest && <ReleaseForm c={c} requested={requested} onRequested={onRequested} />}
      {!canRequest && (
        <p className="dmeta">{STATUS_LABEL[c.status]}. Releases are not requested in this state.</p>
      )}
    </article>
  );
}

function MilestoneRow({ m, requested }: { m: Milestone; requested: boolean }) {
  const yes = yesShare(m);
  return (
    <li className="dm">
      <div className="dm-head">
        <span>{m.index + 1}. {m.title}</span>
        <span className="dmeta">{usdc(m.amountUsdc)}</span>
        {requested && m.status === 'locked' ? <span className="ctag ctag--in_vote">Requested</span> : <MilestoneTag status={m.status} />}
      </div>
      {m.status === 'in_vote' && (
        <div className="dvote">
          <div className="vbar" role="img" aria-label={`Yes ${yes}%, no ${100 - yes}%`}>
            <span className="vbar-yes" style={{ width: `${yes}%` }} />
          </div>
          <p className="dmeta">
            Yes {usdc(m.yesWeight)} ({yes}%) · No {usdc(m.noWeight)} · Quorum {quorumPercent(m)}% · {voteTimeLeft(m.voteEndsAt)}
          </p>
        </div>
      )}
    </li>
  );
}

const PROOF_LINK = /^(https:\/\/|ipfs:\/\/)\S+$/;

/** Asks for the next release. The request is a transaction; backers then vote on the milestone. */
function ReleaseForm({ c, requested, onRequested }: { c: Campaign; requested: number[]; onRequested: Props['onRequested'] }) {
  const run = useTx();
  const candidates = c.milestones.filter((m) => m.status === 'locked' && !requested.includes(m.index));
  const [pick, setPick] = useState<number | null>(null);
  const [proof, setProof] = useState('');
  const [notes, setNotes] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  if (candidates.length === 0) {
    return (
      <>
        <p className="dmeta">Every locked milestone already has a request open.</p>
        {done && <p className="dmeta" role="status">{done}</p>}
      </>
    );
  }

  const index = candidates.some((m) => m.index === pick) ? pick! : candidates[0].index;
  const id = `rel-${c.id}`;
  const trimmed = proof.trim();
  const proofError = !trimmed
    ? 'Add a link to the proof, such as an IPFS link.'
    : !PROOF_LINK.test(trimmed)
      ? 'Use an https:// or ipfs:// link.'
      : '';
  const notesError = notes.length > 500 ? 'Keep the notes under 500 characters.' : '';
  const show = (msg: string) => (attempted ? msg : '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setDone('');
    if (proofError || notesError) return;
    setBusy(true);
    setError('');
    try {
      await run(`Request release of milestone ${index + 1}`);
      onRequested(c.id, index);
      emitFlow('ring'); // a pulse through the vault
      setDone(`Release requested for milestone ${index + 1}. Backers will vote on it.`);
      setProof('');
      setNotes('');
      setAttempted(false);
    } catch {
      setError('The request did not go through. The notification has the details.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rform" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Request a release</h3>

      <Field id={`${id}-milestone`} label="Milestone">
        <select id={`${id}-milestone`} value={index} onChange={(e) => setPick(Number(e.target.value))}>
          {candidates.map((m) => (
            <option key={m.index} value={m.index}>
              {m.index + 1}. {m.title} ({usdc(m.amountUsdc)})
            </option>
          ))}
        </select>
      </Field>

      <Field id={`${id}-proof`} label="Proof link" error={show(proofError)} hint="The receipts, photos or report, on IPFS or at an https address.">
        <input
          id={`${id}-proof`}
          type="url"
          inputMode="url"
          autoComplete="off"
          value={proof}
          onChange={(e) => setProof(e.target.value)}
          {...fieldAria(`${id}-proof`, show(proofError), 'The receipts, photos or report, on IPFS or at an https address.')}
        />
      </Field>

      <Field id={`${id}-notes`} label="Notes for backers (optional)" error={show(notesError)} hint={`${notes.length}/500`}>
        <textarea
          id={`${id}-notes`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          {...fieldAria(`${id}-notes`, show(notesError), `${notes.length}/500`)}
        />
      </Field>

      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? 'Requesting…' : 'Request release'}
      </Button>
      {done && <p className="dmeta" role="status">{done}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
