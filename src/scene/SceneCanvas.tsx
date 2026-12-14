import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { Vault } from './Vault';
import { Money } from './Money';
import { isSmall } from './env';

type Props = {
  band: boolean;                       // phone, non-home: the vault sits in a band above the content
  loop: 'always' | 'never';            // 'never' while the tab is hidden
  onCreated?: () => void;
  onMount?: () => void;
  onFirstFrame?: () => void;
};

// The one persistent 3D canvas. It is mounted once by Layout, so pages only change its pose.
// Lazy-loaded from Layout, so the 3D code is split out of the first paint.
export default function SceneCanvas({ band, loop, onCreated, onMount, onFirstFrame }: Props) {
  const [small] = useState(isSmall);
  const [bloom] = useState(() => !isSmall()); // bloom is desktop-only

  return (
    <div className={band ? 'scene scene--band' : 'scene'} role="img" aria-label="3D escrow vault made of glowing slabs, with coins spiralling into it">
      <Canvas
        frameloop={loop}
        dpr={[1, small ? 1.5 : 2]}
        camera={{ fov: 32, near: 0.1, far: 100, position: [0, 0.4, 10] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
          onCreated?.();
        }}
      >
        <Vault onMount={onMount} onFirstFrame={onFirstFrame} />
        <Money />
        {bloom && (
          <EffectComposer>
            <Bloom intensity={0.42} radius={0.55} luminanceThreshold={0.88} mipmapBlur />
            <ToneMapping />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
