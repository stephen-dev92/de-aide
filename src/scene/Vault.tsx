import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { K, KEYS, sample, getProg, type Key } from './progress';
import { isSmall, prefersReduce, pointer } from './env';

const VP = 260;   // vote particles rising into the middle slab
const DUST = 700; // background dust
const BASE = [0.7, 0, -0.7]; // slab i rests at (1 - i) * 0.7

type Props = {
  onMount?: () => void;
  onFirstFrame?: () => void;
};

// Geometry, materials and per-particle state. Built once per mount.
function buildAssets(N: number) {
  const slabGeo = new RoundedBoxGeometry(2.4, 0.62, 2.4, 6, 0.09);
  const slabMat = new THREE.MeshPhysicalMaterial({
    color: '#0c0c0e', metalness: 0.72, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12,
  });
  const bandGeo = new THREE.BoxGeometry(2.43, 0.03, 2.43);
  const bandMats = [0, 1, 2].map(
    () => new THREE.MeshStandardMaterial({ color: '#1a0a02', emissive: '#ff6a1a', emissiveIntensity: 0.6, roughness: 0.4 }),
  );
  const slotGeo = new THREE.BoxGeometry(0.9, 0.02, 0.12);
  const slotMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff8f4d', emissiveIntensity: 3 });

  // fake contact shadow under the vault
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sx = sc.getContext('2d')!;
  const gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,106,26,0.35)');
  gr.addColorStop(0.5, 'rgba(255,106,26,0.08)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr;
  sx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(sc);

  // orbit rings: the contract's boundary
  const ringGeos = [2.9, 3.4].map((r) => new THREE.TorusGeometry(r, 0.006, 8, 160));
  const ringMats = [0, 1].map(
    () => new THREE.MeshBasicMaterial({ color: '#ff6a1a', transparent: true, opacity: 0.35 }),
  );

  const coinGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32);
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#ff7a2e', metalness: 1, roughness: 0.28, emissive: '#ff5a10', emissiveIntensity: 0.25,
  });
  const cd = Array.from({ length: N }, () => ({
    a: Math.random() * 6.28,
    r: 3.5 + Math.random() * 4.5,
    h: -2.5 + Math.random() * 6,
    t: Math.random(),
    s: 0.12 + Math.random() * 0.14,
    spin: Math.random() * 6,
  }));

  const vseed = Array.from({ length: VP }, () => ({
    a: Math.random() * 6.28,
    r: 1.6 + Math.random() * 2.4,
    t: Math.random(),
    s: 0.2 + Math.random() * 0.3,
  }));
  const vpos = new Float32Array(VP * 3);
  const vGeo = new THREE.BufferGeometry();
  vGeo.setAttribute('position', new THREE.BufferAttribute(vpos, 3));
  const vMat = new THREE.PointsMaterial({
    color: '#ffb27a', size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const dp = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = (Math.random() - 0.5) * 30;
    dp[i * 3 + 1] = (Math.random() - 0.5) * 18;
    dp[i * 3 + 2] = -Math.random() * 18 + 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.PointsMaterial({
    color: '#8a7f73', size: 0.025, transparent: true, opacity: 0.6, depthWrite: false,
  });

  return {
    slabGeo, slabMat, bandGeo, bandMats, slotGeo, slotMat, shadowTex,
    ringGeos, ringMats, coinGeo, coinMat, cd, vseed, vpos, vGeo, vMat, dustGeo, dustMat,
  };
}

// The vault: three slabs (= three tranches), coins, vote particles, rings, dust.
export function Vault({ onMount, onFirstFrame }: Props) {
  const { camera, gl, scene } = useThree();
  const reduce = useMemo(prefersReduce, []);
  const N = useMemo(() => (isSmall() ? 36 : 72), []);
  const assets = useMemo(() => buildAssets(N), [N]);

  const rig = useRef<THREE.Group>(null!);
  const vault = useRef<THREE.Group>(null!);
  const slabs = useRef<THREE.Group[]>([]);
  const slot = useRef<THREE.Mesh>(null!);
  const rings = useRef<THREE.Mesh[]>([]);
  const slotLight = useRef<THREE.PointLight>(null!);
  const coins = useRef<THREE.InstancedMesh>(null!);
  const votes = useRef<THREE.Points>(null!);
  const dust = useRef<THREE.Points>(null!);

  const S = useRef<Record<Key, number>>(
    Object.fromEntries(KEYS.map((k) => [k, K[k][0]])) as Record<Key, number>,
  );
  const clock = useRef(0);
  const first = useRef(true);
  const tmp = useMemo(
    () => ({ wp: new THREE.Vector3(), mp: new THREE.Vector3(), lp: new THREE.Vector3(), dummy: new THREE.Object3D() }),
    [],
  );

  // Studio lighting from the room environment.
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    pm.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  useEffect(() => {
    coins.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    onMount?.();
    // onMount is a one-shot progress callback; it should not re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    clock.current += d;
    const clk = clock.current;
    const s = S.current;
    const small = isSmall();

    for (const k of KEYS) {
      s[k] = THREE.MathUtils.damp(s[k], sample(K[k]), reduce ? 20 : 3.2, d);
    }

    // rig and camera
    const r = rig.current;
    r.position.x = small ? 0 : s.x;
    r.position.y = (small ? 2.0 : 0) + s.y + Math.sin(clk * 0.8) * 0.06;
    camera.position.z = s.camZ + (small ? 8.5 : 0);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * 0.35, 2.5, d);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 0.4 + pointer.y * 0.25, 2.5, d);
    camera.lookAt(0, 0, 0);
    vault.current.rotation.y = s.ry + (reduce ? 0 : clk * 0.05);
    vault.current.rotation.x = s.rx;
    r.rotation.y = THREE.MathUtils.damp(r.rotation.y, pointer.x * 0.25, 3, d);
    r.rotation.x = THREE.MathUtils.damp(r.rotation.x, -pointer.y * 0.12, 3, d);

    // slabs: spread into milestones, pulse for the vote, release the top one
    const glow = [s.g0, s.g1, s.g2];
    const sl = slabs.current;
    for (let i = 0; i < 3; i++) {
      sl[i].position.y = BASE[i] * (1 + s.spread * 0.75);
      assets.bandMats[i].emissiveIntensity =
        glow[i] + (i === 1 ? Math.sin(clk * 4) * 0.4 * s.vote : 0);
    }
    const top = sl[0];
    top.position.y += s.fly * 2.0;
    top.position.x = s.fly * 1.1;
    top.rotation.z = -s.fly * 0.5;
    top.rotation.y = s.fly * 1.2;
    top.scale.setScalar(1 - s.fly * 0.35);

    rings.current.forEach((m, i) => {
      m.rotation.z += d * (i ? -0.12 : 0.08);
    });
    const ringOpacity = 0.18 + s.vote * 0.35 + s.spread * 0.1;
    assets.ringMats.forEach((m) => {
      m.opacity = ringOpacity;
    });

    // coins spiralling into the slot
    const wp = tmp.wp;
    slot.current.getWorldPosition(wp);
    const live = Math.round(N * Math.min(1, s.rate / 1.7));
    slotLight.current.position.copy(wp).add(tmp.lp.set(0, 0.3, 0));
    slotLight.current.intensity = 3 + s.rate * 6;
    const cs = coins.current;
    const dummy = tmp.dummy;
    for (let i = 0; i < N; i++) {
      const c = assets.cd[i];
      c.t += d * c.s * (0.5 + s.rate) * (reduce ? 0.3 : 1);
      if (c.t >= 1) {
        c.t -= 1;
        c.a = Math.random() * 6.28;
        c.r = 3.5 + Math.random() * 4.5;
        c.h = -2.5 + Math.random() * 6;
      }
      const t = c.t;
      const th = c.a + t * 2.6;
      const rad = c.r * Math.pow(1 - t, 1.35);
      dummy.position.set(
        wp.x + Math.cos(th) * rad,
        c.h + (wp.y + 0.15 - c.h) * Math.pow(t, 1.6),
        wp.z + Math.sin(th) * rad,
      );
      dummy.rotation.set(c.spin + clk * 2 * c.s * 6, th, (Math.PI / 2) * (1 - t));
      const sc = i < live ? Math.min(1, t * 8) * (t > 0.94 ? (1 - t) / 0.06 : 1) : 0;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      cs.setMatrixAt(i, dummy.matrix);
    }
    cs.instanceMatrix.needsUpdate = true;

    // vote particles
    const mp = tmp.mp;
    sl[1].getWorldPosition(mp);
    const vp = assets.vpos;
    for (let i = 0; i < VP; i++) {
      const v = assets.vseed[i];
      v.t += d * v.s;
      if (v.t > 1) v.t -= 1;
      const rad = v.r * (1 - v.t);
      const a = v.a + v.t * 3;
      vp[i * 3] = mp.x + Math.cos(a) * rad;
      vp[i * 3 + 1] = mp.y - 3 + v.t * 3;
      vp[i * 3 + 2] = mp.z + Math.sin(a) * rad;
    }
    assets.vGeo.attributes.position.needsUpdate = true;
    assets.vMat.opacity = s.vote * 0.9;

    dust.current.rotation.y = clk * 0.01;
    dust.current.position.y = -getProg() * 0.6;

    if (first.current) {
      first.current = false;
      onFirstFrame?.();
    }
  });

  return (
    <>
      <directionalLight color="#fff3e6" intensity={1.5} position={[-4, 6, 5]} />
      <pointLight color="#ff6a1a" intensity={60} distance={14} decay={2} position={[3, 1, -3]} />
      <pointLight ref={slotLight} color="#ff6a1a" intensity={0} distance={5} decay={2} />

      <group ref={rig}>
        <group ref={vault}>
          {[0, 1, 2].map((i) => (
            <group key={i} ref={(el) => { if (el) slabs.current[i] = el; }}>
              <mesh geometry={assets.slabGeo} material={assets.slabMat} />
              <mesh geometry={assets.bandGeo} material={assets.bandMats[i]} />
              {i === 0 && (
                <mesh ref={slot} geometry={assets.slotGeo} material={assets.slotMat} position={[0, 0.315, 0]} />
              )}
            </group>
          ))}
        </group>

        {[0, 1].map((i) => (
          <mesh
            key={i}
            ref={(el) => { if (el) rings.current[i] = el; }}
            geometry={assets.ringGeos[i]}
            material={assets.ringMats[i]}
            rotation={[Math.PI / 2 + (i ? 0.35 : -0.2), 0, 0]}
          />
        ))}

        <mesh position={[0, -1.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[6, 6]} />
          <meshBasicMaterial map={assets.shadowTex} transparent depthWrite={false} />
        </mesh>
      </group>

      <instancedMesh ref={coins} args={[assets.coinGeo, assets.coinMat, N]} />
      <points ref={votes} geometry={assets.vGeo} material={assets.vMat} frustumCulled={false} />
      <points ref={dust} geometry={assets.dustGeo} material={assets.dustMat} />
    </>
  );
}
