import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { poseStore } from './poses';
import { subscribeFlow, type FlowEvent } from './flow';
import { prefersReduce } from './env';
import { token } from '../lib/tokens';

// Banknotes, arrival rings and sparks in the scene. Everything is pooled, so nothing is allocated
// per frame. A note pops in with a small overshoot, dives at the vault and turns face-on as it
// arrives. Each arrival hits the vault: a ring, a few sparks and a flash of light on the slabs.
// The flashes are brighter than the bloom threshold, so they glow on desktop. Colours come from
// tokens.css. Paths and sizes scale with the camera, so the effect reads the same on a phone band.

const BILLS = 40;
const RINGS = 6;
const SPARKS = 80;
const BILL_W = 0.6;
const BILL_H = 0.3;
const POP = 0.2;   // seconds for a note to reach full size, with a small overshoot
const HOT = 2.4;   // HDR multiplier on flashes, so they pass the bloom threshold
const LIGHT = 12;  // peak intensity of the flash light at the vault

type Kind = 'in' | 'out' | 'burst';

interface Bill {
  live: boolean;
  kind: Kind;
  wait: number;        // seconds before this note starts moving (staggers a stream)
  t: number;
  dur: number;
  big: boolean;        // the last note of a stream makes a larger arrival
  a: THREE.Vector3;    // start
  c: THREE.Vector3;    // control point of the curve
  b: THREE.Vector3;    // end
  vel: THREE.Vector3;  // burst velocity
  spin: THREE.Vector3;
  rot: THREE.Vector3;
  size: number;
}

interface Ring {
  live: boolean;
  t: number;
  dur: number;
  from: number;        // scale at the start
  peak: number;        // scale at the end
  pos: THREE.Vector3;
}

interface Spark {
  live: boolean;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

/** Half the visible width and height at the vault's depth. Updated every frame. */
interface View {
  halfW: number;
  halfH: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
// Overshoots a little past full size, then settles: a note pops in rather than fading in.
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const newBill = (): Bill => ({
  live: false,
  kind: 'in',
  wait: 0,
  t: 0,
  dur: 1,
  big: false,
  a: new THREE.Vector3(),
  c: new THREE.Vector3(),
  b: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  rot: new THREE.Vector3(),
  size: 1,
});
const newRing = (): Ring => ({ live: false, t: 0, dur: 1, from: 0, peak: 1, pos: new THREE.Vector3() });
const newSpark = (): Spark => ({ live: false, life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3() });

/** Paints the banknote face from the brand tokens. */
function paintBill(g: CanvasRenderingContext2D) {
  const paper = token('--paper');
  const paper2 = token('--paper-2');
  const or = token('--or');
  const ink = token('--bg');
  const orInk = token('--or-ink');

  const paperGrad = g.createLinearGradient(0, 0, 512, 256);
  paperGrad.addColorStop(0, paper);
  paperGrad.addColorStop(1, paper2);
  g.fillStyle = paperGrad;
  g.fillRect(0, 0, 512, 256);

  g.strokeStyle = or;
  g.lineWidth = 16;
  g.strokeRect(12, 12, 488, 232);
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.strokeRect(40, 40, 432, 176);

  g.fillStyle = or;
  g.beginPath();
  g.arc(256, 128, 72, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = orInk;
  g.font = '900 104px "Inter Tight", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', 256, 140);

  g.fillStyle = ink;
  g.font = '700 30px "Inter Tight", system-ui, sans-serif';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.fillText('USDC', 62, 84);
  g.textAlign = 'right';
  g.fillText('ESCROW', 450, 84);
  g.font = '500 20px ui-monospace, Menlo, monospace';
  g.textAlign = 'center';
  g.fillText('DE-AIDE · RELEASED PER MILESTONE', 256, 218);
}

function billTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const g = canvas.getContext('2d');
    if (!g) return;
    paintBill(g);
    tex.needsUpdate = true;
  };
  draw();
  // Repaint once the UI font has loaded, so the dollar sign is set in it.
  void document.fonts?.ready.then(draw);
  return tex;
}

