import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { poseStore } from './poses';
import { subscribeFlow, type FlowEvent } from './flow';
import { prefersReduce } from './env';
import { token } from '../lib/tokens';

// Banknotes, arrival rings and sparks in the scene. Everything is pooled, so nothing is allocated
// per frame. The notes are dollar green and fly mostly face-on, with a slight flutter. Each note
// pops in, dives at the vault, and turns face-on as it lands. Every arrival hits the vault with a
// ring, sparks and a light flash. With Reduce Motion on, the same money shows as a still stack that
// fades in and out at the vault: nothing travels, scales or flashes. Colours come from tokens.css.

const BILLS = 40;
const RINGS = 6;
const SPARKS = 80;
const STACK = 6;          // most notes in the still stack (Reduce Motion)
const BILL_W = 0.6;
const BILL_H = 0.3;
const POP = 0.2;          // seconds for a note to reach full size, with a small overshoot
const HOT = 2.4;          // HDR multiplier on flashes, so they pass the bloom threshold
const LIGHT = 12;         // peak intensity of the flash light at the vault
const FADE_IN = 0.25;     // still stack: seconds to fade in
const HOLD = 1.0;         // still stack: seconds it stays
const FADE_OUT = 0.45;    // still stack: seconds to fade out
const STACK_TIME = FADE_IN + HOLD + FADE_OUT;
// The vault's slabs are 2.4 deep, so their front face is at z 1.2. Notes start and land in front of it,
// otherwise the slab hides them as they reach the vault.
const FRONT = 1.6;

type Kind = 'in' | 'out' | 'burst';

