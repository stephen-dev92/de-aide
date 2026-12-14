// Fake latency for mock services, so loading states are real.
export const delay = (min = 600, max = 1500) =>
  new Promise<void>((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));

export const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
