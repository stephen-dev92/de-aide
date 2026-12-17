import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Campaign, Milestone } from '../../types';
import { useTx } from '../../hooks/useTx';
import { emitFlow } from '../../scene/flow';
import { ipfs } from '../../services';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/States';
import { Field, fieldAria } from '../create/Field';
import { CampaignStatusTag, MilestoneTag } from '../campaign/parts';
import { percentFunded, daysLeft, STATUS_LABEL } from '../../lib/campaign';
import { quorumPercent, unlockText, voteTimeLeft, yesShare } from '../../lib/campaignView';
import { isWalletAddress } from '../../lib/address';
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

      {canRequest ? (
        <ReleaseForm c={c} requested={requested} onRequested={onRequested} />
      ) : (
        <p className="dmeta">{STATUS_LABEL[c.status]}. Releases are not requested in this state.</p>
      )}
      <PayoutForm c={c} />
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

/** What a proof upload accepts: receipts and photos, or a written report. */
const PROOF_TYPES = 'image/*,application/pdf';
const PROOF_HINT = 'A sample upload. Nothing is sent to IPFS in this preview.';

/**
 * Asks for the next release. Milestones unlock in order, so the request is always for the first locked
 * one, and only while no vote is open. The proof (or the completion report, for the last milestone) is
 * uploaded first, and the request carries its content id (CID). Backers then vote on it.
 */
function ReleaseForm({ c, requested, onRequested }: { c: Campaign; requested: number[]; onRequested: Props['onRequested'] }) {
  const run = useTx();
  const open = c.milestones.find((m) => m.status === 'in_vote');
  const next = c.milestones.find((m) => m.status === 'locked');
  const count = c.milestones.length;
  const id = `rel-${c.id}`;

  const [fileName, setFileName] = useState('');
  const [cid, setCid] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [notes, setNotes] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (open) {
    return (
      <p className="dmeta" role="status">
        Milestone {open.index + 1} is being voted on. The next release can be requested once that vote is over.
      </p>
    );
  }
  if (!next) return <p className="dmeta">Every milestone is released.</p>;
  if (requested.includes(next.index)) {
    return (
      <p className="dmeta" role="status">
        Release requested for milestone {next.index + 1}. Backers will vote on it.
      </p>
    );
  }

  const proofLabel = next.index === count - 1 ? 'Completion report' : `Proof of how milestone ${next.index} was spent`;
  const cidError = cid ? '' : 'Upload the proof first.';
  const notesError = notes.length > 500 ? 'Keep the notes under 500 characters.' : '';
  const show = (msg: string) => (attempted ? msg : '');

  const upload = async (picked: File | undefined) => {
    setUploadError('');
    setCid('');
    setFileName('');
    if (!picked) return;
    setUploading(true);
    try {
      setCid(await ipfs.upload(picked));
      setFileName(picked.name);
    } catch {
      setUploadError('The file did not upload. Try again.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (cidError || notesError || uploading) return;
    setBusy(true);
    setError('');
    try {
      await run(`Request release of milestone ${next.index + 1}`);
      onRequested(c.id, next.index);
      emitFlow('ring'); // a pulse through the vault
    } catch {
      setError('The request did not go through. The notification has the details.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rform" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Request release of milestone {next.index + 1}</h3>
      <p className="dmeta">
        {next.title}, {usdc(next.amountUsdc)}. {unlockText(next.index, count)}
      </p>

      <Field id={`${id}-proof`} label={proofLabel} error={uploadError || show(cidError)} hint={PROOF_HINT}>
        <input
          id={`${id}-proof`}
          type="file"
          accept={PROOF_TYPES}
          disabled={uploading || busy}
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = '';
          }}
          {...fieldAria(`${id}-proof`, uploadError || show(cidError), PROOF_HINT)}
        />
      </Field>
      {uploading && <p className="dmeta" role="status">Uploading…</p>}
      {cid && (
        <p className="dmeta" role="status">
          Stored as <span className="mono">{cid}</span>, from {fileName}.
        </p>
      )}

      <Field id={`${id}-notes`} label="Notes for backers (optional)" error={show(notesError)} hint={`${notes.length}/500`}>
        <textarea
          id={`${id}-notes`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          {...fieldAria(`${id}-notes`, show(notesError), `${notes.length}/500`)}
        />
      </Field>

      <Button type="submit" variant="primary" disabled={busy || uploading}>
        {busy ? 'Requesting…' : 'Request release'}
      </Button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

/** Where milestone money is paid. Changing it is allowed only between payments, never while a vote is open. */
function PayoutForm({ c }: { c: Campaign }) {
  const run = useTx();
  const [current, setCurrent] = useState(c.payoutAddress);
  const [typed, setTyped] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const id = `payout-${c.id}`;
  const paying = c.milestones.some((m) => m.status === 'in_vote');
  const next = typed.trim();
  const addressError = !next
    ? 'Enter the new address.'
    : !isWalletAddress(next)
      ? 'Use a wallet address: 0x followed by 40 letters or numbers.'
      : next.toLowerCase() === current.toLowerCase()
        ? 'That is already the payout address.'
        : '';
  const hint = 'Changing it is allowed only between payments.';
  const show = (msg: string) => (attempted ? msg : '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setDone('');
    if (addressError || paying) return;
    setBusy(true);
    setError('');
    try {
      await run('Change payout address');
      setCurrent(next);
      setTyped('');
      setAttempted(false);
      setDone('Payout address changed. The next milestone payment goes there.');
    } catch {
      setError('The change did not go through. The notification has the details.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rform" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Payout address</h3>
      <p className="dmeta">
        Milestone money is paid to <span className="mono">{current}</span>.
      </p>
      {paying ? (
        <p className="dmeta">A milestone is being voted on, so the address cannot change right now.</p>
      ) : (
        <>
          <Field id={`${id}-address`} label="New payout address" error={show(addressError)} hint={hint}>
            <input
              id={`${id}-address`}
              className="mono"
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              {...fieldAria(`${id}-address`, show(addressError), hint)}
            />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? 'Changing…' : 'Change payout address'}
          </Button>
        </>
      )}
      {done && <p className="dmeta" role="status">{done}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
