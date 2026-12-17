import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { K, KEYS, sample, getProg, type Key } from './progress';
import { isSmall, prefersReduce, pointer } from './env';
import { MAX_SLABS, SLAB_GAP, poseStore, slabLook } from './poses';
import { carvedCoin } from './coinFace';

const VP = 260;   // vote particles rising into the middle slab
const DUST = 700; // background dust
const SCROLL_SLABS = 3;

type Props = {
  onMount?: () => void;
  onFirstFrame?: () => void;
};

// Shared geometry, materials and per-particle state. Built once per mount.
function buildAssets(N: number) {
  const slabGeo = new RoundedBoxGeometry(2.4, 0.62, 2.4, 6, 0.09);
  const slabMat = new THREE.MeshPhysicalMaterial({
    color: '#0c0c0e', metalness: 0.72, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12,
  });
  const bandGeo = new THREE.BoxGeometry(2.43, 0.03, 2.43);
  const bandMats = Array.from(
    { length: MAX_SLABS },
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
  const shadowGeo = new THREE.PlaneGeometry(6, 6);
  const shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });

  // orbit rings: the contract's boundary
  const ringGeos = [2.9, 3.4].map((r) => new THREE.TorusGeometry(r, 0.006, 8, 160));
  const ringMats = [0, 1].map(
    () => new THREE.MeshBasicMaterial({ color: '#ff6a1a', transparent: true, opacity: 0.35 }),
  );

  const coinGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32);
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#ff7a2e', metalness: 1, roughness: 0.28, emissive: '#ff5a10', emissiveIntensity: 0.25,
  });
  const coinMats = carvedCoin(coinMat); // rim, head and tail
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
  const dustMat = new THREE.PointsMaterial({ color: '#8a7f73', size: 0.025, transparent: true, opacity: 0.6, depthWrite: false });

  return {
    slabGeo, slabMat, bandGeo, bandMats, slotGeo, slotMat, shadowGeo, shadowMat,
    ringGeos, ringMats, coinGeo, coinMats, cd, vseed, vpos, vGeo, vMat, dustGeo, dustMat,
  };
}

// Eased values that chase the current pose each frame.
interface Live {
  x: number; y: number; scale: number; camZ: number; dim: number;
  coin: number; spin: number; rx: number; ry: number;
  vis: number[]; ys: number[];
}

const initLive = (): Live => ({
  x: 0, y: 0, scale: 1, camZ: 10.5, dim: 1, coin: 1, spin: 0.05, rx: 0.28, ry: 0.6,
  vis: [1, 1, 1, 0, 0], ys: [0, 0, 0, 0, 0],
});

