// Hand-drawn primitives: every line wobbles a little, and the wobble is seeded so a shape can "boil"
// (redraw slightly differently a few times a second) the way a flip-book drawing does.

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const INK = '#2a211c';
export const PAPER = '#f1e6cc';
export const FONT = "'Comic Relief', 'Comic Sans MS', 'Chalkboard SE', cursive";

export function jit(r: Rng, a: number): number {
  return (r() * 2 - 1) * a;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Pt = readonly [number, number];

/** A pencil line: drawn twice, each pass slightly bowed and offset. */
export function sLine(
  ctx: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: Rng,
  rough = 1.4,
  passes = 2,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let p = 0; p < passes; p++) {
    const bow = jit(r, Math.min(len * 0.025, 3.5)) * rough;
    const mx = (x1 + x2) / 2 + nx * bow;
    const my = (y1 + y2) / 2 + ny * bow;
    ctx.beginPath();
    ctx.moveTo(x1 + jit(r, rough), y1 + jit(r, rough));
    ctx.quadraticCurveTo(mx, my, x2 + jit(r, rough), y2 + jit(r, rough));
    ctx.stroke();
  }
}

export function sPoly(ctx: Ctx, pts: readonly Pt[], r: Rng, closed = true, rough = 1.4, passes = 2): void {
  const n = pts.length;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    sLine(ctx, a[0], a[1], b[0], b[1], r, rough, passes);
  }
}

/** Path of a slightly lumpy closed shape through the given points (for fills and clips). */
export function polyPath(ctx: Ctx, pts: readonly Pt[], r: Rng, wobble = 1.5): void {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = p[0] + jit(r, wobble);
    const y = p[1] + jit(r, wobble);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

/** Path of a lumpy ellipse, for fills and clips. */
export function blobPath(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, r: Rng, wobble = 0.05): void {
  const n = 14;
  const a0 = r() * Math.PI * 2;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    const k = 1 + jit(r, wobble);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const first = pts[0]!;
  const last = pts[n - 1]!;
  ctx.beginPath();
  ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

/** An ellipse outline that overshoots where it closes, like a quick hand-drawn circle. */
export function sEllipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, r: Rng, rough = 1, passes = 2): void {
  for (let p = 0; p < passes; p++) {
    const a0 = r() * Math.PI * 2;
    const over = 0.2 + r() * 0.35;
    const n = 22;
    const ox = jit(r, rough * 0.8);
    const oy = jit(r, rough * 0.8);
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((Math.PI * 2 + over) * i) / n;
      const k = 1 + jit(r, 0.03) * rough;
      const x = cx + ox + Math.cos(a) * rx * k;
      const y = cy + oy + Math.sin(a) * ry * k;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Pencil hatching across a box; clip to a shape first. Uses the current strokeStyle and lineWidth. */
export function hatch(ctx: Ctx, x: number, y: number, w: number, h: number, r: Rng, gap: number, angle: number, wobble = 1.5): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const d = Math.hypot(w, h) / 2 + 4;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  ctx.beginPath();
  for (let o = -d; o <= d; o += gap) {
    const ox = cx + nx * o;
    const oy = cy + ny * o;
    const l1 = d * (0.8 + r() * 0.2);
    const l2 = d * (0.8 + r() * 0.2);
    ctx.moveTo(ox - ux * l1 + jit(r, wobble), oy - uy * l1 + jit(r, wobble));
    ctx.lineTo(ox + ux * l2 + jit(r, wobble), oy + uy * l2 + jit(r, wobble));
  }
  ctx.stroke();
}

/** Fill a path with a flat colour, then pencil hatching in a darker one, clipped to the path. */
export function crayonFill(
  ctx: Ctx,
  path: () => void,
  box: readonly [number, number, number, number],
  fill: string,
  shade: string,
  r: Rng,
  gap = 6,
  angle = -0.9,
  shadeWidth = 1.4,
): void {
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  path();
  ctx.clip();
  ctx.strokeStyle = shade;
  ctx.lineWidth = shadeWidth;
  ctx.globalAlpha *= 0.55;
  hatch(ctx, box[0], box[1], box[2], box[3], r, gap, angle);
  ctx.restore();
}

export function starPoints(cx: number, cy: number, outer: number, inner: number, rot = 0): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? outer : inner;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}
