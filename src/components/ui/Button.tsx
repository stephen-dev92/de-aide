import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost';
};

// Buttons reuse the landing page's classes so every page shares one look.
// Primary buttons lean toward the pointer (see hooks/useMagnetic.ts).
export function Button({ variant = 'ghost', className, type = 'button', ...rest }: Props) {
  const cls = ['btn', variant === 'primary' ? 'or' : '', className ?? ''].filter(Boolean).join(' ');
  return <button type={type} className={cls} data-magnetic={variant === 'primary' ? '' : undefined} {...rest} />;
}
