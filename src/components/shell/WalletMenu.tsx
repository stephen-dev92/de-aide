import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWallet } from '../../state/WalletContext';
import { shortAddress } from '../../lib/format';

// The connected state of the wallet button: an address chip that opens a small menu.
export function WalletMenu({ address }: { address: string }) {
  const { disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="wallet" ref={ref}>
      <button
        type="button"
        className="chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="chip-dot" aria-hidden="true" />
        {shortAddress(address)}
      </button>
      {open && (
        <div className="menu" role="menu">
          <Link role="menuitem" to="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await disconnect();
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
