import * as THREE from 'three';

// The Ethereum diamond, carved into the head and the tail of every coin.
//
// The mark is drawn on its own grid (x 0..256, y 0..417), centred on a square that covers one
// cap, and turned a quarter turn. On a CylinderGeometry cap that puts the mark upright when the
// cap is seen from outside, on both faces.

type Pt = readonly [number, number];

const SIZE = 512;                    // canvas pixels per cap
const FIT = 0.72;                    // the mark's height as a share of the cap
const GRID_CENTRE: Pt = [128, 208.5];
const SCALE = (SIZE * FIT) / 417;
const BUMP = 6;                      // how deep the carving reads in the light (tuned by eye)

// The two halves of the mark: the upper diamond, and the lower piece whose top edge dips to a point.
const MARK: Pt[][] = [
  [[128, 0], [256, 212.3], [128, 288], [0, 212.3]],
  [[0, 236.6], [128, 312.2], [256, 236.6], [128, 417]],
];

// The seams that split each half down the middle.
const SEAMS: Pt[][] = [
  [[128, 0], [125.2, 9.5], [125.2, 285.2], [128, 288]],
  [[128, 312.2], [126.4, 314.1], [126.4, 412.3], [128, 417]],
];

// The four tones the mark is painted with: the ground, the recess (the mark itself) and the seams.
type Ink = { ground: string; recess: string; seam: string };

// Colour map: tints the metal, so the carved mark sits darker in the gold.
const COLOUR: Ink = { ground: '#ffffff', recess: '#8f8f8f', seam: '#3a3a3a' };
// Relief map: lower is deeper. Only the walls of the cut catch light, so it reads as carved.
const RELIEF: Ink = { ground: '#808080', recess: '#2a2a2a', seam: '#000000' };

// Grid point to canvas pixel. The top of the grid ends up on the canvas's left edge.
function place([x, y]: Pt): Pt {
  return [SIZE / 2 + SCALE * (y - GRID_CENTRE[1]), SIZE / 2 - SCALE * (x - GRID_CENTRE[0])];
}

// Fills an outline with a soft edge. The outline is drawn off the canvas and only its blurred
// shadow is pushed back on, which softens the edge without ctx.filter (not every browser has it).
function fillSoft(ctx: CanvasRenderingContext2D, outline: Pt[], colour: string, blur: number) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = SIZE;
  ctx.beginPath();
  outline.map(place).forEach(([x, y], i) => (i ? ctx.lineTo(x - SIZE, y) : ctx.moveTo(x - SIZE, y)));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function engrave(ink: Ink): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = ink.ground;
  ctx.fillRect(0, 0, SIZE, SIZE);
  MARK.forEach((outline) => fillSoft(ctx, outline, ink.recess, 2.5));
  SEAMS.forEach((outline) => fillSoft(ctx, outline, ink.seam, 1.5));
  return canvas;
}

let maps: { colour: THREE.CanvasTexture; relief: THREE.CanvasTexture } | undefined;

// One pair of textures shared by every coin, made on first use.
function carvingMaps() {
  if (!maps) {
    const colour = new THREE.CanvasTexture(engrave(COLOUR));
    colour.colorSpace = THREE.SRGBColorSpace;
    const relief = new THREE.CanvasTexture(engrave(RELIEF));
    colour.anisotropy = relief.anisotropy = 8;
    maps = { colour, relief };
  }
  return maps;
}

// Material groups of a CylinderGeometry: 0 is the rim, 1 the top cap (head), 2 the bottom cap (tail).
// The rim keeps the body material. Both caps get the carving.
export function carvedCoin(body: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial[] {
  const { colour, relief } = carvingMaps();
  const face = body.clone();
  face.map = colour;
  face.emissiveMap = colour;
  face.bumpMap = relief;
  face.bumpScale = BUMP;
  return [body, face, face];
}
