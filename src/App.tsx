import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { Vault } from './scene/Vault';
import { isSmall } from './scene/env';
import { readScroll } from './scene/progress';
import { Loader } from './components/Loader';
import { Nav } from './components/Nav';
import { Hero } from './components/Hero';
import { Chapter } from './components/Chapter';
import { VoteBox } from './components/VoteBox';

function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

export default function App() {
  const [webgl] = useState(hasWebGL2);
  const [bloom] = useState(() => !isSmall()); // bloom is desktop-only
  const [small] = useState(isSmall);
  const [solid, setSolid] = useState(false);
  const [loop, setLoop] = useState<'always' | 'never'>('always');
  const [done, setDone] = useState(false);
  const [load, setLoad] = useState({ pct: 20, text: 'Loading the vault' });
  const readyTimer = useRef<number>();

  // Page behaviour: nav background, reveal-on-scroll, scroll progress, tab visibility, loader timeout.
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

    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('on'); }),
      { threshold: 0.2 },
    );
    document.querySelectorAll('.rv, .vote').forEach((el) => io.observe(el));

    const onVisibility = () => setLoop(document.hidden ? 'never' : 'always');
    document.addEventListener('visibilitychange', onVisibility);

    // never trap anyone behind the loader
    const timeout = window.setTimeout(() => setDone(true), 9000);

    return () => {
      window.removeEventListener('scroll', onScroll);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(timeout);
      window.clearTimeout(readyTimer.current);
    };
  }, [webgl]);

  const handleFirstFrame = () => {
    setLoad({ pct: 100, text: 'Ready' });
    readyTimer.current = window.setTimeout(() => setDone(true), 350);
  };

  return (
    <>
      {webgl && (
        <div className="gl" role="img" aria-label="3D escrow vault made of three glowing slabs, with coins spiralling into it">
          <Canvas
            frameloop={loop}
            dpr={[1, small ? 1.5 : 2]}
            camera={{ fov: 32, near: 0.1, far: 100, position: [0, 0.4, 10] }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            onCreated={({ gl }) => {
              gl.toneMappingExposure = 1.05;
              setLoad({ pct: 55, text: 'Lighting the scene' });
            }}
          >
            <Vault
              onMount={() => setLoad({ pct: 85, text: 'Opening the vault' })}
              onFirstFrame={handleFirstFrame}
            />
            {bloom && (
              <EffectComposer>
                <Bloom intensity={0.42} radius={0.55} luminanceThreshold={0.88} mipmapBlur />
                <ToneMapping />
              </EffectComposer>
            )}
          </Canvas>
        </div>
      )}
      <div className="glow" />
      <div className="grain" />

      <Loader pct={load.pct} text={load.text} done={done} />
      <Nav solid={solid} />

      <main id="top">
        <Hero />

        <Chapter dataI={1} right id="vault">
          <p className="kick rv">The vault</p>
          <h2 className="rv d1">Your pledge goes into a vault, <em>not a wallet.</em></h2>
          <p className="rv d2">
            Every contribution lands in the campaign's smart contract. The creator can see it. Nobody can spend it yet.
          </p>
          <div className="stat rv d3">
            <div><b>0%</b><span>platform custody</span></div>
            <div><b>USDC</b><span>stable, no price swings</span></div>
          </div>
        </Chapter>

        <Chapter dataI={2}>
          <p className="kick rv">Milestones</p>
          <h2 className="rv d1">Split into tranches <em>before</em> a cent moves.</h2>
          <p className="rv d2">
            Creators break the goal into milestones up front. Each slab of the vault is one tranche, locked on its own.
          </p>
          <div className="tranche rv d3">
            <div><b>Buy panels and batteries</b><span>7,500 USDC</span></div>
            <div className="on"><b>Install the first 20 kits</b><span>10,000 USDC</span></div>
            <div><b>Last 20 kits and report</b><span>7,500 USDC</span></div>
          </div>
        </Chapter>

        <Chapter dataI={3} right id="vote">
          <p className="kick rv">The vote</p>
          <h2 className="rv d1">Backers decide <em>when</em> it opens.</h2>
          <p className="rv d2">The creator posts proof. Backers vote, weighted by what they gave. Sample campaign shown.</p>
          <VoteBox />
        </Chapter>

        <Chapter dataI={4}>
          <p className="kick rv">Release or refund</p>
          <h2 className="rv d1">Yes releases a tranche. <em>No sends it home.</em></h2>
          <p className="rv d2">
            A passed vote unlocks one slab and pays the creator. A failed vote, or 30 days of silence, opens refunds
            for everything still locked.
          </p>
        </Chapter>

        <section id="start" data-i={5}>
          <h2 className="rv">Raise money people <em>actually</em> trust.</h2>
          <p className="rv d1">
            Set your milestones, connect a wallet, and launch. Backers can see every rule before they give.
          </p>
          <div className="cta rv d2">
            <a className="btn or" href="#top">Start a campaign</a>
            <a className="btn" href="#top">Explore campaigns</a>
          </div>
          <footer>
            <span>De-Aide · built on Ethereum (Sepolia testnet)</span>
            <span>Contracts open source · verified on Etherscan</span>
          </footer>
        </section>
      </main>
    </>
  );
}
