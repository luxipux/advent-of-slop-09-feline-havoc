// Draws the room in pencil and crayon. The background and the tree are drawn three times with
// different wobble and cycled, so even still things "boil" like a flip-book.

import {
  FONT,
  INK,
  PAPER,
  blobPath,
  crayonFill,
  hatch,
  jit,
  mulberry32,
  polyPath,
  sEllipse,
  sLine,
  sPoly,
  starPoints,
  type Pt,
  type Rng,
} from './sketch';
import { CAT_R, type Layout, type Ornament, type World } from './world';

type Ctx = CanvasRenderingContext2D;

const VARIANTS = 3;
const ORANGE = '#e3893b';
const STRIPE = '#a95a20';
const BELLY = '#f7dcb4';
const PINK = '#e98a8a';
const GREEN = '#3f8040';
const GREEN_SHADE = '#22502a';

export interface View {
  s: number;
  ox: number;
  oy: number;
  dpr: number;
  cssW: number;
  cssH: number;
}

export interface Scene {
  headlight: number | null;
  door: number;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export class Renderer {
  private bg: HTMLCanvasElement[] = [];
  private tree: HTMLCanvasElement[] = [];
  private key = '';
  private treeOx = 0;
  private treeOy = 0;
  private treeW = 0;
  private treeH = 0;

  prepare(w: World, k: number): void {
    const L = w.L;
    const key = `${L.W}|${L.H}|${k}`;
    if (key === this.key) return;
    this.key = key;
    this.bg = [];
    this.tree = [];
    for (let i = 0; i < VARIANTS; i++) {
      const c = canvas(L.W * k, L.H * k);
      const ctx = c.getContext('2d')!;
      ctx.scale(k, k);
      drawBackground(ctx, L, mulberry32(1000 + i * 77));
      this.bg.push(c);
    }
    this.treeOx = L.base + 60;
    this.treeOy = L.treeH + 50;
    this.treeW = 2 * L.base + 120;
    this.treeH = L.treeH + 50 + L.potH + 20;
    for (let i = 0; i < VARIANTS; i++) {
      const c = canvas(this.treeW * k, this.treeH * k);
      const ctx = c.getContext('2d')!;
      ctx.scale(k, k);
      ctx.translate(this.treeOx, this.treeOy);
      drawTree(ctx, w, mulberry32(500 + i * 31));
      this.tree.push(c);
    }
  }

  draw(ctx: Ctx, w: World, v: View, scene: Scene, time: number): void {
    const L = w.L;
    const boil = Math.floor(time * 8);
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, v.cssW, v.cssH);
    const sx = w.shake > 0 ? jit(Math.random, w.shake) : 0;
    const sy = w.shake > 0 ? jit(Math.random, w.shake) : 0;
    ctx.setTransform(v.dpr * v.s, 0, 0, v.dpr * v.s, v.dpr * (v.ox + sx * v.s), v.dpr * (v.oy + sy * v.s));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const bg = this.bg[boil % VARIANTS];
    if (bg) ctx.drawImage(bg, 0, 0, L.W, L.H);

    if (scene.headlight !== null) drawHeadlight(ctx, L, scene.headlight);
    drawDoor(ctx, L, scene.door, mulberry32(boil * 13 + 3));

    // Shards that slid under/behind the tree first.
    const tree = this.tree[boil % VARIANTS];
    if (tree) {
      ctx.save();
      ctx.translate(L.pivotX, L.pivotY - w.lift);
      ctx.rotate(w.theta);
      ctx.drawImage(tree, -this.treeOx, -this.treeOy, this.treeW, this.treeH);
      ctx.restore();
    }

    drawLights(ctx, w, mulberry32(boil * 7 + 1), time);
    for (const o of w.ornaments) if (o.alive && o.attached) drawOrnament(ctx, w, o, boil);
    drawStar(ctx, w, boil, time);
    for (const o of w.ornaments) if (o.alive && !o.attached) drawOrnament(ctx, w, o, boil);
    drawShards(ctx, w);
    drawCat(ctx, w, boil, time);
    drawFloaters(ctx, w);
  }
}

// ---- background ---------------------------------------------------------------------------------

