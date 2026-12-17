import { useCountUp } from '../../hooks/useCountUp';

/** A whole number that counts up when it changes, for example a raised total after a contribution. */
export function Counter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const n = useCountUp(value);
  return <>{n.toLocaleString('en-US')}{suffix}</>;
}
