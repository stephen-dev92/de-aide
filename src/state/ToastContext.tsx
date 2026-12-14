import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ToastKind, ToastSink } from '../services/transactions';

export interface ToastInput {
  kind: ToastKind;
  title: string;
  body?: string;
  txHash?: string;
}

export interface Toast extends ToastInput {
  id: string;
}

interface ToastState {
  toasts: Toast[];
  sink: ToastSink & { dismiss(id: string): void };
}

const Ctx = createContext<ToastState | null>(null);

const AUTO_DISMISS_MS = 5000;
const MAX_VISIBLE = 4;

// Toasts are how transaction and wallet progress is shown. Pending toasts stay until they
// change state; the others close themselves.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, number>());
  const seq = useRef(0);

  const clearTimer = (id: string) => {
    const t = timers.current.get(id);
    if (t !== undefined) window.clearTimeout(t);
    timers.current.delete(id);
  };

  const dismiss = useCallback((id: string) => {
    clearTimer(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const schedule = useCallback(
    (id: string, kind: ToastKind) => {
      clearTimer(id);
      if (kind !== 'pending' && kind !== 'waiting') {
        timers.current.set(id, window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS));
      }
    },
    [dismiss],
  );

  const notify = useCallback(
    (input: ToastInput) => {
      seq.current += 1;
      const id = `toast-${seq.current}`;
      setToasts((list) => [...list, { ...input, id }].slice(-MAX_VISIBLE));
      schedule(id, input.kind);
      return id;
    },
    [schedule],
  );

  const update = useCallback(
    (id: string, patch: Partial<ToastInput>) => {
      setToasts((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      if (patch.kind) schedule(id, patch.kind);
    },
    [schedule],
  );

  const sink = useMemo(() => ({ notify, update, dismiss }), [notify, update, dismiss]);
  const value = useMemo(() => ({ toasts, sink }), [toasts, sink]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useToastSink() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToastSink must be used inside ToastProvider');
  return v.sink;
}

export function useToastList() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToastList must be used inside ToastProvider');
  return v.toasts;
}
