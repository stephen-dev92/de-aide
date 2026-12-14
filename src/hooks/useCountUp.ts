import { useEffect, useRef, useState } from 'react';
import { prefersReduce } from '../scene/env';

/**
 * Eases a number from its last shown value to `target`. The first render shows the value
 * straight away; only later changes count up, so a page never flashes from zero.
 */
export function useCountUp(target: number, ms = 900) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (prefersReduce()) {
      current.current = target;
      setShown(target);
      return;
    }

    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(from + (target - from) * eased);
      current.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return shown;
}
