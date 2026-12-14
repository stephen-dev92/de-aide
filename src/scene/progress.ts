// Scroll keyframes, one entry per section (see the data-i attributes in App.tsx).
// Values are damped toward the sampled target each frame in Vault.tsx.
export const K = {
  x:      [ 2.3, -2.2,  2.2, -2.2,  2.2,  0.0],
  y:      [ 0.0,  0.0,  0.0,  0.0,  0.0,  1.9],
  ry:     [ 0.6,  1.4,  2.5,  3.4,  4.4,  6.9],
  rx:     [ 0.28, 0.18, 0.42, 0.22, 0.3,  0.24],
  spread: [ 0,    0,    1,    0.7,  0.8,  0],
  camZ:   [10.5,  9,    9.6,  8.6,  9.4, 16],
  rate:   [ 1,    1.7,  0.35, 0.2,  0.25, 0.3],
  vote:   [ 0,    0,    0,    1,    0.25, 0],
  fly:    [ 0,    0,    0,    0,    1,    0],
  g0:     [ 0.6,  0.8,  1,    0.4,  2.4,  0.8],
  g1:     [ 0.6,  0.8,  1,    3,    0.6,  0.8],
  g2:     [ 0.6,  0.8,  1,    0.4,  0.4,  0.8],
};

export type Key = keyof typeof K;
export const KEYS = Object.keys(K) as Key[];

let prog = 0;

export const getProg = () => prog;

// Works out how far through the sections the page is, as a fractional index.
export function readScroll() {
  const mid = window.innerHeight * 0.5;
  let p = 0;
  const secs = document.querySelectorAll<HTMLElement>('[data-i]');
  secs.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.top <= mid) p = i + Math.min(1, (mid - r.top) / r.height);
  });
  prog = Math.max(0, Math.min(secs.length - 1, p - 0.5));
}

// Smoothstep-interpolates a keyframe track at the current scroll position.
export function sample(arr: readonly number[]): number {
  const i = Math.floor(prog);
  const f = prog - i;
  const a = arr[i];
  const b = arr[Math.min(i + 1, arr.length - 1)];
  const e = f * f * (3 - 2 * f);
  return a + (b - a) * e;
}
