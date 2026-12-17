import { useState } from 'react';
import type { CampaignDraft } from '../../types';
import { CATEGORY_LABEL } from '../../lib/campaign';
import { COVER_TYPES, LIMITS, dateBounds, type Errors } from '../../lib/draft';
import { prepareCover } from '../../lib/cover';
import { Button } from '../ui/Button';
import { Field, fieldAria } from './Field';

export interface StepProps {
  draft: CampaignDraft;
  update: (patch: Partial<CampaignDraft>) => void;
  /** Errors for the step. Shown only after the user tries to move on. */
  errors: Errors;
  attempted: boolean;
}

const shown = (errors: Errors, key: string, attempted: boolean) => (attempted ? errors[key] : undefined);

/** Digits only, as a whole number. An empty field is 0. */
const digits = (raw: string) => Number(raw.replace(/[^0-9]/g, '')) || 0;

/** Title, category, place, summary, story and cover image. */
export function BasicsStep({ draft, update, errors, attempted }: StepProps) {
  const [coverError, setCoverError] = useState('');
  const [reading, setReading] = useState(false);

  const onCover = (file: File | undefined) => {
    setCoverError('');
    if (!file) return;
    if (!COVER_TYPES.includes(file.type)) {
      setCoverError('Use a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > LIMITS.coverMaxBytes) {
      setCoverError('Images must be 10 MB or smaller.');
      return;
    }
    // Shrink first, so the draft only ever holds a small picture.
    setReading(true);
    prepareCover(file)
      .then((dataUrl) => update({ coverDataUrl: dataUrl }))
      .catch(() => setCoverError('This picture could not be read. Try another JPG, PNG or WebP file.'))
      .finally(() => setReading(false));
  };

  const e = (k: string) => shown(errors, k, attempted);
  const otherLength = draft.otherCategory.trim().length;
  return (
    <div className="wiz-fields">
      <Field id="title" label="Title" error={e('title')} hint={`${draft.title.length}/${LIMITS.titleMax}`}>
        <input
          id="title"
          value={draft.title}
          onChange={(ev) => update({ title: ev.target.value })}
          {...fieldAria('title', e('title'), `${draft.title.length}/${LIMITS.titleMax}`)}
        />
      </Field>

      <Field id="category" label="Category" error={e('category')}>
        <select
          id="category"
          value={draft.category}
          onChange={(ev) => update({ category: ev.target.value as CampaignDraft['category'] })}
          {...fieldAria('category', e('category'))}
        >
          <option value="">Choose a category</option>
          {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </Field>

      {draft.category === 'other' && (
        <Field
          id="other-category"
          label="Name the category"
          error={e('other-category')}
          hint={`${otherLength}/${LIMITS.otherCategoryMax}`}
        >
          <input
            id="other-category"
            value={draft.otherCategory}
            placeholder="For example, Sanitation"
            onChange={(ev) => update({ otherCategory: ev.target.value })}
            {...fieldAria('other-category', e('other-category'), `${otherLength}/${LIMITS.otherCategoryMax}`)}
          />
        </Field>
      )}

      <Field id="city" label="City or town" error={e('city')}>
        <input
          id="city"
          value={draft.city}
          autoComplete="address-level2"
          onChange={(ev) => update({ city: ev.target.value })}
          {...fieldAria('city', e('city'))}
        />
      </Field>

      <Field id="summary" label="One-line summary" error={e('summary')} hint={`${draft.summary.length}/${LIMITS.summaryMax}`}>
        <textarea
          id="summary"
          rows={2}
          value={draft.summary}
          onChange={(ev) => update({ summary: ev.target.value })}
          {...fieldAria('summary', e('summary'), `${draft.summary.length}/${LIMITS.summaryMax}`)}
        />
      </Field>

      <Field id="story" label="Story" error={e('story')} hint={`${draft.story.length}/${LIMITS.storyMax}`}>
        <textarea
          id="story"
          rows={6}
          value={draft.story}
          onChange={(ev) => update({ story: ev.target.value })}
          {...fieldAria('story', e('story'), `${draft.story.length}/${LIMITS.storyMax}`)}
        />
      </Field>

      <div className="ffield">
        <span className="ffield-label" id="cover-label">Cover image (optional)</span>
        <div className="cover">
          {draft.coverDataUrl ? (
            <img className="cover-img" src={draft.coverDataUrl} alt="Cover preview" />
          ) : (
            <div className="cover-empty" aria-hidden="true">No cover yet</div>
          )}
          <div className="cover-actions">
            <input
              id="cover-file"
              type="file"
              accept={COVER_TYPES.join(',')}
              aria-labelledby="cover-label"
              aria-describedby="cover-msg"
              onChange={(ev) => {
                onCover(ev.target.files?.[0]);
                ev.target.value = '';
              }}
            />
            {draft.coverDataUrl && (
              <Button onClick={() => update({ coverDataUrl: undefined })}>Remove cover</Button>
            )}
          </div>
        </div>
        <p id="cover-msg" className={coverError ? 'form-error' : 'cpanel-hint'} role={coverError ? 'alert' : undefined}>
          {coverError || (reading ? 'Preparing the picture…' : 'JPG, PNG or WebP, up to 10 MB. Large pictures are shrunk to 1600 px.')}
        </p>
      </div>
    </div>
  );
}

const GOAL_HINT = 'Whole USDC. Backers pay in USDC. The first milestone is paid once this goal is met.';
const DEADLINE_HINT = 'If the goal is not reached by this date, backers can take their money back.';
const PAYOUT_HINT = 'The wallet milestone money is paid to. It starts as your wallet, and you can change it between payments.';

/** The goal in whole USDC, the deadline as a date, and the wallet that milestone money is paid to. */
export function GoalStep({ draft, update, errors, attempted }: StepProps) {
  const { min, max } = dateBounds();
  const e = (k: string) => shown(errors, k, attempted);
  return (
    <div className="wiz-fields">
      <Field id="goal" label="Funding goal (USDC)" error={e('goal')} hint={GOAL_HINT}>
        <input
          id="goal"
          inputMode="numeric"
          value={draft.goalUsdc ? String(draft.goalUsdc) : ''}
          onChange={(ev) => update({ goalUsdc: digits(ev.target.value) })}
          {...fieldAria('goal', e('goal'), GOAL_HINT)}
        />
      </Field>

      <Field id="deadline" label="Deadline" error={e('deadline')} hint={DEADLINE_HINT}>
        <input
          id="deadline"
          type="date"
          min={min}
          max={max}
          value={draft.deadline}
          onChange={(ev) => update({ deadline: ev.target.value })}
          {...fieldAria('deadline', e('deadline'), DEADLINE_HINT)}
        />
      </Field>

      <Field id="payout" label="Payout address" error={e('payout')} hint={PAYOUT_HINT}>
        <input
          id="payout"
          className="mono"
          autoComplete="off"
          spellCheck={false}
          value={draft.payoutAddress}
          onChange={(ev) => update({ payoutAddress: ev.target.value.trim() })}
          {...fieldAria('payout', e('payout'), PAYOUT_HINT)}
        />
      </Field>
    </div>
  );
}
