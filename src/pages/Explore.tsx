import { useEffect, useMemo, useState } from 'react';
import { usePose } from '../scene/usePose';
import { idlePose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';
import { campaigns } from '../services';
import type { Campaign, CampaignStatus, Category } from '../types';
import { CATEGORY_LABEL, STATUS_LABEL, categoryText } from '../lib/campaign';
import { CampaignCard } from '../components/campaign/CampaignCard';
import { SkeletonCard, EmptyState, ErrorState } from '../components/ui/States';
import { Button } from '../components/ui/Button';

type Sort = 'newest' | 'funded' | 'ending';
type CategoryFilter = Category | 'all';
type StatusFilter = CampaignStatus | 'all';

const CATEGORIES: CategoryFilter[] = ['all', 'energy', 'health', 'education', 'water', 'infrastructure', 'other'];
const STATUSES: StatusFilter[] = ['all', 'raising', 'in_vote', 'active', 'refunding', 'complete'];

export function Explore() {
  const phone = useIsPhone();
  usePose(idlePose(phone));

  const [all, setAll] = useState<Campaign[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<Sort>('newest');

  useEffect(() => {
    let live = true;
    campaigns.list().then(
      (data) => { if (live) setAll(data); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [attempt]);

  const shown = useMemo(() => {
    if (!all) return [];
    const q = query.trim().toLowerCase();
    const list = all.filter((c) =>
      (category === 'all' || c.category === category) &&
      (status === 'all' || c.status === status) &&
      (!q || [c.title, c.summary, c.city, categoryText(c.category, c.otherCategory)].some((s) => s.toLowerCase().includes(q))),
    );
    if (sort === 'newest') list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (sort === 'funded') list.sort((a, b) => b.raisedUsdc / b.goalUsdc - a.raisedUsdc / a.goalUsdc);
    if (sort === 'ending') list.sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
    return list;
  }, [all, query, category, status, sort]);

  const filtersOn = query.trim() !== '' || category !== 'all' || status !== 'all';
  const clearFilters = () => { setQuery(''); setCategory('all'); setStatus('all'); };
  const retry = () => { setAll(null); setFailed(false); setAttempt((a) => a + 1); };

  return (
    <div className="page">
      <p className="kick">Explore</p>
      <h1 className="page-title">Explore campaigns</h1>
      <p className="page-lede">Money sits in escrow. The first milestone is paid when the goal is met. Later ones unlock only after backers approve proof.</p>
      <p className="sample-note">Sample campaigns are marked. Nothing here is on chain yet.</p>

      <div className="explore-tools">
        <div className="ffield">
          <label htmlFor="explore-q">Search</label>
          <input
            id="explore-q"
            type="search"
            placeholder="Title, city or category"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="ffield">
          <label htmlFor="explore-status">Status</label>
          <select id="explore-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s === 'all' ? 'All statuses' : STATUS_LABEL[s]}</option>
            ))}
          </select>
        </div>
        <div className="ffield">
          <label htmlFor="explore-sort">Sort by</label>
          <select id="explore-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="newest">Newest</option>
            <option value="funded">Most funded</option>
            <option value="ending">Ending soon</option>
          </select>
        </div>
      </div>

      <div className="fchips" role="group" aria-label="Category">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className="fchip"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {c === 'all' ? 'All' : CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {all && !failed && <p className="result-count" aria-live="polite">Showing {shown.length} of {all.length} campaigns</p>}

      {failed && (
        <ErrorState
          title="Campaigns did not load"
          body="The list could not be fetched. Check your connection and try again."
          onRetry={retry}
        />
      )}

      {!failed && !all && (
        <ul className="cgrid" aria-busy="true" aria-label="Loading campaigns">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}><SkeletonCard /></li>
          ))}
        </ul>
      )}

      {!failed && all && shown.length === 0 && (
        <EmptyState
          title="No campaigns match"
          body="Try another word, or clear the filters to see every campaign."
          action={filtersOn ? <Button onClick={clearFilters}>Clear filters</Button> : undefined}
        />
      )}

      {!failed && all && shown.length > 0 && (
        <ul className="cgrid">
          {shown.map((c) => (
            <li key={c.id}><CampaignCard campaign={c} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}
