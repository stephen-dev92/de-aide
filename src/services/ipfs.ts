// Proof storage. The creator uploads a file and gets back its IPFS content id (CID). The contract keeps the CID, not the file.
export interface IpfsService {
  /** Stores a file on IPFS and resolves with its CID. */
  upload(file: File): Promise<string>;
}
