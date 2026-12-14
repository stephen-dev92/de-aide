import { runTransaction, tx } from '../../services';
import { useToastSink } from '../../state/ToastContext';

// DEV ONLY (rendered when import.meta.env.DEV). Triggers the three transaction outcomes
// so the toast states can be checked before the real pages use them.
export function DevTools() {
  const sink = useToastSink();

  const run = (label: string, behaviour: { rejectInWallet?: boolean; revert?: boolean }) =>
    runTransaction(sink, label, {
      send: () => tx.send(label, behaviour),
      wait: (hash) => tx.wait(hash, behaviour),
    }).catch(() => undefined);

  return (
    <div className="devtools" role="group" aria-label="Developer test controls">
      <span>Dev: test tx</span>
      <button type="button" onClick={() => run('Test transaction', {})}>Success</button>
      <button type="button" onClick={() => run('Test transaction', { rejectInWallet: true })}>Wallet rejects</button>
      <button type="button" onClick={() => run('Test transaction', { revert: true })}>Reverts</button>
    </div>
  );
}
