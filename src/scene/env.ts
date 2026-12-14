// Shared pointer position, normalised to -1..1 (used for camera parallax).
export const pointer = { x: 0, y: 0 };

export const isSmall = () => window.innerWidth < 760;

export const prefersReduce = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
