// Vault poses. Each route describes where the vault sits, how big it is, how many slabs,
// what colour each slab is, and whether coins flow. Vault.tsx eases between poses.

export const MAX_SLABS = 5;
export const SLAB_GAP = 0.72;

/** Slab status. Released = white glow, in_vote = pulsing orange, locked = dim orange. */
export type SlabStatus = 'released' | 'in_vote' | 'locked' | 'draft';

export type Pose =
  | { mode: 'scroll' }
  | {
      mode: 'fixed';
      anchor: [number, number];   // world position of the vault
      scale: number;
      camZ: number;               // camera distance (bigger = smaller on screen)
      dim: number;                // 0..1, brightness of the slabs and shadow
      coinRate: number;           // 0..1, 0 = no coins flowing
      spin: number;               // idle rotation speed
      slabs: SlabStatus[];        // one slab per milestone
      editing?: number;           // index of the milestone being edited (glows)
    };

/** Home keeps the scroll story. */
export const HOME: Pose = { mode: 'scroll' };

/** Explore and Dashboard: small, dim, far right, slow spin, a few coins. */
export function idlePose(phone: boolean): Pose {
  return phone
    ? { mode: 'fixed', anchor: [0, 0], scale: 0.5, camZ: 14, dim: 0.35, coinRate: 0.12, spin: 0.12, slabs: ['locked', 'locked', 'locked'] }
    : { mode: 'fixed', anchor: [3.1, 0.2], scale: 0.6, camZ: 14, dim: 0.35, coinRate: 0.12, spin: 0.12, slabs: ['locked', 'locked', 'locked'] };
}

/** Campaign: vault on the right of the hero. Coins only flow while the campaign is raising. */
export function campaignPose(slabs: SlabStatus[], phone: boolean, raising: boolean): Pose {
  return phone
    ? { mode: 'fixed', anchor: [0, 0], scale: fit(slabs.length, 0.7), camZ: 14, dim: 1, coinRate: raising ? 0.8 : 0, spin: 0.08, slabs }
    : { mode: 'fixed', anchor: [2.4, 0], scale: fit(slabs.length, 1), camZ: 10.5, dim: 1, coinRate: raising ? 1 : 0, spin: 0.05, slabs };
}

/** Create: slabs are added and removed as milestones change; the one being edited glows. */
export function createPose(slabs: SlabStatus[], editing: number, phone: boolean): Pose {
  return phone
    ? { mode: 'fixed', anchor: [0, 0], scale: fit(slabs.length, 0.7), camZ: 14, dim: 1, coinRate: 0.35, spin: 0.05, slabs, editing }
    : { mode: 'fixed', anchor: [2.6, 0], scale: fit(slabs.length, 1), camZ: 10.5, dim: 1, coinRate: 0.35, spin: 0.05, slabs, editing };
}

/** Shrinks the stack so it fits the frame. */
function fit(count: number, max: number) {
  return Math.min(max, 2.2 / (((count - 1) / 2) * SLAB_GAP + 0.81));
}

/** Colour and glow for one slab. Editing overrides the status colour. */
export function slabLook(
  status: SlabStatus | undefined,
  index: number,
  editing: number | undefined,
  clk: number,
): { color: string; intensity: number } {
  if (status === undefined) return { color: '#ff6a1a', intensity: 0 };
  if (index === editing) return { color: '#ff8f4d', intensity: 2.2 + Math.sin(clk * 5) * 0.3 };
  switch (status) {
    case 'released':
      return { color: '#ffffff', intensity: 1.4 };
    case 'in_vote':
      return { color: '#ff6a1a', intensity: 1.1 + Math.sin(clk * 4) * 0.6 };
    case 'locked':
      return { color: '#ff6a1a', intensity: 0.25 };
    case 'draft':
      return { color: '#ff6a1a', intensity: 0.6 };
  }
}

// Module-level store, read by the render loop every frame. Pages write to it through usePose.
let current: Pose = HOME;
export const poseStore = {
  get: () => current,
  set: (p: Pose) => {
    current = p;
  },
};
