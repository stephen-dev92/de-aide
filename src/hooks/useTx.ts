import { useCallback } from 'react';
import { tx, runTransaction } from '../services';
import type { TxHash } from '../services/transactions';
import { useToastSink } from '../state/ToastContext';

/** Behaviour flags the dev test controls and the mock understand. Real wallets ignore them. */
export interface TxOptions {
  rejectInWallet?: boolean;
  revert?: boolean;
}

/**
 * Returns `run(label, options)`, which sends a transaction through runTransaction so the toasts
 * show waiting, pending and confirmed. It throws if the transaction fails, so callers can show an error.
 */
export function useTx() {
  const sink = useToastSink();
  return useCallback(
    (label: string, options: TxOptions = {}): Promise<TxHash> =>
      runTransaction(sink, label, {
        send: () => tx.send(label, options),
        wait: (hash: TxHash) => tx.wait(hash, options),
      }),
    [sink],
  );
}
