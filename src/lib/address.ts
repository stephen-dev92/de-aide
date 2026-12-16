// Wallet addresses as typed in forms. This checks the shape only (0x and 40 hex digits), not the checksum.
export const isWalletAddress = (value: string) => /^0x[0-9a-fA-F]{40}$/.test(value.trim());
