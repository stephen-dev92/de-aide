// Builds the Sign-In with Ethereum message (EIP-4361). Pure string code, so the real
// implementation can reuse it unchanged. The mock only builds the message; nothing verifies it yet.

export interface SiweFields {
  domain: string;
  address: string;
  uri: string;
  chainId: number;
  statement: string;
  nonce: string;
  issuedAt: string;
}

export function buildSiweMessage(f: SiweFields): string {
  return [
    `${f.domain} wants you to sign in with your Ethereum account:`,
    f.address,
    '',
    f.statement,
    '',
    `URI: ${f.uri}`,
    'Version: 1',
    `Chain ID: ${f.chainId}`,
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
  ].join('\n');
}

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** EIP-4361 nonces are alphanumeric, at least 8 characters. */
export function randomNonce(length = 16): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALNUM[b % ALNUM.length]).join('');
}