export function Money() {
  const pool = useMemo(
    () => ({
      bills: Array.from({ length: BILLS }, newBill),
      rings: Array.from({ length: RINGS }, newRing),
      sparks: Array.from({ length: SPARKS }, newSpark),
    }),
    [],
  );
  const view = useRef<View>({ halfW: 4, halfH: 2.4 });
  const flash = useRef({ level: 0, pos: new THREE.Vector3() });
  const light = useRef<THREE.PointLight>(null);
  const tex = useMemo(() => billTexture(), []);
  const billGeo = useMemo(() => new THREE.PlaneGeometry(BILL_W, BILL_H), []);
  const billMat = useMemo(
    () =>
      // Kept below the bloom threshold, so the paper stays crisp instead of smearing into a glow.
      new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(0.9, 0.9, 0.9),
        roughness: 0.6,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    [tex],
  );
  const hot = useMemo(() => new THREE.Color(token('--or2')).multiplyScalar(HOT), []);
  const flashColor = useMemo(() => token('--or2'), []);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.42, 0.5, 80), []);
  const ringMats = useMemo(
    () =>
      Array.from(
        { length: RINGS },
        () =>
          new THREE.MeshBasicMaterial({
            color: hot,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    [hot],
  );
  const sparkGeo = useMemo(() => new THREE.SphereGeometry(0.028, 8, 6), []);
  const sparkMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: hot,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [hot],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const billMesh = useRef<THREE.InstancedMesh>(null);
  const sparkMesh = useRef<THREE.InstancedMesh>(null);
  const ringMesh = useRef<(THREE.Mesh | null)[]>([]);

  // An arrival at the vault. `power` 0..1 sets its size. `quiet` (reduced motion) keeps the ring only.
  const impact = useMemo(
    () => (pos: THREE.Vector3, power: number, quiet: boolean) => {
      const size = view.current.halfH / 3; // the same scale as the frame, like the notes
      const ring =
        pool.rings.find((r) => !r.live) ?? pool.rings.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
      ring.live = true;
      ring.t = 0;
      ring.dur = 0.3 + 0.25 * power;
      ring.from = 0.3 * size;
      ring.peak = size * (1.1 + 1.6 * power);
      ring.pos.copy(pos);
      if (quiet) return;

      let n = Math.round(3 + 5 * power);
      for (const s of pool.sparks) {
        if (n === 0) break;
        if (s.live) continue;
        s.live = true;
        s.life = rnd(0.3, 0.55);
        s.pos.copy(pos);
        s.vel
          .set(rnd(-1, 1), rnd(-0.3, 1), rnd(-0.6, 0.6))
          .normalize()
          .multiplyScalar(size * rnd(2, 4) * (0.6 + 0.6 * power));
        n--;
      }
      flash.current.level = Math.min(1.6, flash.current.level + 0.5 + 0.5 * power);
      flash.current.pos.copy(pos);
    },
    [pool],
  );

  // Hide every note and spark until it is spawned.
  useEffect(() => {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    const hide = (m: THREE.InstancedMesh | null, n: number) => {
      if (!m) return;
      for (let i = 0; i < n; i++) m.setMatrixAt(i, dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
    };
    hide(billMesh.current, BILLS);
    hide(sparkMesh.current, SPARKS);
  }, [dummy]);

  useEffect(() => {
    const spawn = (e: FlowEvent) => {
      const pose = poseStore.get();
      const ax = pose.mode === 'fixed' ? pose.anchor[0] : 0;
      const ay = pose.mode === 'fixed' ? pose.anchor[1] : 0;
      const { halfW, halfH } = view.current;
      const home = new THREE.Vector3(ax, ay, 0.3);
      const quiet = prefersReduce();

      // A vote or a request is one hit on the vault. Reduced motion gets a ring alone, for every kind.
      if (e.kind === 'ring' || quiet) {
        impact(home, 1, quiet);
        return;
      }
      if (e.kind === 'burst') impact(home, 1.4, false);
      if (e.kind === 'out') impact(home, 0.4, false);

      const free = pool.bills.filter((b) => !b.live);
      const n = Math.min(e.count, free.length);
      const scale = halfH / 2; // notes are sized to the frame, so they read the same on a phone band
      for (let i = 0; i < n; i++) {
        const b = free[i];
        b.live = true;
        b.t = 0;
        b.kind = e.kind;
        b.wait = i * 0.045 + Math.random() * 0.05; // a tight stagger, so the stream reads as one burst
        b.big = e.kind === 'in' && i === n - 1;
        b.size = rnd(0.9, 1.15) * scale;
        b.spin.set(rnd(-5, 5), rnd(-5, 5), rnd(-4, 4));

        if (e.kind === 'in') {
          // In from the upper right edge of the frame, turning face-on as it dives into the vault.
          b.rot.set(rnd(-1.4, 1.4), rnd(-1.4, 1.4), rnd(-0.8, 0.8));
          b.a.set(ax + halfW * rnd(0.72, 0.9), ay + halfH * rnd(0.6, 0.85), rnd(0.6, 1.2));
          b.c.set(ax + halfW * rnd(0.25, 0.45), ay + halfH * rnd(0.95, 1.15), rnd(1.2, 2.2));
          b.b.set(ax + rnd(-0.2, 0.2), ay + rnd(-0.15, 0.15), rnd(0.2, 0.5));
          b.dur = rnd(0.85, 1.1);
        } else if (e.kind === 'out') {
          // Out to the lower left edge, launched hard from the vault.
          b.rot.set(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
          b.a.set(ax + rnd(-0.2, 0.2), ay + rnd(-0.15, 0.15), rnd(0.2, 0.5));
          b.c.set(ax - halfW * rnd(0.2, 0.4), ay + halfH * rnd(0.2, 0.5), rnd(0.8, 1.6));
          b.b.set(ax - halfW * rnd(0.72, 0.9), ay - halfH * rnd(0.55, 0.8), rnd(0.4, 1.0));
          b.dur = rnd(1.0, 1.35);
        } else {
          // Burst: an explosion from the vault that slows as it spreads.
          b.rot.set(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
          b.a.copy(home);
          b.vel
            .set(rnd(-1, 1), rnd(0.2, 1), rnd(-0.4, 0.6))
            .normalize()
            .multiplyScalar(halfH * rnd(0.9, 1.5));
          b.dur = rnd(1.4, 1.9);
        }
      }
    };
    return subscribeFlow(spawn);
  }, [pool, impact]);

  useFrame((state, delta) => {
    const step = Math.min(delta, 0.05);

    // Keep the visible frame up to date, so the next burst is sized and placed for it.
    const cam = state.camera;
    if (cam instanceof THREE.PerspectiveCamera) {
      const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.position.z;
      view.current = { halfH, halfW: halfH * (state.size.width / Math.max(1, state.size.height)) };
    }
    const { halfH } = view.current;

    const mesh = billMesh.current;
    if (mesh) {
      pool.bills.forEach((b, i) => {
        let scale = 0;
        if (b.live) {
          if (b.wait > 0) {
            b.wait -= step;
          } else {
            b.t += step;
            const p = Math.min(1, b.t / b.dur);
            if (b.kind === 'burst') {
              // Drag slows the spread in closed form: fast at first, then drifting, with a little fall.
              const k = 2.2;
              const f = (1 - Math.exp(-k * b.t)) / k;
              dummy.position.set(
                b.a.x + b.vel.x * f,
                b.a.y + b.vel.y * f - halfH * 0.18 * b.t * b.t,
                b.a.z + b.vel.z * f,
              );
              dummy.rotation.set(b.rot.x + b.spin.x * b.t, b.rot.y + b.spin.y * b.t, b.rot.z + b.spin.z * b.t);
              scale = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
            } else {
              // In accelerates into the vault. Out launches hard and slows as it leaves.
              const e = b.kind === 'in' ? p * p : easeOutCubic(p);
              const u = 1 - e;
              dummy.position.set(
                u * u * b.a.x + 2 * u * e * b.c.x + e * e * b.b.x,
                u * u * b.a.y + 2 * u * e * b.c.y + e * e * b.b.y,
                u * u * b.a.z + 2 * u * e * b.c.z + e * e * b.b.z,
              );
              if (b.kind === 'in') {
                // Turns face-on as it arrives, so the note reads as money on the way in.
                const k = 1 - easeOutCubic(Math.min(1, p / 0.9));
                dummy.rotation.set(b.rot.x * k, b.rot.y * k, b.rot.z * k);
                scale = p < 0.9 ? 1 : Math.max(0, (1 - p) / 0.1);
              } else {
                dummy.rotation.set(b.rot.x + b.spin.x * b.t, b.rot.y + b.spin.y * b.t, b.rot.z + b.spin.z * b.t);
                scale = p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15);
              }
            }
            scale *= easeOutBack(Math.min(1, b.t / POP));

            if (p >= 1) {
              b.live = false;
              scale = 0;
              if (b.kind === 'in') impact(b.b, b.big ? 0.9 : 0.2, false);
            }
          }
        }
        dummy.scale.setScalar(Math.max(scale * b.size, 0.0001));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    pool.rings.forEach((r, i) => {
      const m = ringMesh.current[i];
      if (!m) return;
      if (r.live) {
        r.t += step;
        const p = Math.min(1, r.t / r.dur);
        if (p >= 1) r.live = false;
        m.visible = true;
        m.position.copy(r.pos);
        m.scale.setScalar(r.from + (r.peak - r.from) * easeOutCubic(p));
        ringMats[i].opacity = Math.pow(1 - p, 1.5) * 0.9;
      } else {
        m.visible = false;
      }
    });

    const sm = sparkMesh.current;
    if (sm) {
      const g = halfH * 0.9; // gravity, scaled to the frame
      pool.sparks.forEach((s, i) => {
        let scale = 0;
        if (s.live) {
          s.life -= step;
          if (s.life <= 0) {
            s.live = false;
          } else {
            s.vel.multiplyScalar(Math.exp(-step * 3));
            s.vel.y -= g * step;
            s.pos.addScaledVector(s.vel, step);
            scale = Math.min(1, s.life / 0.2);
          }
        }
        dummy.position.copy(s.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(scale, 0.0001));
        dummy.updateMatrix();
        sm.setMatrixAt(i, dummy.matrix);
      });
      sm.instanceMatrix.needsUpdate = true;
    }

    // The flash fades fast. The light sits just in front of the spot where the last arrival hit.
    const fl = flash.current;
    fl.level *= Math.exp(-step * 9);
    if (light.current) {
      light.current.position.set(fl.pos.x, fl.pos.y, fl.pos.z + 0.9);
      light.current.intensity = fl.level * LIGHT;
    }
  });

  useEffect(
    () => () => {
      tex.dispose();
      billGeo.dispose();
      billMat.dispose();
      ringGeo.dispose();
      ringMats.forEach((m) => m.dispose());
      sparkGeo.dispose();
      sparkMat.dispose();
    },
    [tex, billGeo, billMat, ringGeo, ringMats, sparkGeo, sparkMat],
  );

  return (
    <>
      <instancedMesh ref={billMesh} args={[billGeo, billMat, BILLS]} frustumCulled={false} />
      <instancedMesh ref={sparkMesh} args={[sparkGeo, sparkMat, SPARKS]} frustumCulled={false} />
      <pointLight ref={light} color={flashColor} intensity={0} distance={7} decay={2} />
      {ringMats.map((mat, i) => (
        <mesh
          key={i}
          ref={(m) => {
            ringMesh.current[i] = m;
          }}
          geometry={ringGeo}
          material={mat}
          visible={false}
        />
      ))}
    </>
  );
}
