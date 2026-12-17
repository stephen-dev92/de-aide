import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePose } from '../scene/usePose';
import { createPose, type SlabStatus } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';
import { useDraft } from '../hooks/useDraft';
import { useTx } from '../hooks/useTx';
import { emitFlow } from '../scene/flow';
import { useWallet } from '../state/WalletContext';
import { campaigns } from '../services';
import type { CampaignDraft } from '../types';
import {
  STEPS,
  basicsErrors,
  goalErrors,
  hasErrors,
  milestoneErrors,
  payoutErrors,
  type Errors,
} from '../lib/draft';
import { Button } from '../components/ui/Button';
import { Stepper } from '../components/create/Stepper';
import { BasicsStep, GoalStep } from '../components/create/Steps';
import { MilestonesStep } from '../components/create/MilestonesStep';
import { ReviewStep } from '../components/create/ReviewStep';

const LAST = STEPS.length - 1;

/** Errors for one step. The review step has none of its own; it re-checks everything on deploy. */
function errorsFor(step: number, draft: ReturnType<typeof useDraft>['draft']): Errors {
  if (step === 0) return basicsErrors(draft);
  if (step === 1) return { ...goalErrors(draft), ...payoutErrors(draft) };
  if (step === 2) return milestoneErrors(draft);
  return {};
}

export function Create() {
  const phone = useIsPhone();
  const navigate = useNavigate();
  const { draft, setDraft, saveError, coverError, discard: resetDraft } = useDraft();
  const { session, requireWallet } = useWallet();
  const run = useTx();

  const [step, setStep] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [focusMilestone, setFocusMilestone] = useState(-1);
  const [deploying, setDeploying] = useState(false);
  const [deployError, setDeployError] = useState('');

  // One slab per milestone, all drafts. The milestone being typed in glows.
  const slabs = draft.milestones.map((): SlabStatus => 'draft');
  usePose(createPose(slabs, step === 2 ? focusMilestone : -1, phone));

  const update = (patch: Partial<CampaignDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // The payout address starts as the connected wallet. Once the creator has typed one, it is left alone.
  useEffect(() => {
    if (!session) return;
    setDraft((d) => (d.payoutAddress ? d : { ...d, payoutAddress: session.address }));
  }, [session, setDraft]);

  const goTo = (to: number) => {
    setStep(to);
    setAttempted(false);
    setFocusMilestone(-1);
  };

  const focusFirstError = (e: Errors) => {
    const key = Object.keys(e)[0];
    const el = (key && document.getElementById(key)) || document.getElementById('step-heading');
    el?.focus();
  };

  const next = () => {
    const e = errorsFor(step, draft);
    setAttempted(true);
    if (hasErrors(e)) {
      focusFirstError(e);
      return;
    }
    goTo(step + 1);
  };

  const back = () => goTo(Math.max(0, step - 1));

  const discard = () => {
    if (!window.confirm('Discard this draft? It will be removed from this browser.')) return;
    resetDraft();
    goTo(0);
  };

  const deploy = () =>
    requireWallet(async () => {
      // Deploy only a draft that passes every step. Otherwise send the user to the first problem.
      for (let s = 0; s < LAST; s++) {
        if (hasErrors(errorsFor(s, draft))) {
          goTo(s);
          setAttempted(true);
          return;
        }
      }
      setDeploying(true);
      setDeployError('');
      try {
        await run('Deploy campaign');
        const id = await campaigns.create(draft);
        emitFlow('burst', 14); // the vault throws a burst of notes as it deploys
        resetDraft(); // clears the text draft and the stored picture
        navigate(`/c/${id}`);
      } catch {
        setDeployError('The campaign was not deployed. The notification has the details.');
        setDeploying(false);
      }
    });

  const stepErrors = errorsFor(step, draft);

  return (
    <div className="page cwiz">
      <p className="kick">Create</p>
      <h1 className="page-title">Start a campaign</h1>
      <p className="page-lede">
        Your draft saves in this browser as you type. Nothing is deployed until you confirm on the last step.
      </p>

      <Stepper current={step} onGo={goTo} />

      {(saveError || coverError) && (
        <p className="form-error" role="alert">
          {saveError
            ? 'The draft could not be saved in this browser. Check that this site is allowed to store data.'
            : 'The cover picture could not be kept in this browser. It will be gone after a reload.'}
        </p>
      )}

      <div className="wiz-body">
        <h2 id="step-heading" tabIndex={-1} className="wiz-head">
          <span className="wiz-count">Step {step + 1} of {STEPS.length}</span> {STEPS[step]}
        </h2>

        {step === 0 && <BasicsStep draft={draft} update={update} errors={stepErrors} attempted={attempted} />}
        {step === 1 && <GoalStep draft={draft} update={update} errors={stepErrors} attempted={attempted} />}
        {step === 2 && (
          <MilestonesStep
            draft={draft}
            update={update}
            errors={stepErrors}
            attempted={attempted}
            onFocusMilestone={setFocusMilestone}
          />
        )}
        {step === LAST && (
          <ReviewStep
            draft={draft}
            connected={session !== null}
            deploying={deploying}
            error={deployError}
            onDeploy={deploy}
          />
        )}
      </div>

      {step < LAST && (
        <div className="wiz-nav">
          <Button disabled={step === 0} onClick={back}>Back</Button>
          <Button variant="primary" onClick={next}>Next</Button>
        </div>
      )}
      {step === LAST && (
        <div className="wiz-nav">
          <Button onClick={back}>Back</Button>
        </div>
      )}
      <div className="wiz-discard">
        <button type="button" className="text-btn" onClick={discard}>Discard draft</button>
      </div>
    </div>
  );
}
