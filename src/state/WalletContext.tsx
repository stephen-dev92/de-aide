import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { wallet, type Session } from '../services';
import { useToastSink } from './ToastContext';
import { shortAddress } from '../lib/format';

interface WalletApi {
  session: Session | null;
  restoring: boolean;
  modalOpen: boolean;
  /** Opens the wallet modal. `then` runs once the user has connected. */
  openWallet: (then?: () => void) => void;
  closeWallet: () => void;
  /** Called by the modal after sign-in succeeds. */
  completeConnect: (s: Session) => void;
  /** Runs `then` now if connected, otherwise opens the modal first. */
  requireWallet: (then: () => void) => void;
  disconnect: () => Promise<void>;
}

const Ctx = createContext<WalletApi | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const toasts = useToastSink();
  const [session, setSession] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    let live = true;
    wallet
      .restore()
      .then((s) => { if (live) setSession(s); })
      .finally(() => { if (live) setRestoring(false); });
    return () => { live = false; };
  }, []);

  const openWallet = useCallback((then?: () => void) => {
    pending.current = then ?? null;
    setModalOpen(true);
  }, []);

  const closeWallet = useCallback(() => {
    pending.current = null;
    setModalOpen(false);
  }, []);

  const completeConnect = useCallback(
    (s: Session) => {
      setSession(s);
      setModalOpen(false);
      toasts.notify({ kind: 'confirmed', title: 'Wallet connected', body: shortAddress(s.address) });
      const next = pending.current;
      pending.current = null;
      next?.();
    },
    [toasts],
  );

  const requireWallet = useCallback(
    (then: () => void) => {
      if (session) then();
      else openWallet(then);
    },
    [session, openWallet],
  );

  const disconnect = useCallback(async () => {
    await wallet.disconnect();
    setSession(null);
    toasts.notify({ kind: 'info', title: 'Wallet disconnected' });
  }, [toasts]);

  const value = useMemo<WalletApi>(
    () => ({ session, restoring, modalOpen, openWallet, closeWallet, completeConnect, requireWallet, disconnect }),
    [session, restoring, modalOpen, openWallet, closeWallet, completeConnect, requireWallet, disconnect],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet must be used inside WalletProvider');
  return v;
}
