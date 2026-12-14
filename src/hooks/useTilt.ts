import { useEffect, useRef } from 'react';
import { prefersReduce } from '../scene/env';

/**
 * Tilt and spotlight for a card. Sets CSS variables from the pointer position:
 * --rx / --ry (-1..1) for the tilt, and --mx / --my for the light that follows the pointer.
 * The CSS in components.css does the rest. Mouse only.
 */
export function useTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || prefersReduce()) return;

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', (px * 2 - 1).toFixed(3));
      el.style.setProperty('--ry', (py * 2 - 1).toFixed(3));
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    };
    const leave = () => {
      el.style.setProperty('--rx', '0');
      el.style.setProperty('--ry', '0');
    };

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, []);

  return ref;
}
