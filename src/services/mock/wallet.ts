// MOCK wallet. Fake accounts, fake signatures, fake delays. Replace with a real
// wallet implementation of WalletService; pages do not change.
import { SEPOLIA_CHAIN_ID, type Session, type WalletService } from '../wallet';
import { delay, randomHex } from '../delay';

const STORAGE_KEY = 'de-aide:mock-session';

// Set by connect(), saved by signIn(), so cancelling the sign step leaves no session behind.
let pending: Session | null = null;

export const mockWallet: WalletService = {
  async connect(_kind) {
    await delay();
    pending = { address: `0x${randomHex(20)}`, chainId: SEPOLIA_CHAIN_ID };
    return pending;
  },

  async signIn(_message) {
    await delay();
    if (pending) localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
    return `0x${randomHex(65)}`;
  },

  async restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  },

  async disconnect() {
    pending = null;
    localStorage.removeItem(STORAGE_KEY);
  },
};
