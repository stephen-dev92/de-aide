import { useCallback, useEffect, useState } from 'react';
import type { CampaignDraft } from '../types';
import { clearDraft, emptyDraft, loadDraft, saveDraft } from '../lib/draft';

/**
 * The wizard's draft, saved to this browser on every change. `saveError` is set when the browser
 * refuses the write, which usually means the cover image is too large for local storage.
 */
export function useDraft() {
  const [draft, setDraft] = useState<CampaignDraft>(() => loadDraft() ?? emptyDraft());
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    setSaveError(!saveDraft(draft));
  }, [draft]);

  const discard = useCallback(() => {
    clearDraft();
    setDraft(emptyDraft());
  }, []);

  return { draft, setDraft, saveError, discard };
}
