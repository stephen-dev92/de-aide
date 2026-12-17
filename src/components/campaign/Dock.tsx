import { useEffect, useState } from 'react';
import type { Campaign } from '../../types';
import { Button } from '../ui/Button';
import { percentFunded } from '../../lib/campaign';
import { usdc } from '../../lib/format';
import { voteTimeLeft } from '../../lib/campaignView';

/**
 * A floating action bar. It appears only when the action panel has scrolled out of view,
 * and "Open" takes the reader back to it. It is the one glass layer on the page.
 */
export function CampaignDock({ c }: { c: Campaign }) {
  const [away, setAway] = useState(false);

  useEffect(() => {
    const panel = document.getElementById('campaign-panel');
    if (!panel || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.15 });
    io.observe(panel);
    return () => io.disconnect();
  }, [c.status]);

  const openVote = c.milestones.find((m) => m.status === 'in_vote');
  const info = (() => {
    switch (c.status) {
      case 'raising':
        return { label: 'Back this campaign', meta: `${percentFunded(c)}% of ${usdc(c.goalUsdc)}` };
      case 'in_vote':
        return {
          label: 'Vote now',
          meta: openVote ? `Milestone ${openVote.index + 1} · ${voteTimeLeft(openVote.voteEndsAt)}` : 'Vote open',
        };
      case 'refunding':
        return { label: 'Claim refund', meta: 'Refunds are open' };
      default:
        return null;
    }
  })();

  if (!info || !away) return null;

  const open = () => {
    const panel = document.getElementById('campaign-panel');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => panel?.focus({ preventScroll: true }), reduce ? 0 : 600);
  };

  return (
    <div className="dock" role="region" aria-label="Quick action">
      <div className="dock-text">
        <strong>{info.label}</strong>
        <span>{info.meta}</span>
      </div>
      <Button variant="primary" onClick={open}>Open</Button>
    </div>
  );
}
