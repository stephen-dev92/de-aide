import { useEffect, useState } from 'react';

const PHONE = '(max-width: 759px)';

/** True below 760px wide. Matches isSmall() in scene/env.ts. */
export function useIsPhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return phone;
}
