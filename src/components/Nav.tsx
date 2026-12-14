import { useState } from 'react';

type Props = { solid: boolean };

export function Nav({ solid }: Props) {
  const [label, setLabel] = useState('Connect wallet');

  return (
    <nav id="nav" className={solid ? 'solid' : undefined}>
      <a className="logo" href="#top">
        <img src="/logo-mark.png" width={32} height={32} alt="" aria-hidden="true" />

        De-Aide
      </a>
      <div className="links">
        <a href="#vault">How it works</a>
        <a href="#vote">Voting</a>
        <a href="#start">For creators</a>
      </div>
      <button className="btn" type="button" onClick={() => setLabel('Demo: wallet connects here')}>
        {label}
      </button>
    </nav>
  );
}
