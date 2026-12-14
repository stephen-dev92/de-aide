import { useToastList, useToastSink } from '../../state/ToastContext';

const LABEL: Record<string, string> = {
  info: 'Info',
  waiting: 'Waiting for wallet',
  pending: 'Pending',
  confirmed: 'Confirmed',
  failed: 'Failed',
};

// Transaction and wallet progress. The live region announces each change to screen readers.
export function Toasts() {
  const toasts = useToastList();
  const sink = useToastSink();

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind}`}>
          <span className="toast-icon" aria-hidden="true">
            {t.kind === 'waiting' || t.kind === 'pending' ? <span className="spinner spinner--sm" /> : null}
            {t.kind === 'confirmed' ? '✓' : null}
            {t.kind === 'failed' ? '!' : null}
          </span>
          <div className="toast-text">
            <strong>{t.title}</strong>
            <span className="sr-only">{LABEL[t.kind]}.</span>
            {t.body && <span className="toast-body">{t.body}</span>}
            {t.txHash && <code className="toast-hash">Tx {t.txHash.slice(0, 10)}…{t.txHash.slice(-6)}</code>}
          </div>
          <button type="button" className="icon-btn" aria-label="Dismiss notification" onClick={() => sink.dismiss(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
