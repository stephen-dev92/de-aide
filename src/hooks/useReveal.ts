import { useEffect } from 'react';

/**
 * Fades in .rv elements and the vote card (.vote) as they scroll into view.
 * A MutationObserver watches for new nodes, so content that loads later still animates.
 */
export function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('on'); }),
      { threshold: 0.2 },
    );
    const scan = () => {
      document.querySelectorAll<HTMLElement>('.rv:not([data-io]), .vote:not([data-io])').forEach((el) => {
        el.dataset.io = '1';
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, []);
}
