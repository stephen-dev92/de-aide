import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost';
};

// Buttons reuse the landing page's classes so every page shares one look.
export function Button({ variant = 'ghost', className, type = 'button', ...rest }: Props) {
  const cls = ['btn', variant === 'primary' ? 'or' : '', className ?? ''].filter(Boolean).join(' ');
  return <button type={type} className={cls} {...rest} />;
}
