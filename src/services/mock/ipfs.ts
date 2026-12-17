// MOCK IPFS. Nothing is uploaded. The CID is made up from the file's name and size, so the same file always gets the same one.
import { delay } from '../delay';
import type { IpfsService } from '../ipfs';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** A made-up CID in the usual shape (version 1, base32, "bafybei…"). It points at nothing. */
export function fakeCid(seed: string): string {
  let x = 2166136261;
  for (const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0;
  let out = 'bafybei';
  for (let i = 0; i < 52; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    out += BASE32[(x >>> 16) % 32];
  }
  return out;
}

export const mockIpfs: IpfsService = {
  async upload(file) {
    await delay(900, 1600);
    return fakeCid(`${file.name}:${file.size}`);
  },
};
