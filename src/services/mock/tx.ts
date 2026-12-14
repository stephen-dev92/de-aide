// MOCK transactions. send() stands in for the wallet confirmation, wait() for the receipt.
import { delay, randomHex } from '../delay';
import type { TxHash, TxStatus } from '../transactions';

export interface MockTxBehaviour {
  rejectInWallet?: boolean;
  revert?: boolean;
}

export const mockTx = {
  async send(_label: string, behaviour: MockTxBehaviour = {}): Promise<TxHash> {
    await delay();
    if (behaviour.rejectInWallet) throw new Error('You rejected the request in your wallet.');
    return `0x${randomHex(32)}`;
  },

  async wait(_hash: TxHash, behaviour: MockTxBehaviour = {}): Promise<TxStatus> {
    await delay();
    return behaviour.revert ? 'reverted' : 'success';
  },
};
