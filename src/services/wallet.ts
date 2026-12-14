// Wallet service interface. Pages and state use only this shape.
// The mock lives in ./mock/wallet.ts; a real wallet (wagmi/RainbowKit) implements the same interface.

export const WALLET_OPTIONS = [
  { kind: 'metamask', name: 'MetaMask', hint: 'Browser extension' },
  { kind: 'walletconnect', name: 'WalletConnect', hint: 'Scan with a mobile wallet' },
  { kind: 'coinbase', name: 'Coinbase Wallet', hint: 'Browser or mobile' },
] as const;

export type WalletKind = (typeof WALLET_OPTIONS)[number]['kind'];

export interface Session {
  address: string;
  chainId: number;
}

export interface WalletService {
  /** Opens the wallet and returns the account. Does not persist anything yet. */
  connect(kind: WalletKind): Promise<Session>;
  /** Asks the wallet to sign the EIP-4361 message. Persists the session on success. */
  signIn(message: string): Promise<string>;
  /** Returns the saved session, if any (used on page load). */
  restore(): Promise<Session | null>;
  disconnect(): Promise<void>;
}

/** Sepolia testnet. The app only runs on this chain for now. */
export const SEPOLIA_CHAIN_ID = 11155111;
