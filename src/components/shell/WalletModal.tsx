import { useEffect, useId, useRef, useState } from 'react';
import { WALLET_OPTIONS, wallet, type Session, type WalletKind } from '../../services';
import { buildSiweMessage, randomNonce } from '../../services/siwe';
import { useWallet } from '../../state/WalletContext';

type Step = 'choose' | 'connecting' | 'sign' | 'signing' | 'error';

// Mocked wallet modal: choose a wallet, connect, then sign the Sign-In with Ethereum message.
// Nothing here moves funds or costs gas. The signature is not verified yet.
export function WalletModal() {
  const w = useWallet();
  const [step, setStep] = useState<Step>('choose');
  const [walletName, setWalletName] = useState('');
  const [account, setAccount] = useState<Session | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const run = useRef(0);               // ignores results from attempts the user has abandoned
  const titleId = useId();
  const firstButton = useRef<HTMLButtonElement>(null);

  // Reset each time the modal opens, and focus the first option.
  useEffect(() => {
    if (!w.modalOpen) {
      run.current += 1;
      return;
    }
    run.current += 1;
    setStep('choose');
    setError('');
    setAccount(null);
    firstButton.current?.focus();
  }, [w.modalOpen]);

  // Escape closes the modal, except while a request is waiting on the wallet.
  useEffect(() => {
    if (!w.modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'connecting' && step !== 'signing') w.closeWallet();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [w, step]);

  if (!w.modalOpen) return null;

  const busy = step === 'connecting' || step === 'signing';

  async function choose(kind: WalletKind, name: string) {
    const mine = ++run.current;
    setWalletName(name);
    setStep('connecting');
    try {
      const s = await wallet.connect(kind);
      if (mine !== run.current) return;
      setAccount(s);
      setMessage(
        buildSiweMessage({
          domain: window.location.host,
          address: s.address,
          uri: window.location.origin,
          chainId: s.chainId,
          statement: 'Sign in to De-Aide. Signing is free and moves no funds.',
          nonce: randomNonce(),
          issuedAt: new Date().toISOString(),
        }),
      );
      setStep('sign');
    } catch (e) {
      if (mine !== run.current) return;
      setError(e instanceof Error ? e.message : 'Could not connect.');
      setStep('error');
    }
  }

  async function sign() {
    if (!account) return;
    const mine = ++run.current;
    setStep('signing');
    try {
      await wallet.signIn(message);
      if (mine !== run.current) return;
      w.completeConnect(account);
    } catch (e) {
      if (mine !== run.current) return;
      setError(e instanceof Error ? e.message : 'Signing was cancelled.');
      setStep('error');
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) w.closeWallet();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal-head">
          <h2 id={titleId}>
            {step === 'choose' && 'Connect a wallet'}
            {(step === 'connecting' || step === 'error') && (step === 'connecting' ? `Connecting to ${walletName}` : 'Connection failed')}
            {(step === 'sign' || step === 'signing') && 'Sign in to De-Aide'}
          </h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => w.closeWallet()} disabled={busy}>×</button>
        </header>

        {step === 'choose' && (
          <ul className="wallet-list">
            {WALLET_OPTIONS.map((opt, i) => (
              <li key={opt.kind}>
                <button
                  type="button"
                  className="wallet-opt"
                  ref={i === 0 ? firstButton : undefined}
                  onClick={() => choose(opt.kind, opt.name)}
                >
                  <span className="wallet-name">{opt.name}</span>
                  <span className="wallet-hint">{opt.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {step === 'connecting' && (
          <div className="modal-body" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>Open {walletName} and approve the connection.</p>
          </div>
        )}

        {(step === 'sign' || step === 'signing') && (
          <div className="modal-body">
            <p>Signing proves you control this address. It costs no gas and sends nothing.</p>
            <pre className="siwe" aria-label="Sign-In message">{message}</pre>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => w.closeWallet()} disabled={busy}>Cancel</button>
              <button type="button" className="btn or" onClick={sign} disabled={busy}>
                {step === 'signing' ? 'Waiting for signature…' : 'Sign'}
              </button>
            </div>
          </div>
        )}

        {step === 'error' && (
          <div className="modal-body">
            <p role="alert" className="form-error">{error}</p>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => w.closeWallet()}>Close</button>
              <button type="button" className="btn or" onClick={() => setStep('choose')}>Try again</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
