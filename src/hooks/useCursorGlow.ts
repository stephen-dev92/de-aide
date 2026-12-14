import { useEffect } from 'react';
import { prefersReduce } from '../scene/env';

/** A soft orange light that follows the mouse across the page. Desktop with a mouse only. */
export function useCursorGlow() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || prefersReduce()) return;

    const root = document.documentElement;
    let raf = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      raf = 0;
      root.style.setProperty('--gx', `${x}px`);
      root.style.setProperty('--gy', `${y}px`);
    };
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };

    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
    };
  }, []);
}
