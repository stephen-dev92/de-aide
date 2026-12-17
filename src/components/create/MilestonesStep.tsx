import type { DraftMilestone } from '../../types';
import { LIMITS, firstMilestoneCap, milestonesTotal, totalMessage } from '../../lib/draft';
import { usdc } from '../../lib/format';
import { Button } from '../ui/Button';
import { Field, fieldAria } from './Field';
import type { StepProps } from './Steps';

interface Props extends StepProps {
  /** Index of the milestone whose field has focus. Drives the vault glow. */
  onFocusMilestone: (index: number) => void;
}

const digits = (raw: string) => Number(raw.replace(/[^0-9]/g, '')) || 0;

/** What releases each milestone. The roles come from position in the list. */
function roleText(index: number, count: number) {
  if (index === 0) return 'Released when the goal is met';
  if (index === count - 1) return 'Final holdback, released after a completion report';
  return `Unlocks after backers approve proof of how milestone ${index} was spent`;
}

/** Add, remove and reorder milestones, with the total checked live against the goal. */
export function MilestonesStep({ draft, update, errors, attempted, onFocusMilestone }: Props) {
  const total = milestonesTotal(draft);
  const message = totalMessage(draft);
  // The first milestone's cap is checked as the user types, so its error shows before they try to move on.
  const capExceeded = draft.goalUsdc > 0 && (draft.milestones[0]?.amountUsdc ?? 0) > firstMilestoneCap(draft.goalUsdc);
  const e = (k: string) => (attempted || (k === 'm0-amount' && capExceeded) ? errors[k] : undefined);

  const setMilestones = (list: DraftMilestone[]) => update({ milestones: list });
  const edit = (i: number, patch: Partial<DraftMilestone>) =>
    setMilestones(draft.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= draft.milestones.length) return;
    const list = [...draft.milestones];
    [list[i], list[j]] = [list[j], list[i]];
    setMilestones(list);
  };
  const remove = (i: number) => setMilestones(draft.milestones.filter((_, j) => j !== i));
  const add = () => setMilestones([...draft.milestones, { title: '', description: '', amountUsdc: 0 }]);

  const canAdd = draft.milestones.length < LIMITS.milestonesMax;
  const canRemove = draft.milestones.length > LIMITS.milestonesMin;

  return (
    <div className="wiz-fields">
      <p className="cpanel-hint" role="status" aria-live="polite" id="milestone-total">
        {draft.goalUsdc === 0
          ? 'Set the goal on the previous step first.'
          : message
            ? `${message}`
            : `Milestones add up to exactly ${usdc(total)}, the goal.`}
      </p>
      {attempted && e('total') && <p className="form-error" role="alert">{e('total')}</p>}
      {e('count') && <p className="form-error" role="alert">{e('count')}</p>}

      <ol className="mdraft">
        {draft.milestones.map((m, i) => (
          <li key={i} className="mdraft-item">
            <div className="mdraft-head">
              <h3>Milestone {i + 1}</h3>
              <div className="mdraft-moves">
                <button type="button" className="icon-btn" aria-label={`Move milestone ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="icon-btn" aria-label={`Move milestone ${i + 1} down`} disabled={i === draft.milestones.length - 1} onClick={() => move(i, 1)}>↓</button>
                <Button className="mdraft-remove" disabled={!canRemove} onClick={() => remove(i)}>
                  Remove
                </Button>
              </div>
            </div>
            <p className="cpanel-hint">{roleText(i, draft.milestones.length)}</p>

            <Field id={`m${i}-title`} label="Title" error={e(`m${i}-title`)}>
              <input
                id={`m${i}-title`}
                value={m.title}
                onFocus={() => onFocusMilestone(i)}
                onChange={(ev) => edit(i, { title: ev.target.value })}
                {...fieldAria(`m${i}-title`, e(`m${i}-title`))}
              />
            </Field>

            <Field id={`m${i}-description`} label="What the money pays for" error={e(`m${i}-description`)}>
              <textarea
                id={`m${i}-description`}
                rows={2}
                value={m.description}
                onFocus={() => onFocusMilestone(i)}
                onChange={(ev) => edit(i, { description: ev.target.value })}
                {...fieldAria(`m${i}-description`, e(`m${i}-description`))}
              />
            </Field>

            <Field id={`m${i}-amount`} label="Amount (USDC)" error={e(`m${i}-amount`)}>
              <input
                id={`m${i}-amount`}
                inputMode="numeric"
                value={m.amountUsdc ? String(m.amountUsdc) : ''}
                onFocus={() => onFocusMilestone(i)}
                onChange={(ev) => edit(i, { amountUsdc: digits(ev.target.value) })}
                {...fieldAria(`m${i}-amount`, e(`m${i}-amount`))}
              />
            </Field>
          </li>
        ))}
      </ol>

      <div className="mdraft-foot">
        <Button onClick={add} disabled={!canAdd}>
          {canAdd ? 'Add milestone' : `Up to ${LIMITS.milestonesMax} milestones`}
        </Button>
        <p className="cpanel-hint">
          {LIMITS.milestonesMin} to {LIMITS.milestonesMax} milestones. The first one can be at most {LIMITS.firstMilestonePercent}% of the goal.
        </p>
      </div>
    </div>
  );
}
