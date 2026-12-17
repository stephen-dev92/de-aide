import { useCallback, useEffect, useRef, useState } from 'react';
import type { CampaignDraft } from '../types';
import { clearDraft, emptyDraft, loadDraft, saveDraft } from '../lib/draft';
import { clearCover, loadCover, saveCover } from '../lib/coverStore';

/**
 * The wizard's draft, saved to this browser on every change. The text goes to localStorage and the
 * cover picture to IndexedDB, which has room for a shrunk photo. `saveError` means the text could not
 * be written; `coverError` means the picture could not be kept (it stays until the page is reloaded).
 */
export function useDraft() {
  const [draft, setDraft] = useState<CampaignDraft>(() => loadDraft() ?? emptyDraft());
  const [saveError, setSaveError] = useState(false);
  const [coverError, setCoverError] = useState(false);
  // The cover last read from or written to IndexedDB. Stops an unchanged picture being written again.
  const saved = useRef<string | undefined>(undefined);

  useEffect(() => {
    setSaveError(!saveDraft(draft));
  }, [draft]);

  // Bring back the cover kept from an earlier visit.
  useEffect(() => {
    let alive = true;
    loadCover().then((stored) => {
      if (!alive || !stored) return;
      saved.current = stored;
      setDraft((d) => (d.coverDataUrl ? d : { ...d, coverDataUrl: stored }));
    });
    return () => {
      alive = false;
    };
  }, []);

  // Keep the stored picture in step with the draft's picture.
  useEffect(() => {
    const cover = draft.coverDataUrl;
    if (cover === saved.current) return;
    saved.current = cover;
    const write = cover ? saveCover(cover) : clearCover().then(() => true);
    write.then((ok) => setCoverError(!ok));
  }, [draft.coverDataUrl]);

  const discard = useCallback(() => {
    clearDraft();
    setDraft(emptyDraft());
  }, []);

  return { draft, setDraft, saveError, coverError, discard };
}
