import type { ReactNode } from 'react';

interface Props {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

/**
 * Label, control and messages. The control gets aria-describedby and aria-invalid from the caller,
 * using `${id}-msg` as the message id.
 */
export function Field({ id, label, error, hint, children }: Props) {
  return (
    <div className="ffield">
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="form-error" role="alert">{error}</p>
      ) : hint ? (
        <p id={`${id}-msg`} className="cpanel-hint">{hint}</p>
      ) : null}
    </div>
  );
}

/** The aria attributes a control needs, so its message is read out with it. */
export function fieldAria(id: string, error?: string, hint?: string) {
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? `${id}-msg` : undefined,
  } as const;
}
