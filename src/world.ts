// The living room, the tree, everything hanging on it, and the cat. All physics is hand-rolled:
// ornaments hang as Verlet pendulums, fall as circles, and the tree rocks as a damped spring that
// tips over for good once it leans too far.

import { mulberry32, type Rng } from './sketch';

export const G = 2200;
export const CAT_R = 30;
const TOPPLE = 0.4;
const SPRING = 7;
const DAMP = 0.9;
export const ROUND_SECONDS = 60;

export const PALETTE = ['#c8323c', '#2f6db5', '#d9a521', '#7d4bb0', '#2f9a8a', '#e0609a'];
const BULB_COLORS = ['#ffd34d', '#ff6b5b', '#6bd1ff', '#9cff7a', '#ff9de2'];

export type Kind = 'glass' | 'plastic';

export interface Ornament {
  id: number;
  kind: Kind;
  color: string;
  r: number;
  lx: number;
  ly: number;
  len: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  attached: boolean;
  alive: boolean;
  scored: boolean;
  angle: number;
}

export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  s: number;
  color: string;
  rest: boolean;
}

export interface Bulb {
  lx: number;
  ly: number;
  x: number;
  y: number;
  px: number;
  py: number;
  color: string;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  t: number;
  life: number;
  size: number;
  color: string;
}

export interface Star {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  attached: boolean;
  scored: boolean;
}

export type CatState = 'ground' | 'air' | 'cling';

export interface Cat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: CatState;
  facing: number;
  lx: number;
  ly: number;
  tangle: number;
  swatT: number;
  swatCd: number;
  sdx: number;
  sdy: number;
  airT: number;
  tx: number;
  ty: number;
  squash: number;
  caught: boolean;
}

export interface Layout {
  W: number;
  H: number;
  floorY: number;
  wallBase: number;
  pivotX: number;
  pivotY: number;
  treeH: number;
  trunkH: number;
  base: number;
  potH: number;
  potTop: number;
  potBottom: number;
  doorX: number;
  doorW: number;
  doorH: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
}

export type Sfx =
  | 'swat'
  | 'shatter'
  | 'bonk'
  | 'star'
  | 'lights'
  | 'timber'
  | 'creak'
  | 'land'
  | 'cling'
  | 'tangle'
  | 'wriggle'
  | 'pounce';

export type Item = 'glass' | 'plastic' | 'star' | 'lights' | 'tree';
export const VALUES: Record<Item, number> = { glass: 8, plastic: 3, star: 25, lights: 15, tree: 40 };

