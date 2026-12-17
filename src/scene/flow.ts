// A tiny event bus between the UI and the 3D scene. Pages call emitFlow; Money.tsx listens.
// The scene is one persistent canvas, so the listener stays mounted across routes.

export type FlowKind = 'in' | 'out' | 'burst' | 'ring';

export interface FlowEvent {
  kind: FlowKind;
  /** Number of banknotes for in, out and burst. Ignored for ring. */
  count: number;
}

type Listener = (e: FlowEvent) => void;
const listeners = new Set<Listener>();

/**
 * in: notes stream into the vault (a contribution).
 * out: notes stream away from the vault (a refund or a release).
 * burst: notes scatter from the vault (a campaign deployed).
 * ring: a single pulse on the vault (a vote, or a request).
 */
export function emitFlow(kind: FlowKind, count = 1) {
  listeners.forEach((l) => l({ kind, count }));
}

/** How many notes stand for an amount. Grows with the square root, so small pledges still show. */
export const billsFor = (usdc: number) => Math.min(16, Math.max(3, Math.round(Math.sqrt(usdc) / 2)));

export function subscribeFlow(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
