import type { ReactNode } from 'react';

// Shared loading, empty and error states. Every data page uses these three.

export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | string }) {
  return <span className="skel" style={{ height, width }} aria-hidden="true" />;
}

export function SkeletonCard() {
  return (
    // The page's list carries the loading announcement; the placeholder itself stays silent.
    <div className="skel-card" aria-hidden="true">
      <Skeleton height={120} />
      <Skeleton height={20} width="70%" />
      <Skeleton height={14} width="40%" />
      <Skeleton height={8} />
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="state state--empty">
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', body, onRetry }: { title?: string; body?: string; onRetry?: () => void }) {
  return (
    <div className="state state--error" role="alert">
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>Try again</button>
      )}
    </div>
  );
}
