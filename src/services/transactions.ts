// Runs a transaction and reports each stage to the toast UI.
// It takes the two steps separately, as wagmi does: send (wallet confirmation) and wait (on-chain receipt).
// The UI only sees the stages, so mock and real implementations look the same from here.

export type TxHash = `0x${string}`;
export type TxStatus = 'success' | 'reverted';

export type ToastKind = 'info' | 'waiting' | 'pending' | 'confirmed' | 'failed';

export interface ToastSink {
  notify(t: { kind: ToastKind; title: string; body?: string; txHash?: string }): string;
  update(id: string, patch: { kind?: ToastKind; title?: string; body?: string; txHash?: string }): void;
}

export interface TxSteps {
  send: () => Promise<TxHash>;
  wait: (hash: TxHash) => Promise<TxStatus>;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Throws when the transaction fails, so callers can catch and show their own message. */
export async function runTransaction(sink: ToastSink, label: string, steps: TxSteps): Promise<TxHash> {
  const id = sink.notify({ kind: 'waiting', title: `Confirm ${label} in your wallet` });

  let hash: TxHash;
  try {
    hash = await steps.send();
  } catch (e) {
    sink.update(id, { kind: 'failed', title: `${label} not sent`, body: messageOf(e) });
    throw e;
  }

  sink.update(id, { kind: 'pending', title: `${label} pending`, body: 'Waiting for the network', txHash: hash });

  let status: TxStatus;
  try {
    status = await steps.wait(hash);
  } catch (e) {
    sink.update(id, { kind: 'failed', title: `${label} failed`, body: messageOf(e), txHash: hash });
    throw e;
  }

  if (status === 'reverted') {
    sink.update(id, { kind: 'failed', title: `${label} reverted`, body: 'The contract rejected the transaction.', txHash: hash });
    throw new Error('Transaction reverted');
  }

  sink.update(id, { kind: 'confirmed', title: `${label} confirmed`, txHash: hash });
  return hash;
}