interface Bill {
  live: boolean;
  kind: Kind;
  wait: number;        // seconds before this note starts moving (staggers a stream)
  t: number;
  dur: number;
  big: boolean;        // the last note of a stream makes a larger arrival
  phase: number;       // offsets the flutter, so notes do not move in step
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
  still: boolean;      // Reduce Motion: fades in place, without growing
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

/** The still stack for Reduce Motion. It only fades. */
interface Stack {
  live: boolean;
  t: number;
  count: number;
  size: number;
  pos: THREE.Vector3;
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
  phase: 0,
  a: new THREE.Vector3(),
  c: new THREE.Vector3(),
  b: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  rot: new THREE.Vector3(),
  size: 1,
});
const newRing = (): Ring => ({ live: false, still: false, t: 0, dur: 1, from: 0, peak: 1, pos: new THREE.Vector3() });
const newSpark = (): Spark => ({ live: false, life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
const newStack = (): Stack => ({ live: false, t: 0, count: 0, size: 1, pos: new THREE.Vector3() });

/** Paints a dollar-style note from the brand tokens: green paper, a cream oval with a $, and the orange band. */
function paintBill(g: CanvasRenderingContext2D) {
  const note = token('--note');
  const note2 = token('--note-2');
  const ink = token('--note-ink');
  const or = token('--or');
  const orInk = token('--or-ink');
  const ui = token('--font-ui');
  const mono = token('--font-mono');

  const paper = g.createLinearGradient(0, 0, 512, 256);
  paper.addColorStop(0, note);
  paper.addColorStop(1, note2);
  g.fillStyle = paper;
  g.fillRect(0, 0, 512, 256);

  // A fine frame, as on a real note.
  g.strokeStyle = ink;
  g.globalAlpha = 0.5;
  g.lineWidth = 4;
  g.strokeRect(16, 16, 480, 200);
  g.globalAlpha = 1;

  // The central oval, with a large $ in it.
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(256, 116, 92, 70, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = note2;
  g.font = `900 124px ${ui}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', 256, 126);

  // Corner denominations and the name.
  g.fillStyle = ink;
  g.textBaseline = 'alphabetic';
  g.font = `800 54px ${ui}`;
  g.textAlign = 'left';
  g.fillText('$', 34, 80);
  g.textAlign = 'right';
  g.fillText('$', 478, 176);
  g.font = `700 26px ${ui}`;
  g.textAlign = 'left';
  g.fillText('USDC', 116, 62);
  g.textAlign = 'right';
  g.fillText('ESCROW', 396, 196);

  // The brand's orange band along the bottom.
  g.fillStyle = or;
  g.fillRect(0, 226, 512, 30);
  g.fillStyle = orInk;
  g.font = `600 18px ${mono}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('DE-AIDE · RELEASED PER MILESTONE', 256, 242);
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
  // Repaint once the UI font has loaded, so the dollar signs are set in it.
  void document.fonts?.ready.then(draw);
  return tex;
}

export function Money() {
  const pool = useMemo(
    () => ({
      bills: Array.from({ length: BILLS }, newBill),
      rings: Array.from({ length: RINGS }, newRing),
      sparks: Array.from({ length: SPARKS }, newSpark),
      stack: newStack(),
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
      // Unlit, so the green stays green: the vault's warm lights would otherwise turn the notes brown.
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
    [tex],
  );
  const stackMats = useMemo(
    () =>
      Array.from({ length: STACK }, () => {
        const m = billMat.clone();
        m.transparent = true;
        m.opacity = 0;
        m.depthWrite = false;
        return m;
      }),
    [billMat],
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
  const stackMesh = useRef<(THREE.Mesh | null)[]>([]);

  // An arrival at the vault. `power` 0..1 sets its size. `quiet` (Reduce Motion) gives one ring that fades in place.
  const impact = useMemo(
    () => (pos: THREE.Vector3, power: number, quiet: boolean) => {
      const size = view.current.halfH / 3; // the same scale as the frame, like the notes
      const ring =
        pool.rings.find((r) => !r.live) ?? pool.rings.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
      ring.live = true;
      ring.still = quiet;
      ring.t = 0;
      ring.pos.copy(pos);
      if (quiet) {
        ring.dur = 1.1;
        ring.from = ring.peak = size * 1.1;
        return;
      }
      ring.dur = 0.3 + 0.25 * power;
      ring.from = 0.3 * size;
      ring.peak = size * (1.1 + 1.6 * power);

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

  // Hide every note and spark until it is spawned. The stack and rings start hidden in their JSX.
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
      const home = new THREE.Vector3(ax, ay, FRONT);
      const quiet = prefersReduce();
      const scale = halfH / 1.9; // notes are sized to the frame, so they read the same on a phone band

      // A vote or a request is one pulse on the vault.
      if (e.kind === 'ring') {
        impact(home, 1, quiet);
        return;
      }
      // Reduce Motion: the same money, as a still stack that fades in and out at the vault.
      if (quiet) {
        const st = pool.stack;
        st.live = true;
        st.t = 0;
        st.count = Math.min(STACK, Math.max(1, e.count));
        st.size = scale;
        st.pos.copy(home);
        return;
      }
      if (e.kind === 'burst') impact(home, 1.4, false);
      if (e.kind === 'out') impact(home, 0.4, false);

      const free = pool.bills.filter((b) => !b.live);
      const n = Math.min(e.count, free.length);
      for (let i = 0; i < n; i++) {
        const b = free[i];
        b.live = true;
        b.t = 0;
        b.kind = e.kind;
        b.wait = i * 0.045 + Math.random() * 0.05; // a tight stagger, so the stream reads as one burst
        b.big = e.kind === 'in' && i === n - 1;
        b.phase = rnd(0, Math.PI * 2);
        b.size = rnd(0.92, 1.12) * scale;

        if (e.kind === 'in') {
          // In from the right of the vault and land face-on in front of it.
          b.rot.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.35, 0.35));
          b.spin.set(0, 0, 0);
          // Starts beside the vault, below the header bar, so it is never hidden under the glass nav.
          b.a.set(ax + halfW * rnd(0.3, 0.4), ay + halfH * rnd(0.2, 0.3), rnd(0.9, 1.2));
          b.c.set(ax + halfW * rnd(0.3, 0.4), ay + halfH * rnd(0.45, 0.6), rnd(1.6, 2.0));
          b.b.set(ax + rnd(-0.5, 0.5), ay + rnd(0.2, 0.6), rnd(1.8, 2.0));
          b.dur = rnd(0.85, 1.1);
        } else if (e.kind === 'out') {
          // Out to the lower left edge, launched hard from the vault, staying nearly face-on.
          b.rot.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.35, 0.35));
          b.spin.set(0, 0, 0);
          b.a.set(ax + rnd(-0.2, 0.2), ay + rnd(-0.15, 0.15), FRONT + rnd(0, 0.2));
          b.c.set(ax - halfW * rnd(0.2, 0.4), ay + halfH * rnd(0.2, 0.5), rnd(1.8, 2.2));
          b.b.set(ax - halfW * rnd(0.72, 0.9), ay - halfH * rnd(0.55, 0.8), rnd(1.2, 1.8));
          b.dur = rnd(1.0, 1.35);
        } else {
          // Burst: an explosion from the vault that slows as it spreads. The notes stay mostly face-on,
          // with a slight tilt and a slow turn, so they read as money rather than edge-on slivers.
          b.rot.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.6, 0.6));
          b.spin.set(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-1.5, 1.5));
          b.a.copy(home);
          b.vel
            .set(rnd(-1, 1), rnd(0.2, 1), rnd(0.2, 1))
            .normalize()
            .multiplyScalar(halfH * rnd(1.3, 1.9));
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
              // A slight flutter, like paper. It settles as an 'in' note lands face-on.
              const settle = b.kind === 'in' ? 1 - easeOutCubic(Math.min(1, p / 0.9)) : 1;
              const flutter = 0.12 * settle;
              dummy.rotation.set(
                b.rot.x * settle + Math.sin(b.t * 7 + b.phase) * flutter,
                b.rot.y * settle + Math.cos(b.t * 6 + b.phase) * flutter,
                b.rot.z * settle + Math.sin(b.t * 5 + b.phase) * flutter,
              );
              scale = b.kind === 'in' ? (p < 0.9 ? 1 : Math.max(0, (1 - p) / 0.1)) : p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15);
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

    // Reduce Motion: the still stack. Its notes only fade, and nothing moves.
    const st = pool.stack;
    const env = !st.live
      ? 0
      : st.t < FADE_IN
        ? st.t / FADE_IN
        : st.t < FADE_IN + HOLD
          ? 1
          : Math.max(0, 1 - (st.t - FADE_IN - HOLD) / FADE_OUT);
    for (let i = 0; i < STACK; i++) {
      const m = stackMesh.current[i];
      if (!m) continue;
      const on = st.live && i < st.count && env > 0;
      m.visible = on;
      if (on) {
        const k = i - (st.count - 1) / 2; // fan the notes around the middle
        // Hovers above and in front of the vault, clear of its slabs.
        m.position.set(st.pos.x + k * 0.2 * st.size, st.pos.y + st.size * 0.8 + i * 0.05 * st.size, st.pos.z + 0.2 + i * 0.03);
        m.rotation.set(0, 0, k * 0.07);
        m.scale.setScalar(st.size);
        stackMats[i].opacity = env;
      }
    }
    if (st.live) {
      st.t += step;
      if (st.t >= STACK_TIME) st.live = false;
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
        if (r.still) {
          // Reduce Motion: the ring fades in place, without growing.
          m.scale.setScalar(r.peak);
          ringMats[i].opacity = Math.min(1, r.t / 0.2) * (1 - p) * 0.8;
        } else {
          m.scale.setScalar(r.from + (r.peak - r.from) * easeOutCubic(p));
          ringMats[i].opacity = Math.pow(1 - p, 1.5) * 0.9;
        }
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
      stackMats.forEach((m) => m.dispose());
      ringGeo.dispose();
      ringMats.forEach((m) => m.dispose());
      sparkGeo.dispose();
      sparkMat.dispose();
    },
    [tex, billGeo, billMat, stackMats, ringGeo, ringMats, sparkGeo, sparkMat],
  );

  return (
    <>
      <instancedMesh ref={billMesh} args={[billGeo, billMat, BILLS]} frustumCulled={false} />
      <instancedMesh ref={sparkMesh} args={[sparkGeo, sparkMat, SPARKS]} frustumCulled={false} />
      <pointLight ref={light} color={flashColor} intensity={0} distance={7} decay={2} />
      {stackMats.map((mat, i) => (
        <mesh
          key={`stack-${i}`}
          ref={(m) => {
            stackMesh.current[i] = m;
          }}
          geometry={billGeo}
          material={mat}
          visible={false}
        />
      ))}
      {ringMats.map((mat, i) => (
        <mesh
          key={`ring-${i}`}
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