export function makeLayout(W: number, H: number): Layout {
  const floorY = H - Math.max(70, H * 0.085);
  const wallBase = floorY - 40;
  const potH = 46;
  const pivotY = floorY - potH;
  const narrow = W < 900;
  const pivotX = W * (narrow ? 0.6 : 0.6);
  const treeH = Math.min(640, (pivotY - 140) * 0.84);
  const trunkH = treeH * 0.08;
  const base = Math.max(120, Math.min(treeH * 0.37, W - pivotX - 22, pivotX - 150));
  const doorW = 96;
  const doorH = Math.min(300, wallBase - 160);
  const winW = Math.min(230, W * 0.24);
  const winH = winW * 0.95;
  const winX = Math.max(14 + doorW + 30, Math.min((14 + doorW + pivotX) / 2 - winW / 2, pivotX - base - winW - 40));
  return {
    W,
    H,
    floorY,
    wallBase,
    pivotX,
    pivotY,
    treeH,
    trunkH,
    base,
    potH,
    potTop: 44,
    potBottom: 34,
    doorX: 14,
    doorW,
    doorH,
    winX,
    winY: Math.max(110, wallBase - doorH - 10),
    winW,
    winH,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class World {
  L: Layout;
  rng: Rng;
  time = 0;
  theta = 0;
  omega = 0;
  lift = 0;
  toppling = false;
  toppled = false;
  toppleDir = 1;
  restAngle: number;
  creakCd = 0;
  loose = 0;
  stats = { swat: 0, body: 0, chain: 0, shed: 0 };
  ornaments: Ornament[] = [];
  shards: Shard[] = [];
  bulbs: Bulb[] = [];
  bulbRest: number[] = [];
  lightsOn = true;
  star: Star;
  floaters: Floater[] = [];
  cat: Cat;
  sfx: Sfx[] = [];
  shake = 0;
  scoring = false;
  inputOn = false;
  damage = 0;
  bonus = 0;
  counts: Record<Item, number> = { glass: 0, plastic: 0, star: 0, lights: 0, tree: 0 };
  combo = 0;
  comboShownAt = -9;
  bestCombo = 0;
  lastAward = -9;
  tinselA: number;
  tinselB = -0.12;
  private acc = 0;

  constructor(L: Layout, seed: number) {
    this.L = L;
    this.rng = mulberry32(seed);
    this.restAngle = Math.PI / 2 - 0.06;
    this.tinselA = L.trunkH + (L.treeH - L.trunkH) * 0.44;
    this.makeOrnaments();
    this.makeLights();
    const [sx, sy] = this.toWorld(0, L.treeH + 12);
    this.star = { x: sx, y: sy, vx: 0, vy: 0, a: 0, va: 0, attached: true, scored: false };
    this.cat = {
      x: Math.max(70, L.pivotX - L.base - 170),
      y: L.floorY - CAT_R,
      vx: 0,
      vy: 0,
      state: 'ground',
      facing: 1,
      lx: 0,
      ly: 0,
      tangle: 0,
      swatT: 0,
      swatCd: 0,
      sdx: 1,
      sdy: 0,
      airT: 0,
      tx: 0,
      ty: 0,
      squash: 0,
      caught: false,
    };
  }

  // ---- tree geometry -------------------------------------------------------------------------

  halfAt(ly: number): number {
    const L = this.L;
    if (ly < L.trunkH) return 16;
    if (ly > L.treeH) return 0;
    return L.base * Math.pow(1 - (ly - L.trunkH) / (L.treeH - L.trunkH), 0.92);
  }

  tinselAt(lx: number): number {
    return this.tinselA + this.tinselB * lx;
  }

  toWorld(lx: number, ly: number): [number, number] {
    const c = Math.cos(this.theta);
    const s = Math.sin(this.theta);
    const px = lx;
    const py = -ly;
    return [this.L.pivotX + px * c - py * s, this.L.pivotY - this.lift + px * s + py * c];
  }

  toLocal(x: number, y: number): [number, number] {
    const c = Math.cos(this.theta);
    const s = Math.sin(this.theta);
    const dx = x - this.L.pivotX;
    const dy = y - (this.L.pivotY - this.lift);
    return [dx * c + dy * s, -(-dx * s + dy * c)];
  }

  insideTree(lx: number, ly: number): boolean {
    return ly >= this.L.trunkH && ly <= this.L.treeH + 8 && Math.abs(lx) <= this.halfAt(ly) + 12;
  }

  private makeOrnaments(): void {
    const L = this.L;
    const r = this.rng;
    const rows: [number, number][] = [
      [0.07, 6],
      [0.235, 5],
      [0.4, 4],
      [0.56, 4],
      [0.71, 2],
      [0.83, 1],
    ];
    let id = 1;
    for (const [f, n] of rows) {
      const ly = L.trunkH + (L.treeH - L.trunkH) * f;
      const hw = this.halfAt(ly) * 0.84;
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const lx = -hw + 2 * hw * t + (r() * 2 - 1) * 6;
        const kind: Kind = r() < 0.6 ? 'glass' : 'plastic';
        const rad = kind === 'glass' ? 15 + r() * 5 : 13 + r() * 4;
        const len = 8 + r() * 14;
        const [ax, ay] = this.toWorld(lx, ly);
        const o: Ornament = {
          id: id++,
          kind,
          color: PALETTE[Math.floor(r() * PALETTE.length)]!,
          r: rad,
          lx,
          ly,
          len,
          x: ax,
          y: ay + len + rad,
          px: ax,
          py: ay + len + rad,
          vx: 0,
          vy: 0,
          attached: true,
          alive: true,
          scored: false,
          angle: 0,
        };
        this.ornaments.push(o);
      }
    }
  }

  private makeLights(): void {
    const L = this.L;
    const fs = [0.15, 0.33, 0.5, 0.66, 0.8];
    const ends = fs.map((f, i) => {
      const ly = L.trunkH + (L.treeH - L.trunkH) * f;
      const side = i % 2 === 0 ? -1 : 1;
      return [side * this.halfAt(ly) * 0.94, ly] as const;
    });
    let k = 0;
    for (let i = 0; i < ends.length - 1; i++) {
      const a = ends[i]!;
      const b = ends[i + 1]!;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(2, Math.round(len / 32));
      for (let j = i === 0 ? 0 : 1; j <= n; j++) {
        const t = j / n;
        const lx = a[0] + (b[0] - a[0]) * t;
        const ly = a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 16;
        const [x, y] = this.toWorld(lx, ly);
        this.bulbs.push({ lx, ly, x, y, px: x, py: y, color: BULB_COLORS[k++ % BULB_COLORS.length]! });
      }
    }
  }

  // ---- scoring -------------------------------------------------------------------------------

  award(item: Item, x: number, y: number): void {
    if (!this.scoring) return;
    const base = VALUES[item];
    if (this.time - this.lastAward < 1.0) this.combo++;
    else this.combo = 1;
    this.lastAward = this.time;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const mult = Math.min(2.5, 1 + 0.15 * (this.combo - 1));
    const value = Math.round(base * mult);
    this.counts[item]++;
    this.damage += value;
    this.bonus += value - base;
    this.float(x, y - 20, `+€${value}`, item === 'tree' ? 46 : item === 'star' || item === 'lights' ? 34 : 26, '#b8232f');
    if (this.combo >= 3 && this.time - this.comboShownAt > 0.5) {
      this.comboShownAt = this.time;
      this.float(x, y - 60, `combo ×${this.combo}!`, 30 + Math.min(this.combo, 8) * 2, '#2a211c');
    }
  }

  float(x: number, y: number, text: string, size: number, color: string, life = 1.3): void {
    this.floaters.push({ x, y, text, t: 0, life, size, color });
  }

  // ---- input ---------------------------------------------------------------------------------

  tap(tx: number, ty: number): void {
    if (!this.inputOn) return;
    const c = this.cat;
    if (c.state === 'cling' && c.tangle > 0) {
      c.tangle = Math.max(0, c.tangle - 0.22);
      this.sfx.push('wriggle');
      return;
    }
    if (c.state === 'air') {
      // Mid-air: swat towards the tap instead.
      const dx = tx - c.x;
      const dy = ty - c.y;
      const d = Math.hypot(dx, dy) || 1;
      if (c.swatCd <= 0) this.swat(dx / d, dy / d);
      return;
    }
    this.leap(tx, ty);
  }

  leap(tx: number, ty: number): void {
    const c = this.cat;
    const L = this.L;
    ty = clamp(ty, 50, L.floorY - CAT_R);
    tx = clamp(tx, 30, L.W - 30);
    const dx = tx - c.x;
    const dy = ty - c.y;
    const dist = Math.hypot(dx, dy);
    const t = clamp(dist / 1000, 0.3, 0.7);
    let vx = dx / t;
    let vy = dy / t - 0.5 * G * t;
    const sp = Math.hypot(vx, vy);
    const max = 2300;
    if (sp > max) {
      vx *= max / sp;
      vy *= max / sp;
    }
    if (c.state === 'cling') {
      const rx = c.x - L.pivotX;
      const ry = c.y - L.pivotY;
      this.omega -= ((rx * vy - ry * vx) * 0.35) / (L.treeH * 1000);
    }
    c.vx = vx;
    c.vy = vy;
    c.state = 'air';
    c.airT = 0;
    c.tx = tx;
    c.ty = ty;
    if (Math.abs(dx) > 4) c.facing = Math.sign(dx);
    this.sfx.push('pounce');
  }

  swat(dx: number, dy: number): void {
    const c = this.cat;
    c.swatT = 0.17;
    c.swatCd = 0.3;
    c.sdx = dx;
    c.sdy = dy;
    if (Math.abs(dx) > 0.2) c.facing = Math.sign(dx);
    this.sfx.push('swat');
    const hx = c.x + dx * 46;
    const hy = c.y + dy * 46 - 6;
    const R = 54;
    // One paw, one ornament: only the nearest thing in reach comes off.
    let best = Infinity;
    let hit: (() => void) | null = null;
    for (const o of this.ornaments) {
      if (!o.alive) continue;
      const d = Math.hypot(o.x - hx, o.y - hy);
      if (d > R + o.r) continue;
      if (!o.attached) {
        o.vx += dx * 500;
        o.vy += dy * 300 - 300;
      } else if (d < best) {
        best = d;
        hit = () => {
          this.stats.swat++;
          this.detach(o, dx * 520 + c.vx * 0.3 + (this.rng() - 0.5) * 220, dy * 300 - 260 - this.rng() * 200);
        };
      }
    }
    const s = this.star;
    if (s.attached) {
      const d = Math.hypot(s.x - hx, s.y - hy);
      if (d < R + 26 && d < best) {
        best = d;
        hit = () => {
          s.attached = false;
          s.vx = dx * 450 + (this.rng() - 0.5) * 100;
          s.vy = -300;
          s.va = (this.rng() - 0.5) * 14;
        };
      }
    }
    if (this.lightsOn) {
      for (const b of this.bulbs) {
        const d = Math.hypot(b.x - hx, b.y - hy);
        if (d < R && d + 12 < best) {
          best = d + 12;
          hit = () => this.unplug(dx * 300, -200);
        }
      }
    }
    if (hit) hit();
  }

  private detach(o: Ornament, vx: number, vy: number): void {
    const [ax, ay] = this.toWorld(o.lx, o.ly);
    o.angle = Math.atan2(ax - o.x, -(ay - o.y));
    o.attached = false;
    o.vx = vx;
    o.vy = vy;
  }

  private unplug(vx: number, vy: number): void {
    if (!this.lightsOn) return;
    this.lightsOn = false;
    this.bulbRest = [];
    for (let i = 1; i < this.bulbs.length; i++) {
      const a = this.bulbs[i - 1]!;
      const b = this.bulbs[i]!;
      this.bulbRest.push(Math.hypot(b.x - a.x, b.y - a.y));
    }
    const dt = 1 / 120;
    this.bulbs.forEach((b, i) => {
      b.px = b.x - vx * dt * (0.5 + this.rng() * 0.5);
      b.py = b.y - vy * dt * (0.5 + this.rng() * 0.5) + i * 0.02;
    });
    this.sfx.push('lights');
    const mid = this.bulbs[Math.floor(this.bulbs.length / 2)];
    this.award('lights', mid?.x ?? this.L.pivotX, mid?.y ?? this.L.pivotY - 200);
  }

  catchCat(): void {
    const c = this.cat;
    c.caught = true;
    this.inputOn = false;
    if (c.state === 'cling') {
      c.state = 'air';
      c.vx = 0;
      c.vy = -100;
      c.airT = 0;
    }
  }

  // ---- simulation ----------------------------------------------------------------------------

  step(frameDt: number): void {
    this.acc += Math.min(frameDt, 0.1);
    const dt = 1 / 120;
    while (this.acc >= dt) {
      this.acc -= dt;
      this.substep(dt);
    }
  }

  private substep(dt: number): void {
    this.time += dt;
    const L = this.L;
    const c = this.cat;
    this.shake = Math.max(0, this.shake - dt * 40);
    this.creakCd -= dt;

    // Tree.
    if (!this.toppled) {
      let alpha: number;
      if (this.toppling) {
        alpha = 7 * Math.sin(this.theta);
      } else {
        // Every hard landing works the pot a little looser, so the tree gets wobblier.
        alpha = -SPRING * (1 - this.loose) * this.theta - DAMP * this.omega;
        if (c.state === 'cling') alpha += (3 * (c.x - L.pivotX)) / L.treeH;
      }
      this.omega += alpha * dt;
      this.theta += this.omega * dt;
      if (!this.toppling && Math.abs(this.theta) > TOPPLE) {
        this.toppling = true;
        this.toppleDir = Math.sign(this.theta);
        this.float(L.pivotX, L.pivotY - L.treeH - 40, 'uh oh', 36, '#2a211c', 1.2);
      }
      if (this.toppling && Math.abs(this.theta) >= this.restAngle) {
        this.theta = this.toppleDir * this.restAngle;
        this.omega = 0;
        this.toppled = true;
        this.timber();
      }
      if (!this.toppling && Math.abs(this.theta) > 0.24 && this.creakCd <= 0) {
        this.creakCd = 1.1;
        this.sfx.push('creak');
        const [tx, ty] = this.toWorld(0, L.treeH * 0.7);
        this.float(tx + 40 * Math.sign(this.theta), ty, 'creeak…', 24, '#5a4a3c', 1.1);
      }
    }
    this.updateLift();

    this.updateCat(dt);

    // Shaking the tree hard sheds ornaments.
    const shed = Math.abs(this.omega) - 1.5;

    for (const o of this.ornaments) {
      if (!o.alive) continue;
      if (o.attached) {
        const [ax, ay] = this.toWorld(o.lx, o.ly);
        const vx = (o.x - o.px) * 0.993;
        const vy = (o.y - o.py) * 0.993;
        o.px = o.x;
        o.py = o.y;
        o.x += vx;
        o.y += vy + G * dt * dt;
        const dx = o.x - ax;
        const dy = o.y - ay;
        const d = Math.hypot(dx, dy) || 1;
        const rope = o.len + o.r;
        if (d > rope) {
          o.x = ax + (dx / d) * rope;
          o.y = ay + (dy / d) * rope;
        }
        // Cat body checks.
        const cd = Math.hypot(o.x - c.x, o.y - c.y);
        const minD = CAT_R * 0.85 + o.r;
        if (cd < minD && c.state === 'air') {
          const nx = (o.x - c.x) / (cd || 1);
          const ny = (o.y - c.y) / (cd || 1);
          const sp = Math.hypot(c.vx, c.vy);
          if (sp > 700) {
            this.stats.body++;
            this.detach(o, c.vx * 0.55 + nx * 220, c.vy * 0.4 + ny * 220 - 120);
          } else {
            o.x = c.x + nx * minD;
            o.y = c.y + ny * minD;
          }
        }
        if (shed > 0 && this.rng() < shed * 0.5 * dt) {
          this.stats.shed++;
          this.detach(o, (o.x - o.px) / dt + (this.rng() - 0.5) * 160, (o.y - o.py) / dt - 100);
        }
        continue;
      }
      // Free fall.
      o.vy += G * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < o.r) {
        o.x = o.r;
        o.vx = Math.abs(o.vx) * 0.5;
      } else if (o.x > L.W - o.r) {
        o.x = L.W - o.r;
        o.vx = -Math.abs(o.vx) * 0.5;
      }
      if (o.y > L.floorY - o.r) {
        o.y = L.floorY - o.r;
        if (o.kind === 'glass' && o.vy > 340) {
          this.shatter(o);
          continue;
        }
        if (!o.scored) {
          o.scored = true;
          if (o.kind === 'plastic') {
            this.award('plastic', o.x, o.y);
            this.sfx.push('bonk');
          } else {
            // A glass bauble set down gently still cracks, eventually.
            this.shatter(o);
            continue;
          }
        } else if (o.vy > 120) {
          this.sfx.push('bonk');
        }
        o.vy = Math.abs(o.vy) < 70 ? 0 : -o.vy * 0.5;
        o.vx *= 1 - 2.2 * dt;
      }
      o.angle += (o.vx / o.r) * dt;
      // Falling ornaments knock others loose on the way down: chain reactions.
      const sp2 = o.vx * o.vx + o.vy * o.vy;
      for (const p of this.ornaments) {
        if (p === o || !p.alive) continue;
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const rr = p.r + o.r;
        if (dx * dx + dy * dy >= rr * rr) continue;
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d;
        const ny = dy / d;
        if (p.attached) {
          // A falling bauble knocks a hanging one loose only sometimes; otherwise it just swings it
          // and glances off.
          if (sp2 > 650 * 650 && this.rng() < 0.45) {
            this.stats.chain++;
            this.detach(p, o.vx * 0.55 + nx * 120, o.vy * 0.35 + ny * 120);
            o.vx *= 0.75;
            o.vy *= 0.75;
          } else {
            p.x += nx * (rr - d);
            p.y += ny * (rr - d);
            const rel = o.vx * nx + o.vy * ny;
            if (rel > 0) {
              o.vx -= nx * rel * 1.4;
              o.vy -= ny * rel * 1.4;
            }
          }
          continue;
        }
        const overlap = rr - d;
        o.x -= nx * overlap * 0.5;
        o.y -= ny * overlap * 0.5;
        p.x += nx * overlap * 0.5;
        p.y += ny * overlap * 0.5;
        const rel = (p.vx - o.vx) * nx + (p.vy - o.vy) * ny;
        if (rel < 0) {
          const j = -rel * 0.75;
          o.vx -= nx * j;
          o.vy -= ny * j;
          p.vx += nx * j;
          p.vy += ny * j;
        }
      }
      // The cat bats loose ones around.
      const cd = Math.hypot(o.x - c.x, o.y - c.y);
      const minD = CAT_R * 0.85 + o.r;
      if (cd < minD) {
        const nx = (o.x - c.x) / (cd || 1);
        const ny = (o.y - c.y) / (cd || 1);
        o.x = c.x + nx * minD;
        o.y = c.y + ny * minD;
        const push = Math.max(220, Math.hypot(c.vx, c.vy) * 0.6);
        o.vx = nx * push;
        o.vy = Math.min(o.vy, ny * push - 160);
      }
    }

    this.updateStar(dt);
    this.updateLights(dt);
    this.updateShards(dt);

    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < f.life);
  }

  private updateLift(): void {
    const L = this.L;
    // Lowest point of the pot and the tip, so a tipping tree rocks on the edge of its pot.
    // A fallen tree's branches spill forward over the floor, which is drawn in depth.
    const pts: [number, number][] = [
      [-L.potBottom, -L.potH],
      [L.potBottom, -L.potH],
      [0, L.treeH],
    ];
    const c = Math.cos(this.theta);
    const s = Math.sin(this.theta);
    let maxY = -Infinity;
    for (const [lx, ly] of pts) {
      const y = L.pivotY + lx * s - ly * c;
      if (y > maxY) maxY = y;
    }
    this.lift = Math.max(0, maxY - L.floorY);
  }

  private timber(): void {
    const L = this.L;
    this.shake = 22;
    this.sfx.push('timber');
    for (const o of this.ornaments) {
      if (o.alive && o.attached) {
        this.detach(o, this.toppleDir * (100 + this.rng() * 300), -150 - this.rng() * 350);
      }
    }
    if (this.star.attached) {
      this.star.attached = false;
      this.star.vx = this.toppleDir * 500;
      this.star.vy = -250;
      this.star.va = this.toppleDir * 10;
    }
    this.unplug(this.toppleDir * 200, -150);
    const [x, y] = this.toWorld(0, L.treeH * 0.5);
    this.award('tree', x, y - 60);
    this.float(x, y - 130, 'TIMBER!', 64, '#b8232f', 1.8);
    const c = this.cat;
    if (c.state === 'cling') {
      c.state = 'air';
      c.vx = -this.toppleDir * 300;
      c.vy = -600;
      c.airT = 0;
    }
  }

  private shatter(o: Ornament): void {
    o.alive = false;
    this.sfx.push('shatter');
    const n = 11 + Math.floor(this.rng() * 5);
    for (let i = 0; i < n; i++) {
      this.shards.push({
        x: o.x + (this.rng() - 0.5) * o.r,
        y: o.y + (this.rng() - 0.5) * o.r,
        vx: o.vx * 0.3 + (this.rng() - 0.5) * 620,
        vy: -150 - this.rng() * 420,
        a: this.rng() * 6,
        va: (this.rng() - 0.5) * 30,
        s: 3 + this.rng() * 5,
        color: i % 4 === 0 ? '#f6f1e4' : o.color,
        rest: false,
      });
    }
    if (this.shards.length > 520) this.shards.splice(0, this.shards.length - 520);
    this.award('glass', o.x, o.y);
  }

  private updateStar(dt: number): void {
    const s = this.star;
    const L = this.L;
    if (s.attached) {
      const [x, y] = this.toWorld(0, L.treeH + 12);
      s.x = x;
      s.y = y;
      s.a = this.theta;
      return;
    }
    s.vy += G * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.a += s.va * dt;
    if (s.x < 24 || s.x > L.W - 24) {
      s.x = clamp(s.x, 24, L.W - 24);
      s.vx *= -0.5;
    }
    if (s.y > L.floorY - 20) {
      s.y = L.floorY - 20;
      if (!s.scored) {
        s.scored = true;
        this.sfx.push('star');
        this.award('star', s.x, s.y);
        this.float(s.x, s.y - 90, 'the heirloom!', 24, '#2a211c', 1.5);
      }
      s.vy = Math.abs(s.vy) < 80 ? 0 : -s.vy * 0.35;
      s.vx *= 1 - 4 * dt;
      s.va *= 1 - 5 * dt;
    }
    const c = this.cat;
    if (Math.hypot(s.x - c.x, s.y - c.y) < CAT_R + 20 && s.scored) {
      s.vx = Math.sign(s.x - c.x || 1) * 260;
      s.vy = -200;
      s.va = (this.rng() - 0.5) * 10;
    }
  }

  private updateLights(dt: number): void {
    const L = this.L;
    if (this.lightsOn) {
      for (const b of this.bulbs) {
        const [x, y] = this.toWorld(b.lx, b.ly);
        b.px = b.x;
        b.py = b.y;
        b.x = x;
        b.y = y;
      }
      return;
    }
    for (const b of this.bulbs) {
      const vx = (b.x - b.px) * 0.99;
      const vy = (b.y - b.py) * 0.99;
      b.px = b.x;
      b.py = b.y;
      b.x += vx;
      b.y += vy + G * dt * dt;
      if (b.y > L.floorY - 5) {
        b.y = L.floorY - 5;
        b.px = b.x - vx * 0.5;
      }
      b.x = clamp(b.x, 5, L.W - 5);
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < this.bulbs.length; i++) {
        const a = this.bulbs[i - 1]!;
        const b = this.bulbs[i]!;
        const rest = this.bulbRest[i - 1] ?? 30;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const k = ((d - rest) / d) * 0.5;
        a.x += dx * k;
        a.y += dy * k;
        b.x -= dx * k;
        b.y -= dy * k;
      }
    }
    const c = this.cat;
    for (const b of this.bulbs) {
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      if (d < CAT_R) {
        b.px = b.x - (c.vx * dt) * 0.6;
        b.py = b.y - (c.vy * dt) * 0.6 + 2;
      }
    }
  }

  private updateShards(dt: number): void {
    const L = this.L;
    for (const s of this.shards) {
      if (s.rest) continue;
      s.vy += G * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.a += s.va * dt;
      if (s.y > L.floorY + 6 - s.s) {
        s.y = L.floorY + 6 - s.s + this.rng() * 26;
        s.vy *= -0.25;
        s.vx *= 0.55;
        s.va *= 0.5;
        if (Math.abs(s.vy) < 50) s.rest = true;
      }
      if (s.x < 0 || s.x > L.W) s.vx *= -1;
    }
  }

  private updateCat(dt: number): void {
    const c = this.cat;
    const L = this.L;
    c.swatT = Math.max(0, c.swatT - dt);
    c.swatCd -= dt;
    c.squash = Math.max(0, c.squash - dt * 5);

    if (c.state === 'ground') {
      c.y = L.floorY - CAT_R;
      c.vx *= 1 - 10 * dt;
      c.x = clamp(c.x + c.vx * dt, 30, L.W - 30);
      if (c.caught) c.facing = -1;
    } else if (c.state === 'air') {
      c.airT += dt;
      c.vy += G * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < 30 || c.x > L.W - 30) {
        c.x = clamp(c.x, 30, L.W - 30);
        c.vx *= -0.3;
      }
      if (c.y < 40) {
        c.y = 40;
        c.vy = Math.max(0, c.vy);
      }
      if (c.y >= L.floorY - CAT_R) {
        c.y = L.floorY - CAT_R;
        c.state = 'ground';
        c.vx *= 0.3;
        c.vy = 0;
        c.squash = 1;
        this.sfx.push('land');
      } else if (!this.toppling && !this.toppled && !c.caught && c.airT > 0.1) {
        const [lx, ly] = this.toLocal(c.x, c.y);
        const nearTarget = Math.hypot(c.x - c.tx, c.y - c.ty) < 60;
        if (this.insideTree(lx, ly) && (c.vy > -250 || nearTarget)) {
          const rx = c.x - L.pivotX;
          const ry = c.y - L.pivotY;
          const kick = ((rx * c.vy - ry * c.vx) * 0.9) / (L.treeH * 1000);
          this.omega += kick;
          this.loose = Math.min(0.62, this.loose + Math.abs(kick) * 0.1);
          c.state = 'cling';
          c.lx = clamp(lx, -this.halfAt(ly), this.halfAt(ly));
          c.ly = Math.min(ly, L.treeH - 20);
          c.vx = 0;
          c.vy = 0;
          c.squash = 1;
          this.sfx.push('cling');
          if (Math.abs(c.ly - this.tinselAt(c.lx)) < 22) {
            c.tangle = 1.1;
            this.sfx.push('tangle');
            this.float(c.x, c.y - 70, 'tangled in tinsel!', 22, '#2a211c', 1.3);
          }
        }
      }
    } else {
      // Clinging: ride the tree and slowly slide down it.
      if (c.tangle > 0) c.tangle -= dt;
      else c.ly -= 30 * dt;
      if (c.ly < L.trunkH + 10 || this.toppled) {
        c.state = 'air';
        c.vx = 0;
        c.vy = 0;
        c.airT = 0;
      }
      const [x, y] = this.toWorld(c.lx, c.ly);
      c.x = x;
      c.y = y;
      c.facing = c.lx > 0 ? -1 : 1;
    }

    // Automatic swat at whatever shiny thing is within reach.
    if (c.state !== 'ground' && c.swatCd <= 0 && !c.caught) {
      const hx = c.x + c.facing * 20;
      const hy = c.y - 8;
      let best = 88;
      let bx = 0;
      let by = 0;
      const consider = (x: number, y: number): void => {
        const d = Math.hypot(x - hx, y - hy);
        if (d < best) {
          best = d;
          bx = x;
          by = y;
        }
      };
      for (const o of this.ornaments) if (o.alive && o.attached) consider(o.x, o.y);
      if (this.star.attached) consider(this.star.x, this.star.y);
      if (this.lightsOn) for (const b of this.bulbs) consider(b.x, b.y);
      if (best < 88) {
        const dx = bx - c.x;
        const dy = by - c.y;
        const d = Math.hypot(dx, dy) || 1;
        this.swat(dx / d, dy / d);
      }
    }
  }
}
