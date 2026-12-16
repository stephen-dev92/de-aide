import { PinataSDK } from 'pinata';

// Built on first use, so importing this file reads no env and makes no network call.
let client: PinataSDK | undefined;

function pinata(): PinataSDK {
  if (!client) {
    const pinataJwt = process.env.PINNING_TOKEN;
    if (!pinataJwt) throw new Error('PINNING_TOKEN is not set');
    client = new PinataSDK({ pinataJwt, pinataGateway: process.env.PINATA_GATEWAY });
  }
  return client;
}

// Pins a proof file to IPFS and returns its CID.
export async function uploadProof(file: File): Promise<string> {
  const { cid } = await pinata().upload.public.file(file);
  return cid;
}