function drawBackground(ctx: Ctx, L: Layout, r: Rng): void {
  const { W, H } = L;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Wall.
  ctx.fillStyle = '#efe2c4';
  ctx.fillRect(0, 0, W, L.wallBase);
  ctx.fillStyle = 'rgba(90,60,30,0.07)';
  const grains = Math.floor((W * H) / 350);
  for (let i = 0; i < grains; i++) ctx.fillRect(r() * W, r() * H, 1.3, 1.3);
  // Wallpaper stripes and little doodled sprigs.
  ctx.strokeStyle = 'rgba(176,72,60,0.16)';
  ctx.lineWidth = 3;
  for (let x = 34; x < W; x += 74) sLine(ctx, x, -5, x + jit(r, 3), L.wallBase - 20, r, 2, 1);
  ctx.strokeStyle = 'rgba(60,110,70,0.22)';
  ctx.lineWidth = 1.6;
  for (let x = 71; x < W; x += 148) {
    for (let y = 70; y < L.wallBase - 60; y += 120) {
      const yy = y + ((x / 148) % 2) * 60;
      sLine(ctx, x - 7, yy + 6, x, yy - 4, r, 0.8, 1);
      sLine(ctx, x + 7, yy + 6, x, yy - 4, r, 0.8, 1);
      ctx.fillStyle = 'rgba(184,35,47,0.3)';
      ctx.beginPath();
      ctx.arc(x, yy - 6, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawWindow(ctx, L, r);
  if (W > 1150) drawPicture(ctx, Math.min(W - 230, L.pivotX + L.base + 140), 150, r);

  // Skirting board.
  ctx.fillStyle = '#f7f0df';
  ctx.fillRect(0, L.wallBase - 22, W, 22);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sLine(ctx, -5, L.wallBase - 22, W + 5, L.wallBase - 22, r, 1.5);
  // Floor.
  crayonFill(
    ctx,
    () => {
      ctx.beginPath();
      ctx.rect(0, L.wallBase, W, H - L.wallBase);
    },
    [0, L.wallBase, W, H - L.wallBase],
    '#cf9f6a',
    '#8f6236',
    r,
    7,
    -0.12,
  );
  ctx.strokeStyle = 'rgba(80,50,25,0.55)';
  ctx.lineWidth = 1.6;
  for (let y = L.wallBase + 26; y < H; y += 30) sLine(ctx, -5, y, W + 5, y + jit(r, 2), r, 1.5, 1);
  for (let y = L.wallBase; y < H; y += 30) {
    for (let x = (y / 30) % 2 ? 60 : 160; x < W; x += 230) sLine(ctx, x, y + 2, x + 2, y + 26, r, 0.8, 1);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  sLine(ctx, -5, L.wallBase, W + 5, L.wallBase, r, 1.5);

  // Rug under the tree.
  const rugW = L.base * 1.5;
  const rugPath = (): void => blobPath(ctx, L.pivotX, L.floorY + 8, rugW, 20, mulberry32(42), 0.02);
  crayonFill(ctx, rugPath, [L.pivotX - rugW, L.floorY - 14, rugW * 2, 44], '#b8323b', '#7a1c22', r, 5, 0.3);
  ctx.strokeStyle = '#f2e3c0';
  ctx.lineWidth = 2.5;
  sEllipse(ctx, L.pivotX, L.floorY + 8, rugW * 0.8, 12, r, 0.6, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sEllipse(ctx, L.pivotX, L.floorY + 8, rugW, 20, r, 0.6, 2);

  // Presents.
  drawPresent(ctx, L.pivotX - L.base * 0.55 - 70, L.floorY + 2, 70, 56, '#2f6db5', '#e2ab2f', r);
  drawPresent(ctx, L.pivotX + L.base * 0.3, L.floorY + 4, 56, 72, '#c8323c', '#f6f1e4', r);
  drawPresent(ctx, L.pivotX + L.base * 0.3 + 62, L.floorY + 6, 42, 36, '#2f9a8a', '#c8323c', r);
}

function drawWindow(ctx: Ctx, L: Layout, r: Rng): void {
  const { winX: x, winY: y, winW: w, winH: h } = L;
  // Curtains.
  for (const side of [-1, 1]) {
    const cx = side < 0 ? x - 18 : x + w + 18;
    const pts: Pt[] = [
      [cx - 22, y - 26],
      [cx + 22, y - 26],
      [cx + 16 + side * 6, y + h + 40],
      [cx - 16 + side * 6, y + h + 40],
    ];
    const seed = 900 + side;
    crayonFill(ctx, () => polyPath(ctx, pts, mulberry32(seed)), [cx - 30, y - 30, 60, h + 80], '#b8323b', '#7a1c22', r, 5, 1.3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    sPoly(ctx, pts, r);
    ctx.strokeStyle = 'rgba(42,33,28,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) sLine(ctx, cx + i * 9, y - 20, cx + i * 9 + side * 4, y + h + 34, r, 1, 1);
  }
  // Night sky.
  crayonFill(
    ctx,
    () => {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
    },
    [x, y, w, h],
    '#24345a',
    '#121c36',
    r,
    4,
    -0.6,
  );
  ctx.fillStyle = '#f6efc9';
  ctx.beginPath();
  ctx.arc(x + w * 0.72, y + h * 0.28, w * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#24345a';
  ctx.beginPath();
  ctx.arc(x + w * 0.75, y + h * 0.25, w * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f6efc9';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    const sx = x + 10 + r() * (w - 20);
    const sy = y + 10 + r() * (h - 20);
    sLine(ctx, sx - 3, sy, sx + 3, sy, r, 0.4, 1);
    sLine(ctx, sx, sy - 3, sx, sy + 3, r, 0.4, 1);
  }
  // Snow on the sill outside.
  ctx.fillStyle = '#ffffff';
  blobPath(ctx, x + w / 2, y + h - 4, w / 2 - 4, 7, r, 0.08);
  ctx.fill();
  // Frame.
  ctx.strokeStyle = '#f7f0df';
  ctx.lineWidth = 9;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 6;
  sLine(ctx, x + w / 2, y, x + w / 2, y + h, r, 0.8, 1);
  sLine(ctx, x, y + h / 2, x + w, y + h / 2, r, 0.8, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sPoly(ctx, [
    [x - 5, y - 5],
    [x + w + 5, y - 5],
    [x + w + 5, y + h + 5],
    [x - 5, y + h + 5],
  ], r);
  sPoly(ctx, [
    [x + 4, y + 4],
    [x + w - 4, y + 4],
    [x + w - 4, y + h - 4],
    [x + 4, y + h - 4],
  ], r, true, 1, 1);
  // Sill.
  ctx.fillStyle = '#f7f0df';
  ctx.fillRect(x - 16, y + h + 5, w + 32, 12);
  ctx.strokeStyle = INK;
  sPoly(ctx, [
    [x - 16, y + h + 5],
    [x + w + 16, y + h + 5],
    [x + w + 16, y + h + 17],
    [x - 16, y + h + 17],
  ], r);
}

function drawPicture(ctx: Ctx, x: number, y: number, r: Rng): void {
  const w = 150;
  const h = 110;
  ctx.fillStyle = '#fbf6ea';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 8;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sPoly(ctx, [
    [x - 5, y - 5],
    [x + w + 5, y - 5],
    [x + w + 5, y + h + 5],
    [x - 5, y + h + 5],
  ], r);
  // A fish, obviously.
  const fx = x + w / 2 - 8;
  const fy = y + h / 2;
  crayonFill(ctx, () => blobPath(ctx, fx, fy, 34, 18, mulberry32(77), 0.03), [fx - 40, fy - 22, 80, 44], '#6bb7d6', '#2f6db5', r, 4);
  ctx.strokeStyle = INK;
  sEllipse(ctx, fx, fy, 34, 18, r, 0.6);
  sPoly(ctx, [
    [fx + 30, fy],
    [fx + 56, fy - 16],
    [fx + 56, fy + 16],
  ], r);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(fx - 18, fy - 4, 3, 0, Math.PI * 2);
  ctx.fill();
  sLine(ctx, x + w / 2, y - 6, x + w / 2 - 30, y - 30, r, 0.6, 1);
  sLine(ctx, x + w / 2, y - 6, x + w / 2 + 30, y - 30, r, 0.6, 1);
}

function drawPresent(ctx: Ctx, x: number, bottom: number, w: number, h: number, color: string, ribbon: string, r: Rng): void {
  const y = bottom - h;
  const pts: Pt[] = [
    [x, y],
    [x + w, y],
    [x + w, bottom],
    [x, bottom],
  ];
  const seed = Math.floor(x * 7 + h);
  crayonFill(ctx, () => polyPath(ctx, pts, mulberry32(seed), 1), [x, y, w, h], color, 'rgba(0,0,0,0.6)', r, 5);
  ctx.fillStyle = ribbon;
  ctx.fillRect(x + w / 2 - 5, y, 10, h);
  ctx.fillRect(x, y + h * 0.4, w, 9);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sPoly(ctx, pts, r);
  ctx.lineWidth = 1.3;
  sLine(ctx, x + w / 2 - 5, y, x + w / 2 - 5, bottom, r, 0.6, 1);
  sLine(ctx, x + w / 2 + 5, y, x + w / 2 + 5, bottom, r, 0.6, 1);
  // Bow.
  ctx.fillStyle = ribbon;
  for (const side of [-1, 1]) {
    blobPath(ctx, x + w / 2 + side * 11, y - 7, 11, 7, r, 0.08);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    sEllipse(ctx, x + w / 2 + side * 11, y - 7, 11, 7, r, 0.6, 1);
  }
}

// ---- the tree (drawn once per wobble variant, in its own coordinates: y up is negative) ---------

function drawTree(ctx: Ctx, w: World, r: Rng): void {
  const L = w.L;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Pot.
  const pot: Pt[] = [
    [-L.potTop, 0],
    [L.potTop, 0],
    [L.potBottom, L.potH],
    [-L.potBottom, L.potH],
  ];
  crayonFill(ctx, () => polyPath(ctx, pot, mulberry32(11), 1), [-L.potTop, 0, L.potTop * 2, L.potH], '#b8322f', '#6e1a18', r, 5);
  ctx.fillStyle = '#e2ab2f';
  ctx.fillRect(-L.potTop + 2, 8, L.potTop * 2 - 4, 7);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  sPoly(ctx, pot, r);
  // Trunk.
  const trunk: Pt[] = [
    [-13, 2],
    [13, 2],
    [11, -L.trunkH - 24],
    [-11, -L.trunkH - 24],
  ];
  crayonFill(ctx, () => polyPath(ctx, trunk, mulberry32(12), 1), [-14, -L.trunkH - 24, 28, L.trunkH + 26], '#7a4b2a', '#3d2513', r, 4, 1.2);
  ctx.strokeStyle = INK;
  sPoly(ctx, trunk, r);

  const span = L.treeH - L.trunkH;
  const bottoms = [0, 0.24, 0.45, 0.64];
  const tops = [0.47, 0.66, 0.84, 1];
  for (let k = 0; k < 4; k++) {
    const yb = L.trunkH + span * bottoms[k]!;
    const yt = L.trunkH + span * tops[k]!;
    const hwB = (k === 0 ? L.base : w.halfAt(yb)) * 1.06 + 6;
    const hwT = k < 3 ? w.halfAt(yt) * 0.35 : 0;
    const pts: Pt[] = [];
    if (hwT > 0) {
      pts.push([-hwT, -yt]);
      pts.push([hwT, -yt]);
    } else {
      pts.push([0, -yt - 6]);
    }
    const n = Math.max(4, Math.round(hwB / 24) * 2);
    for (let i = 0; i <= n; i++) {
      const x = hwB - (2 * hwB * i) / n;
      pts.push([x, -yb + (i % 2 === 0 ? 12 : -5)]);
    }
    const seed = 30 + k;
    crayonFill(
      ctx,
      () => polyPath(ctx, pts, mulberry32(seed), 1.2),
      [-hwB, -yt - 8, hwB * 2, yt - yb + 24],
      GREEN,
      GREEN_SHADE,
      r,
      5.5,
      -0.95,
      1.6,
    );
    // Lighter cross-hatching on the lit side.
    ctx.save();
    polyPath(ctx, pts, mulberry32(seed), 1.2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(160,210,120,0.45)';
    ctx.lineWidth = 1.4;
    hatch(ctx, -hwB, -yt - 8, hwB, yt - yb + 24, r, 9, 0.7);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    sPoly(ctx, pts, r);
    // Needle ticks.
    ctx.strokeStyle = GREEN_SHADE;
    ctx.lineWidth = 1.5;
    const ticks = Math.round(hwB / 7);
    for (let i = 0; i < ticks; i++) {
      const ty = yb + 12 + r() * (yt - yb - 20);
      const hw = w.halfAt(ty) * 0.85;
      const tx = (r() * 2 - 1) * hw;
      sLine(ctx, tx - 5, -ty + 4, tx, -ty - 2, r, 0.5, 1);
      sLine(ctx, tx + 5, -ty + 4, tx, -ty - 2, r, 0.5, 1);
    }
  }

  // Tinsel garland.
  const tin: Pt[] = [];
  for (let lx = -L.base; lx <= L.base; lx += 5) {
    const ly = w.tinselAt(lx);
    if (Math.abs(lx) < w.halfAt(ly) * 0.97) tin.push([lx, -ly + Math.sin(lx * 0.22) * 3.5]);
  }
  if (tin.length > 1) {
    for (const [col, lw, off] of [
      ['#7d8a96', 7, 1],
      ['#c9d3dc', 4, 0],
      ['#ffffff', 1.5, -1.5],
    ] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      tin.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p[0], p[1] + off);
        else ctx.lineTo(p[0] + jit(r, 0.6), p[1] + off + jit(r, 0.8));
      });
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    for (let i = 3; i < tin.length; i += 7) {
      const p = tin[i]!;
      sLine(ctx, p[0] - 4, p[1] - 6, p[0] + 4, p[1] - 6, r, 0.3, 1);
      sLine(ctx, p[0], p[1] - 10, p[0], p[1] - 2, r, 0.3, 1);
    }
  }
}

// ---- live things -----------------------------------------------------------------------------

function drawHeadlight(ctx: Ctx, L: Layout, p: number): void {
  const cx = L.winX - 300 + (L.W + 500) * p;
  const a = Math.sin(Math.PI * p) * 0.26;
  ctx.save();
  ctx.fillStyle = `rgba(255,232,140,${a})`;
  ctx.beginPath();
  ctx.moveTo(cx - 70, 0);
  ctx.lineTo(cx + 80, 0);
  ctx.lineTo(cx + 200, L.wallBase);
  ctx.lineTo(cx + 10, L.wallBase);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDoor(ctx: Ctx, L: Layout, open: number, r: Rng): void {
  const x = L.doorX;
  const w = L.doorW;
  const y = L.wallBase - L.doorH;
  const b = L.wallBase;
  if (open > 0) {
    // Warm hallway light spilling over the floor.
    ctx.fillStyle = `rgba(255,224,130,${0.4 * open})`;
    ctx.beginPath();
    ctx.moveTo(x, b);
    ctx.lineTo(x + w, b);
    ctx.lineTo(x + w + 320 * open, L.H);
    ctx.lineTo(x - 20, L.H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x, y, w, b - y);
    if (open > 0.5) {
      // The humans: legs and a shopping bag, cut off by the doorframe.
      ctx.globalAlpha = Math.min(1, (open - 0.5) * 2.5);
      ctx.fillStyle = '#3a3330';
      const lx = x + w * 0.45;
      ctx.fillRect(lx - 16, y + 20, 34, b - y - 70);
      ctx.fillRect(lx - 16, b - 60, 13, 58);
      ctx.fillRect(lx + 5, b - 60, 13, 58);
      ctx.fillStyle = '#c8323c';
      ctx.fillRect(lx + 20, b - 110, 26, 34);
      ctx.globalAlpha = 1;
    }
  }
  // Door panel, swinging open on its left hinge.
  const pw = w * (1 - open * 0.82);
  if (pw > 2) {
    const pts: Pt[] = [
      [x, y],
      [x + pw, y + open * 12],
      [x + pw, b - open * 4],
      [x, b],
    ];
    crayonFill(ctx, () => polyPath(ctx, pts, mulberry32(5), 0.8), [x, y, pw, b - y], '#9a6a3d', '#5a3a1c', r, 6, 1.4);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    sPoly(ctx, pts, r);
    if (open < 0.3) {
      ctx.strokeStyle = 'rgba(42,33,28,0.6)';
      ctx.lineWidth = 1.6;
      sPoly(ctx, [
        [x + 14, y + 16],
        [x + pw - 14, y + 16],
        [x + pw - 14, y + (b - y) * 0.45],
        [x + 14, y + (b - y) * 0.45],
      ], r, true, 1, 1);
      sPoly(ctx, [
        [x + 14, y + (b - y) * 0.52],
        [x + pw - 14, y + (b - y) * 0.52],
        [x + pw - 14, b - 16],
        [x + 14, b - 16],
      ], r, true, 1, 1);
      ctx.fillStyle = '#e2ab2f';
      ctx.beginPath();
      ctx.arc(x + pw - 12, y + (b - y) * 0.5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      sEllipse(ctx, x + pw - 12, y + (b - y) * 0.5, 5, 5, r, 0.5, 1);
    }
  }
  // Frame.
  ctx.strokeStyle = '#f7f0df';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x - 4, b);
  ctx.lineTo(x - 4, y - 4);
  ctx.lineTo(x + w + 4, y - 4);
  ctx.lineTo(x + w + 4, b);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sPoly(ctx, [
    [x - 9, b],
    [x - 9, y - 9],
    [x + w + 9, y - 9],
    [x + w + 9, b],
  ], r, false);
}

function drawLights(ctx: Ctx, w: World, r: Rng, time: number): void {
  const bulbs = w.bulbs;
  if (bulbs.length === 0) return;
  ctx.strokeStyle = '#1d3a21';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  bulbs.forEach((b, i) => {
    if (i === 0) ctx.moveTo(b.x, b.y);
    else ctx.lineTo(b.x + jit(r, 0.6), b.y + jit(r, 0.6));
  });
  ctx.stroke();
  const tick = Math.floor(time * 2.5);
  bulbs.forEach((b, i) => {
    const on = w.lightsOn && (i + tick) % 3 !== 0;
    if (on) {
      const g = ctx.createRadialGradient(b.x, b.y + 5, 1, b.x, b.y + 5, 22);
      g.addColorStop(0, b.color + 'aa');
      g.addColorStop(1, b.color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - 22, b.y - 17, 44, 44);
    }
    ctx.fillStyle = '#26402a';
    ctx.fillRect(b.x - 2.5, b.y - 2, 5, 4);
    ctx.fillStyle = on ? b.color : w.lightsOn ? b.color + 'aa' : '#b9b3a2';
    blobPath(ctx, b.x, b.y + 6, 4.2, 6.2, r, 0.05);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  });
}

function drawOrnament(ctx: Ctx, w: World, o: Ornament, boil: number): void {
  const r = mulberry32(o.id * 1009 + boil);
  let rot = o.angle;
  if (o.attached) {
    const [ax, ay] = w.toWorld(o.lx, o.ly);
    const ux = ax - o.x;
    const uy = ay - o.y;
    rot = Math.atan2(ux, -uy);
    const d = Math.hypot(ux, uy) || 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    sLine(ctx, ax, ay, o.x + (ux / d) * (o.r + 6), o.y + (uy / d) * (o.r + 6), r, 0.5, 1);
  }
  const R = o.r;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(rot);
  const seed = o.id * 31 + boil;
  const path = (): void => blobPath(ctx, 0, 0, R, R, mulberry32(seed), 0.04);
  crayonFill(ctx, path, [-R, -R, R * 2, R * 2], o.color, 'rgba(20,10,10,0.55)', r, 4, -0.8, 1.2);
  if (o.kind === 'plastic') {
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = 'rgba(246,236,214,0.9)';
    ctx.fillRect(-R - 2, -R * 0.42 + jit(r, 0.6), R * 2 + 4, R * 0.22);
    ctx.fillRect(-R - 2, R * 0.16 + jit(r, 0.6), R * 2 + 4, R * 0.22);
    ctx.restore();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.62, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-R * 0.18, -R * 0.62, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  sEllipse(ctx, 0, 0, R, R, r, 0.9, 2);
  // Cap.
  ctx.fillStyle = '#cdb67c';
  ctx.fillRect(-R * 0.3, -R - 6, R * 0.6, 8);
  ctx.lineWidth = 1.4;
  sPoly(ctx, [
    [-R * 0.3, -R - 6],
    [R * 0.3, -R - 6],
    [R * 0.3, -R + 2],
    [-R * 0.3, -R + 2],
  ], r, true, 0.5, 1);
  ctx.restore();
}

function drawStar(ctx: Ctx, w: World, boil: number, time: number): void {
  const s = w.star;
  const r = mulberry32(4242 + boil);
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.attached && w.lightsOn) {
    const glow = 0.35 + 0.15 * Math.sin(time * 3);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 60);
    g.addColorStop(0, `rgba(255,220,90,${glow})`);
    g.addColorStop(1, 'rgba(255,220,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-60, -60, 120, 120);
  }
  ctx.rotate(s.a);
  const pts = starPoints(0, 0, 27, 12);
  const seed = 777 + boil;
  crayonFill(ctx, () => polyPath(ctx, pts, mulberry32(seed), 0.8), [-28, -28, 56, 56], '#f4c430', '#c47f0e', r, 4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  sPoly(ctx, pts, r, true, 0.9);
  if (s.scored) {
    // Cracked heirloom.
    ctx.lineWidth = 1.5;
    sPoly(ctx, [
      [-4, -18],
      [2, -6],
      [-3, 2],
      [5, 12],
    ], r, false, 0.4, 1);
  }
  ctx.restore();
}

function drawShards(ctx: Ctx, w: World): void {
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = INK;
  for (const s of w.shards) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(-s.s, -s.s * 0.4);
    ctx.lineTo(s.s * 0.9, -s.s * 0.6);
    ctx.lineTo(s.s * 0.2, s.s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// ---- the cat ---------------------------------------------------------------------------------

function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r: Rng, width = 9): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 3.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 + jit(r, 0.6), y2 + jit(r, 0.6));
  ctx.stroke();
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.fillStyle = BELLY;
  blobPath(ctx, x2, y2, 6, 4.2, r, 0.06);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function tail(ctx: Ctx, pts: readonly Pt[]): void {
  const [a, b, c, d] = pts as [Pt, Pt, Pt, Pt];
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12.5;
  ctx.stroke();
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 8.5;
  ctx.stroke();
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 8.5;
  ctx.setLineDash([4, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
}

type Eyes = 'open' | 'wide' | 'closed' | 'blink' | 'dizzy';

function head(ctx: Ctx, hx: number, hy: number, r: Rng, eyes: Eyes, seed: number): void {
  const R = 19;
  // Ears.
  const ears: Pt[][] = [
    [
      [hx - 15, hy - 8],
      [hx - 11, hy - 31],
      [hx - 1, hy - 17],
    ],
    [
      [hx + 4, hy - 17],
      [hx + 14, hy - 32],
      [hx + 18, hy - 9],
    ],
  ];
  for (const e of ears) {
    ctx.fillStyle = ORANGE;
    polyPath(ctx, e, r, 0.6);
    ctx.fill();
    ctx.fillStyle = PINK;
    const cx = (e[0]![0] + e[1]![0] + e[2]![0]) / 3;
    const cy = (e[0]![1] + e[1]![1] + e[2]![1]) / 3;
    polyPath(ctx, e.map((p) => [cx + (p[0] - cx) * 0.5, cy + (p[1] - cy) * 0.5] as Pt), r, 0.3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    sPoly(ctx, e, r, false, 0.6, 1);
  }
  crayonFill(ctx, () => blobPath(ctx, hx, hy, R, R * 0.92, mulberry32(seed), 0.04), [hx - R, hy - R, R * 2, R * 2], ORANGE, STRIPE, r, 4.5);
  ctx.fillStyle = BELLY;
  blobPath(ctx, hx + 7, hy + 7, 9, 7, r, 0.06);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  sEllipse(ctx, hx, hy, R, R * 0.92, r, 0.8, 2);
  // Forehead stripes.
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 2.6;
  for (let i = -1; i <= 1; i++) sLine(ctx, hx + i * 5, hy - 16, hx + i * 4, hy - 9, r, 0.4, 1);
  // Eyes.
  const ex = [hx - 2, hx + 9];
  const ey = hy - 2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;
  for (const x of ex) {
    if (eyes === 'closed') {
      ctx.beginPath();
      ctx.arc(x, ey + 2, 3.5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (eyes === 'blink') {
      sLine(ctx, x - 3, ey, x + 3, ey, r, 0.3, 1);
    } else if (eyes === 'dizzy') {
      sLine(ctx, x - 3, ey - 3, x + 3, ey + 3, r, 0.3, 1);
      sLine(ctx, x - 3, ey + 3, x + 3, ey - 3, r, 0.3, 1);
    } else {
      const big = eyes === 'wide';
      ctx.fillStyle = big ? '#fff8dc' : INK;
      ctx.beginPath();
      ctx.ellipse(x, ey, big ? 4.6 : 2.7, big ? 5.2 : 3.7, 0, 0, Math.PI * 2);
      ctx.fill();
      if (big) {
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + 1, ey + 0.5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + 1.2, ey - 1.4, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Nose, mouth, whiskers.
  ctx.fillStyle = PINK;
  ctx.beginPath();
  ctx.moveTo(hx + 12, hy + 4);
  ctx.lineTo(hx + 18, hy + 4);
  ctx.lineTo(hx + 15, hy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(hx + 15, hy + 8);
  ctx.quadraticCurveTo(hx + 13, hy + 12, hx + 10, hy + 10);
  ctx.moveTo(hx + 15, hy + 8);
  ctx.quadraticCurveTo(hx + 17, hy + 12, hx + 20, hy + 10);
  ctx.stroke();
  ctx.lineWidth = 1;
  sLine(ctx, hx + 16, hy + 6, hx + 36, hy + 1, r, 0.6, 1);
  sLine(ctx, hx + 16, hy + 8, hx + 36, hy + 10, r, 0.6, 1);
  sLine(ctx, hx - 4, hy + 6, hx - 22, hy + 2, r, 0.6, 1);
  sLine(ctx, hx - 4, hy + 8, hx - 22, hy + 11, r, 0.6, 1);
}

function bodyStripes(ctx: Ctx, pts: readonly [number, number, number, number][], r: Rng): void {
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 3.2;
  for (const [a, b, c, d] of pts) sLine(ctx, a, b, c, d, r, 0.6, 1);
}

function drawSit(ctx: Ctx, r: Rng, time: number, caught: boolean, seed: number): void {
  const sway = Math.sin(time * 2.6) * 9;
  tail(ctx, [
    [-20, 22],
    [-54, 26],
    [-58 + sway * 0.3, -8],
    [-40 + sway, -28],
  ]);
  crayonFill(ctx, () => blobPath(ctx, -4, 4, 25, 26, mulberry32(seed), 0.04), [-30, -24, 52, 56], ORANGE, STRIPE, r, 5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  sEllipse(ctx, -4, 4, 25, 26, r, 0.8, 2);
  bodyStripes(ctx, [
    [-26, -2, -14, 2],
    [-27, 10, -15, 12],
    [-23, 20, -13, 20],
  ], r);
  ctx.fillStyle = BELLY;
  blobPath(ctx, 9, 10, 10, 15, r, 0.06);
  ctx.fill();
  limb(ctx, 5, 10, 6, 28, r, 8);
  limb(ctx, 15, 10, 17, 28, r, 8);
  head(ctx, 14, -26, r, caught ? 'closed' : time % 3.7 < 0.13 ? 'blink' : 'open', seed + 1);
  if (caught) {
    ctx.strokeStyle = '#e2ab2f';
    ctx.lineWidth = 3.2;
    sEllipse(ctx, 16, -64 + Math.sin(time * 2) * 2, 17, 5, r, 0.6, 2);
  }
}

function drawStretch(ctx: Ctx, r: Rng, time: number, cling: boolean, tangled: boolean, seed: number): void {
  const sway = Math.sin(time * 9) * 6;
  tail(ctx, [
    [-36, -2],
    [-58, -6],
    [-66, -26 + sway],
    [-86, -20 + sway],
  ]);
  if (cling) {
    limb(ctx, -20, 8, -30, 32, r);
    limb(ctx, -20, -8, -30, -30, r);
  } else {
    limb(ctx, -22, 8, -48, 22, r);
    limb(ctx, -14, 10, -36, 30, r);
  }
  crayonFill(ctx, () => blobPath(ctx, 0, 0, 40, 18, mulberry32(seed), 0.04), [-42, -20, 84, 40], ORANGE, STRIPE, r, 5);
  ctx.fillStyle = BELLY;
  blobPath(ctx, 4, 9, 22, 6, r, 0.06);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  sEllipse(ctx, 0, 0, 40, 18, r, 0.8, 2);
  bodyStripes(ctx, [
    [-22, -16, -18, -6],
    [-8, -18, -5, -7],
    [6, -18, 8, -8],
  ], r);
  if (cling) {
    limb(ctx, 24, 8, 32, 30, r);
    limb(ctx, 24, -8, 32, -30, r);
  } else {
    limb(ctx, 24, 6, 54, 8, r);
    limb(ctx, 20, 10, 48, 22, r);
  }
  head(ctx, 44, -8, r, tangled ? 'dizzy' : 'wide', seed + 1);
  if (tangled) {
    ctx.strokeStyle = '#aab6c2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 4 + time * 6;
      const x = -30 + i * 2;
      const y = Math.sin(a) * 18;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawCat(ctx: Ctx, w: World, boil: number, time: number): void {
  const c = w.cat;
  const L = w.L;
  const r = mulberry32(9999 + boil);
  const seed = 1234 + boil;
  // Shadow.
  const h = Math.max(0, L.floorY - (c.y + CAT_R));
  ctx.fillStyle = `rgba(60,40,20,${0.18 * Math.max(0.2, 1 - h / 500)})`;
  ctx.beginPath();
  ctx.ellipse(c.x, L.floorY + 2, 34 * Math.max(0.4, 1 - h / 700), 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(c.x, c.y);
  if (c.state === 'ground') {
    const sq = c.squash;
    ctx.translate(0, CAT_R);
    ctx.scale(c.facing * (1 + sq * 0.16), 1 - sq * 0.16);
    ctx.translate(0, -CAT_R);
    drawSit(ctx, r, time, c.caught, seed);
  } else if (c.state === 'air') {
    const ang = Math.max(-0.8, Math.min(0.8, Math.atan2(c.vy, Math.abs(c.vx) + 1) * 0.6));
    ctx.scale(c.facing, 1);
    ctx.rotate(ang);
    drawStretch(ctx, r, time, false, false, seed);
  } else {
    ctx.scale(c.facing, 1);
    ctx.rotate(-1.2 + Math.sin(time * 14) * (c.tangle > 0 ? 0.12 : 0));
    drawStretch(ctx, r, time, true, c.tangle > 0, seed);
  }
  ctx.restore();

  if (c.swatT > 0) {
    const k = c.swatT / 0.17;
    const ext = 30 + 34 * Math.sin(Math.PI * (1 - k));
    const sx = c.x + c.sdx * 18;
    const sy = c.y + c.sdy * 18 - 8;
    const px = c.x + c.sdx * (18 + ext);
    const py = c.y + c.sdy * (18 + ext) - 8;
    limb(ctx, sx, sy, px, py, r, 9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    const nx = -c.sdy;
    const ny = c.sdx;
    for (let i = -1; i <= 1; i++) {
      const bx = px + nx * i * 4;
      const by = py + ny * i * 4;
      sLine(ctx, bx, by, bx + c.sdx * 7, by + c.sdy * 7, r, 0.3, 1);
    }
    // Whoosh.
    ctx.strokeStyle = `rgba(42,33,28,${0.55 * k})`;
    ctx.lineWidth = 2;
    const a0 = Math.atan2(c.sdy, c.sdx);
    for (const rr of [48, 60]) {
      ctx.beginPath();
      ctx.arc(c.x, c.y - 8, rr, a0 - 0.7, a0 + 0.5);
      ctx.stroke();
    }
  }
}

function drawFloaters(ctx: Ctx, w: World): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of w.floaters) {
    const p = f.t / f.life;
    const pop = 1 + 0.45 * Math.max(0, 1 - f.t / 0.14);
    ctx.save();
    ctx.translate(f.x, f.y - f.t * 55);
    ctx.rotate(((f.text.length % 5) - 2) * 0.04);
    ctx.scale(pop, pop);
    ctx.globalAlpha = Math.max(0, 1 - p * p);
    ctx.font = `700 ${f.size}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = PAPER;
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
}
