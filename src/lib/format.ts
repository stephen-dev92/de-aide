// Display helpers shared by the pages.

/** 0x1234…abcd */
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Whole USDC with thousands separators: 7500 -> "7,500 USDC". */
export const usdc = (amount: number) => `${amount.toLocaleString('en-US')} USDC`;
