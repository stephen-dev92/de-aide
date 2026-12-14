import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { poseStore } from './poses';
import { subscribeFlow, type FlowEvent } from './flow';
import { prefersReduce } from './env';
import { token } from '../lib/tokens';

// Banknotes and pulses in the scene. Everything is pooled, so nothing is allocated per frame.
// Notes enter from the edge of the visible frame and leave towards the opposite edge, so the
// paths scale with the camera rather than with fixed numbers. Colours come from tokens.css.

const BILLS = 40;
const RINGS = 6;
const BILL_W = 0.6;
const BILL_H = 0.3;

type Kind = 'in' | 'out' | 'burst';

interface Bill {
  live: boolean;
  kind: Kind;
  wait: number;        // seconds before this note starts moving (staggers a stream)
  t: number;
  dur: number;
  ring: boolean;       // the last note of a stream also fires an arrival pulse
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
  pos: THREE.Vector3;
}

/** Half the visible width and height at the vault's depth. Updated every frame. */
interface View {
  halfW: number;
  halfH: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
// Cubic in-out: starts and lands softly.
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const newBill = (): Bill => ({
  live: false,
  kind: 'in',
  wait: 0,
  t: 0,
  dur: 1,
  ring: false,
  a: new THREE.Vector3(),
  c: new THREE.Vector3(),
  b: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  rot: new THREE.Vector3(),
  size: 1,
});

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
  const bills = useMemo(() => Array.from({ length: BILLS }, newBill), []);
  const rings = useMemo(
    () => Array.from({ length: RINGS }, (): Ring => ({ live: false, t: 0, dur: 1, pos: new THREE.Vector3() })),
    [],
  );
  const view = useRef<View>({ halfW: 4, halfH: 2.4 });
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
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.42, 0.5, 80), []);
  const ringMats = useMemo(() => {
    const color = token('--or2');
    return Array.from(
      { length: RINGS },
      () =>
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
    );
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const billMesh = useRef<THREE.InstancedMesh>(null);
  const ringMesh = useRef<(THREE.Mesh | null)[]>([]);

  const addRing = useMemo(
    () => (pos: THREE.Vector3) => {
      const r = rings.find((x) => !x.live);
      if (!r) return;
      r.live = true;
      r.t = 0;
      r.dur = 0.9;
      r.pos.copy(pos);
    },
    [rings],
  );

  // Hide every note until it is spawned.
  useEffect(() => {
    const m = billMesh.current;
    if (!m) return;
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < BILLS; i++) m.setMatrixAt(i, dummy.matrix);
    m.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useEffect(() => {
    const spawn = (e: FlowEvent) => {
      const pose = poseStore.get();
      const ax = pose.mode === 'fixed' ? pose.anchor[0] : 0;
      const ay = pose.mode === 'fixed' ? pose.anchor[1] : 0;
      const { halfW, halfH } = view.current;
      const home = new THREE.Vector3(ax, ay, 0.3);

      // A pulse only: for a vote or a request, and for reduced motion, where notes would be too much.
      if (e.kind === 'ring' || prefersReduce()) {
        addRing(home);
        return;
      }

      const free = bills.filter((b) => !b.live);
      const n = Math.min(e.count, free.length);
      const scale = halfH / 2.4; // notes are sized to the frame, so they read the same on a phone band
      for (let i = 0; i < n; i++) {
        const b = free[i];
        b.live = true;
        b.t = 0;
        b.kind = e.kind;
        b.wait = i * 0.06 + Math.random() * 0.04;
        b.ring = e.kind === 'in' && i === n - 1;
        b.size = rnd(0.85, 1.15) * scale;
        b.rot.set(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
        b.spin.set(rnd(-4, 4), rnd(-4, 4), rnd(-3, 3));

        if (e.kind === 'in') {
          // In from the upper right edge of the frame, arcing over and down into the vault.
          b.a.set(ax + halfW * rnd(0.72, 0.9), ay + halfH * rnd(0.6, 0.85), rnd(0.6, 1.2));
          b.c.set(ax + halfW * rnd(0.25, 0.45), ay + halfH * rnd(0.95, 1.15), rnd(1.2, 2.2));
          b.b.set(ax + rnd(-0.2, 0.2), ay + rnd(-0.15, 0.15), rnd(0.2, 0.5));
          b.dur = rnd(1.1, 1.5);
        } else if (e.kind === 'out') {
          // Out to the lower left edge, the way a refund or a release travels.
          b.a.set(ax + rnd(-0.2, 0.2), ay + rnd(-0.15, 0.15), rnd(0.2, 0.5));
          b.c.set(ax - halfW * rnd(0.2, 0.4), ay + halfH * rnd(0.2, 0.5), rnd(0.8, 1.6));
          b.b.set(ax - halfW * rnd(0.72, 0.9), ay - halfH * rnd(0.55, 0.8), rnd(0.4, 1.0));
          b.dur = rnd(1.3, 1.8);
        } else {
          // Burst: a ballistic scatter from the vault.
          b.a.copy(home);
          b.vel.set(rnd(-1, 1), rnd(0.3, 1), rnd(-0.4, 0.6)).normalize().multiplyScalar(halfH * rnd(0.5, 0.9));
          b.dur = rnd(1.5, 2.2);
        }
      }
    };
    return subscribeFlow(spawn);
  }, [bills, addRing]);

  useFrame((state, delta) => {
    const step = Math.min(delta, 0.05);

    // Keep the visible frame up to date, so the next burst is sized and placed for it.
    const cam = state.camera;
    if (cam instanceof THREE.PerspectiveCamera) {
      const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.position.z;
      view.current = { halfH, halfW: halfH * (state.size.width / Math.max(1, state.size.height)) };
    }

    const mesh = billMesh.current;
    if (mesh) {
      bills.forEach((b, i) => {
        let scale = 0;
        if (b.live) {
          if (b.wait > 0) {
            b.wait -= step;
          } else {
            b.t += step;
            const p = Math.min(1, b.t / b.dur);
            if (b.kind === 'burst') {
              const drag = 1 - p * 0.45;
              dummy.position.set(
                b.a.x + b.vel.x * b.t * drag,
                b.a.y + b.vel.y * b.t * drag - view.current.halfH * 0.45 * b.t * b.t,
                b.a.z + b.vel.z * b.t * drag,
              );
              scale = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
            } else {
              const e = easeInOut(p);
              const u = 1 - e;
              dummy.position.set(
                u * u * b.a.x + 2 * u * e * b.c.x + e * e * b.b.x,
                u * u * b.a.y + 2 * u * e * b.c.y + e * e * b.b.y,
                u * u * b.a.z + 2 * u * e * b.c.z + e * e * b.b.z,
              );
              scale = p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15);
            }
            // Pop in over the first 0.12s.
            scale *= Math.min(1, b.t / 0.12);
            dummy.rotation.set(b.rot.x + b.spin.x * b.t, b.rot.y + b.spin.y * b.t, b.rot.z + b.spin.z * b.t);

            if (p >= 1) {
              b.live = false;
              scale = 0;
              if (b.ring) addRing(b.b);
            }
          }
        }
        dummy.scale.setScalar(Math.max(scale * b.size, 0.0001));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    rings.forEach((r, i) => {
      const m = ringMesh.current[i];
      if (!m) return;
      if (r.live) {
        r.t += step;
        const p = Math.min(1, r.t / r.dur);
        if (p >= 1) r.live = false;
        const e = 1 - Math.pow(1 - p, 3);
        m.visible = true;
        m.position.copy(r.pos);
        m.scale.setScalar(0.6 + e * 3.2);
        ringMats[i].opacity = (1 - p) * 0.85;
      } else {
        m.visible = false;
      }
    });
  });

  useEffect(
    () => () => {
      tex.dispose();
      billGeo.dispose();
      billMat.dispose();
      ringGeo.dispose();
      ringMats.forEach((m) => m.dispose());
    },
    [tex, billGeo, billMat, ringGeo, ringMats],
  );

  return (
    <>
      <instancedMesh ref={billMesh} args={[billGeo, billMat, BILLS]} frustumCulled={false} />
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