// The vault: slabs (one per milestone), coins, vote particles, rings and dust.
// It runs in two modes. "scroll" is the Home story driven by progress.ts. "fixed" takes its
// target from the pose in poses.ts, set by the current page.
export function Vault({ onMount, onFirstFrame }: Props) {
  const { camera, gl, scene } = useThree();
  const reduce = useMemo(prefersReduce, []);
  const N = useMemo(() => (isSmall() ? 36 : 72), []);
  const assets = useMemo(() => buildAssets(N), [N]);

  const rig = useRef<THREE.Group>(null!);
  const vault = useRef<THREE.Group>(null!);
  const slabs = useRef<THREE.Group[]>([]);
  const slot = useRef<THREE.Mesh>(null!);
  const shadow = useRef<THREE.Mesh>(null!);
  const rings = useRef<THREE.Mesh[]>([]);
  const slotLight = useRef<THREE.PointLight>(null!);
  const coins = useRef<THREE.InstancedMesh>(null!);
  const votes = useRef<THREE.Points>(null!);
  const dust = useRef<THREE.Points>(null!);

  const S = useRef<Record<Key, number>>(
    Object.fromEntries(KEYS.map((k) => [k, K[k][0]])) as Record<Key, number>,
  );
  const L = useRef<Live>(initLive());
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
    // onMount is a one-shot progress callback, so it runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    clock.current += d;
    const clk = clock.current;
    const s = S.current;
    const f = L.current;
    const pose = poseStore.get();
    const scroll = pose.mode === 'scroll';
    const small = isSmall();
    const ease = reduce ? 20 : 3.2;

    for (const k of KEYS) {
      s[k] = THREE.MathUtils.damp(s[k], sample(K[k]), ease, d);
    }

    // targets for the rig and camera: the scroll story, or the page's pose
    const t = scroll
      ? {
          // on phones the vault lives in the band above the text, so it is smaller and centred there
          x: small ? 0 : s.x,
          y: small ? s.y * 0.5 : s.y,
          scale: small ? 1 : 1,
          camZ: s.camZ + (small ? 3.2 : 0),
          dim: 1,
          coin: Math.min(1, s.rate / 1.7),
          spin: 0.05,
          rx: s.rx,
          ry: s.ry,
        }
      : {
          x: pose.anchor[0],
          y: pose.anchor[1],
          scale: pose.scale,
          camZ: pose.camZ,
          dim: pose.dim,
          coin: pose.coinRate,
          spin: pose.spin,
          rx: 0.25,
          ry: 0.5,
        };
    const D = THREE.MathUtils.damp;
    f.x = D(f.x, t.x, ease, d);
    f.y = D(f.y, t.y, ease, d);
    f.scale = D(f.scale, t.scale, ease, d);
    f.camZ = D(f.camZ, t.camZ, ease, d);
    f.dim = D(f.dim, t.dim, ease, d);
    f.coin = D(f.coin, t.coin, ease, d);
    f.spin = D(f.spin, t.spin, ease, d);
    f.rx = D(f.rx, t.rx, ease, d);
    f.ry = D(f.ry, t.ry, ease, d);

    // rig and camera
    const r = rig.current;
    r.position.set(f.x, f.y + Math.sin(clk * 0.8) * 0.06, 0);
    r.scale.setScalar(f.scale);
    camera.position.z = f.camZ;
    camera.position.x = D(camera.position.x, pointer.x * 0.35, 2.5, d);
    camera.position.y = D(camera.position.y, 0.4 + pointer.y * 0.25, 2.5, d);
    camera.lookAt(0, 0, 0);
    r.rotation.y = D(r.rotation.y, pointer.x * 0.25, 3, d);
    r.rotation.x = D(r.rotation.x, -pointer.y * 0.12, 3, d);
    vault.current.rotation.y = f.ry + (reduce ? 0 : clk * f.spin);
    vault.current.rotation.x = f.rx;

    // slabs: spread and fly in scroll mode; stacked and eased by count in fixed mode
    const count = scroll ? SCROLL_SLABS : pose.slabs.length;
    const fly = scroll ? s.fly : 0;
    const sl = slabs.current;
    for (let i = 0; i < MAX_SLABS; i++) {
      const g = sl[i];
      f.vis[i] = D(f.vis[i], i < count ? 1 : 0, ease * 1.5, d);
      let y: number;
      let x = 0;
      let rz = 0;
      let ry = 0;
      let sc = 1;
      if (scroll) {
        y = (1 - i) * 0.7 * (1 + s.spread * 0.75);
        if (i === 0) {
          y += fly * 2.0;
          x = fly * 1.1;
          rz = -fly * 0.5;
          ry = fly * 1.2;
          sc = 1 - fly * 0.35;
        }
      } else {
        f.ys[i] = D(f.ys[i], ((count - 1) / 2 - i) * SLAB_GAP, ease, d);
        y = f.ys[i];
      }
      g.position.set(x, y, 0);
      g.rotation.set(0, ry, rz);
      g.scale.setScalar(Math.max(0.0001, sc * f.vis[i]));
      g.visible = f.vis[i] > 0.01;
    }

    // slab colours: scroll glow, or the status colour per slab
    const scrollGlow = [s.g0, s.g1, s.g2];
    for (let i = 0; i < MAX_SLABS; i++) {
      const mat = assets.bandMats[i];
      if (scroll) {
        mat.emissive.set('#ff6a1a');
        mat.emissiveIntensity = (i < SCROLL_SLABS ? scrollGlow[i] : 0) + (i === 1 ? Math.sin(clk * 4) * 0.4 * s.vote : 0);
      } else {
        const look = slabLook(pose.slabs[i], i, pose.editing, clk);
        mat.emissive.set(look.color);
        mat.emissiveIntensity = look.intensity * f.dim;
      }
    }

    rings.current.forEach((m, i) => {
      m.rotation.z += d * (i ? -0.12 : 0.08);
    });
    const ringOpacity = (scroll ? 0.18 + s.vote * 0.35 + s.spread * 0.1 : 0.14) * f.dim;
    assets.ringMats.forEach((m) => {
      m.opacity = ringOpacity;
    });
    assets.shadowMat.opacity = f.dim;
    shadow.current.position.y = scroll ? -1.9 : -((count - 1) / 2) * SLAB_GAP - 0.95;

    // coins spiral into the slot on the top slab
    const wp = tmp.wp;
    slot.current.getWorldPosition(wp);
    const rate = scroll ? s.rate : f.coin;
    const live = Math.round(N * Math.min(1, Math.max(0, f.coin)));
    const flow = 0.5 + rate;
    slotLight.current.position.copy(wp).add(tmp.lp.set(0, 0.3, 0));
    slotLight.current.intensity = 3 + rate * 6;
    const cs = coins.current;
    const dummy = tmp.dummy;
    for (let i = 0; i < N; i++) {
      const c = assets.cd[i];
      c.t += d * c.s * flow * (reduce ? 0.3 : 1);
      if (c.t >= 1) {
        c.t -= 1;
        c.a = Math.random() * 6.28;
        c.r = 3.5 + Math.random() * 4.5;
        c.h = -2.5 + Math.random() * 6;
      }
      const tt = c.t;
      const th = c.a + tt * 2.6;
      const rad = c.r * Math.pow(1 - tt, 1.35);
      dummy.position.set(
        wp.x + Math.cos(th) * rad,
        c.h + (wp.y + 0.15 - c.h) * Math.pow(tt, 1.6),
        wp.z + Math.sin(th) * rad,
      );
      dummy.rotation.set(c.spin + clk * 2 * c.s * 6, th, (Math.PI / 2) * (1 - tt));
      const sc2 = i < live ? Math.min(1, tt * 8) * (tt > 0.94 ? (1 - tt) / 0.06 : 1) : 0;
      dummy.scale.setScalar(sc2);
      dummy.updateMatrix();
      cs.setMatrixAt(i, dummy.matrix);
    }
    cs.instanceMatrix.needsUpdate = true;

    // vote particles: scroll mode only
    const voteOpacity = scroll ? s.vote * 0.9 : 0;
    assets.vMat.opacity = voteOpacity;
    if (voteOpacity > 0.001) {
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
    }

    dust.current.rotation.y = clk * 0.01;
    dust.current.position.y = scroll ? -getProg() * 0.6 : 0;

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
          {Array.from({ length: MAX_SLABS }, (_, i) => (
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

        <mesh ref={shadow} geometry={assets.shadowGeo} material={assets.shadowMat} position={[0, -1.9, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      </group>

      <instancedMesh ref={coins} args={[assets.coinGeo, assets.coinMats, N]} />
      <points ref={votes} geometry={assets.vGeo} material={assets.vMat} frustumCulled={false} />
      <points ref={dust} geometry={assets.dustGeo} material={assets.dustMat} />
    </>
  );
}
