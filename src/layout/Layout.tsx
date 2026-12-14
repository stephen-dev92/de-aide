import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Nav } from '../components/shell/Nav';
import { Loader } from '../components/shell/Loader';
import { WalletModal } from '../components/shell/WalletModal';
import { Toasts } from '../components/shell/Toasts';
import { DevTools } from '../components/shell/DevTools';
import { readScroll } from '../scene/progress';
import { useIsPhone } from '../hooks/useMedia';
import { useReveal } from '../hooks/useReveal';
import { useMagnetic } from '../hooks/useMagnetic';
import { useCursorGlow } from '../hooks/useCursorGlow';

// Split out so the 3D code loads after the shell paints.
const SceneCanvas = lazy(() => import('../scene/SceneCanvas'));

function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

// The app shell: one persistent scene, nav, loader, wallet modal and toasts.
// Pages render into the Outlet and set the vault pose with usePose().
export function Layout() {
  const { pathname } = useLocation();
  const phone = useIsPhone();
  const [webgl] = useState(hasWebGL2);
  const [solid, setSolid] = useState(false);
  const [loop, setLoop] = useState<'always' | 'never'>('always');
  const [done, setDone] = useState(false);
  const [load, setLoad] = useState({ pct: 20, text: 'Loading the vault' });
  const readyTimer = useRef<number>();

  // On phones, every page puts the vault in a band above the content, Home included.
  const band = phone;

  useReveal();
  useMagnetic();
  useCursorGlow();

  // Each route starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  useEffect(() => {
    if (!webgl) {
      document.body.classList.add('no-webgl');
      setDone(true);
    }
    const onScroll = () => {
      readScroll();
      setSolid(window.scrollY > 40);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    readScroll();

    const onVisibility = () => setLoop(document.hidden ? 'never' : 'always');
    document.addEventListener('visibilitychange', onVisibility);

    const timeout = window.setTimeout(() => setDone(true), 9000); // never trap anyone behind the loader

    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(timeout);
      window.clearTimeout(readyTimer.current);
    };
  }, [webgl]);

  return (
    <>
      {webgl && (
        <Suspense fallback={null}>
          <SceneCanvas
            band={band}
            loop={loop}
            onCreated={() => setLoad({ pct: 55, text: 'Lighting the scene' })}
            onMount={() => setLoad({ pct: 85, text: 'Opening the vault' })}
            onFirstFrame={() => {
              setLoad({ pct: 100, text: 'Ready' });
              readyTimer.current = window.setTimeout(() => setDone(true), 350);
            }}
          />
        </Suspense>
      )}
      <div className="glow" />
      <div className="grain" />
      <div className="cursor-glow" aria-hidden="true" />

      <Loader pct={load.pct} text={load.text} done={done} />
      <Nav solid={solid} />

      <div key={pathname} className={band ? 'route has-band' : 'route'}>
        <Outlet />
      </div>

      <WalletModal />
      <Toasts />
      {import.meta.env.DEV && <DevTools />}
    </>
  );
}
