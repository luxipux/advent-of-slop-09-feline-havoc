import './style.css';
import { initAudio, isMuted, setMuted, sfx } from './audio';
import { Renderer, type View } from './render';
import { FONT, INK } from './sketch';
import { CAT_R, ROUND_SECONDS, VALUES, World, makeLayout, type Item, type Layout, type Sfx } from './world';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const PAW = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><g fill="#2a211c"><ellipse cx="12" cy="16" rx="5.5" ry="4.5"/><ellipse cx="5.5" cy="10" rx="2.3" ry="3"/><ellipse cx="9.5" cy="6" rx="2.3" ry="3"/><ellipse cx="14.5" cy="6" rx="2.3" ry="3"/><ellipse cx="18.5" cy="10" rx="2.3" ry="3"/></g></svg>`;

app.innerHTML = `
  <canvas id="stage" aria-label="A living room with a Christmas tree and a cat"></canvas>
  <div id="title" class="overlay">
    <div class="card">
      <h1>Feline havoc</h1>
      <p>You're the cat. The humans just left.</p>
      <p>Knock as many ornaments off the tree as you can before they come home.</p>
      <ul class="how">
        <li><b>Tap</b> anywhere to pounce there.</li>
        <li>Land on the tree to <b>cling</b>. Anything shiny in reach gets <b>swatted</b>.</li>
        <li>Pounce into the tree hard to <b>rock it</b>. Rock it enough and…</li>
      </ul>
      <button id="start" class="btn" type="button">Start the chaos</button>
      <p id="best-title" class="small"></p>
    </div>
  </div>
  <div id="report" class="overlay hidden">
    <div class="receipt-wrap">
      <div class="receipt">
        <h2>DAMAGE REPORT</h2>
        <p class="small">Living room · 9 December · while you were out</p>
        <table id="lines"></table>
        <div class="total"><span>TOTAL</span><span id="total"></span></div>
        <p id="verdict"></p>
        <p id="best" class="small"></p>
        <p class="signed">signed, the cat ${PAW}</p>
        <button id="again" class="btn" type="button">Again</button>
      </div>
    </div>
  </div>
  <button id="mute" class="mute" type="button"></button>
`;

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`Missing #${id}`);
  return e as T;
}

const canvas = el<HTMLCanvasElement>('stage');
const ctx = canvas.getContext('2d')!;
const titleEl = el('title');
const reportEl = el('report');
const muteBtn = el<HTMLButtonElement>('mute');

function storage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode and friends: nothing is remembered, which is fine.
  }
}

const params = new URLSearchParams(location.search);
const ROUND = Number(params.get('round')) > 0 ? Number(params.get('round')) : ROUND_SECONDS;
const BEST_KEY = 'feline-havoc-best';
let best = Number(storage(BEST_KEY) ?? 0) || 0;

type Phase = 'title' | 'play' | 'ending' | 'report';
let phase: Phase = 'title';
let layout!: Layout;
let world!: World;
const renderer = new Renderer();
let view: View = { s: 1, ox: 0, oy: 0, dpr: 1, cssW: 1, cssH: 1 };
let timeLeft = ROUND_SECONDS;
let endT = 0;
let door = 0;
let headT: number | null = null;
let clock = 0;
let hintT = 0;
let meowed = false;
const fired = new Set<number>();
interface Note {
  text: string;
  t: number;
}
let notes: Note[] = [];

function fitLayout(cssW: number, cssH: number): Layout {
  let s = cssH / 1000;
  if (cssW / s < 560) s = cssW / 560;
  return makeLayout(cssW / s, cssH / s);
}

function seed(): number {
  return Math.floor(Math.random() * 1e9);
}

function resize(): void {
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  if (phase !== 'play' && phase !== 'ending') {
    layout = fitLayout(cssW, cssH);
    world = new World(layout, seed());
  }
  const s = Math.min(cssW / layout.W, cssH / layout.H);
  view = { s, ox: (cssW - layout.W * s) / 2, oy: (cssH - layout.H * s) / 2, dpr, cssW, cssH };
  renderer.prepare(world, s * dpr);
}

function note(text: string): void {
  notes.push({ text, t: 0 });
}

function startRound(): void {
  initAudio();
  world = new World(layout, seed());
  renderer.prepare(world, view.s * view.dpr);
  world.scoring = true;
  world.inputOn = true;
  phase = 'play';
  timeLeft = ROUND;
  fired.clear();
  door = 0;
  headT = null;
  hintT = 0;
  meowed = false;
  notes = [];
  note('the humans just left…');
  titleEl.classList.add('hidden');
  reportEl.classList.add('hidden');
  sfx.mrrp();
  canvas.focus();
}

const LABELS: Record<Item, string> = {
  glass: 'Glass baubles',
  plastic: 'Plastic baubles (bounced)',
  star: 'Heirloom star, cracked',
  lights: 'Fairy lights, unplugged',
  tree: 'The entire tree',
};

function verdict(total: number): string {
  if (total === 0) return 'Model citizen. Are you even a cat?';
  if (total < 40) return 'Minor incident. Blame the dog.';
  if (total < 100) return 'Noticeable. Treats revoked.';
  if (total < 180) return 'Insurance claim filed.';
  if (total < 260) return 'Christmas is cancelled.';
  return 'Legendary menace. The humans are moving out.';
}

function row(table: HTMLTableElement, label: string, qty: string, value: string): void {
  const tr = document.createElement('tr');
  const a = document.createElement('td');
  a.textContent = label + ' ';
  if (qty) {
    const q = document.createElement('span');
    q.className = 'q';
    q.textContent = qty;
    a.append(q);
  }
  const b = document.createElement('td');
  b.className = 'v';
  b.textContent = value;
  tr.append(a, b);
  table.append(tr);
}

function showReport(): void {
  phase = 'report';
  world.scoring = false;
  const table = el<HTMLTableElement>('lines');
  table.replaceChildren();
  let any = false;
  for (const item of ['glass', 'plastic', 'star', 'lights', 'tree'] as const) {
    const n = world.counts[item];
    if (n === 0) continue;
    any = true;
    row(table, LABELS[item], n > 1 ? `×${n}` : '', `€${n * VALUES[item]}`);
  }
  if (world.bonus > 0) row(table, 'Chaos surcharge', `combos up to ×${world.bestCombo}`, `€${world.bonus}`);
  if (!any) row(table, 'Nothing. Suspicious.', '', '€0');
  el('total').textContent = `€${world.damage}`;
  el('verdict').textContent = verdict(world.damage);
  const isBest = world.damage > best;
  if (isBest) {
    best = world.damage;
    store(BEST_KEY, String(best));
  }
  el('best').textContent = isBest && world.damage > 0 ? 'A new personal worst for the humans!' : `Your worst so far: €${best}`;
  reportEl.classList.remove('hidden');
  el<HTMLButtonElement>('again').focus();
}

function cue(at: number, fn: () => void): void {
  if (timeLeft <= at && !fired.has(at)) {
    fired.add(at);
    fn();
  }
}

const SFX_MAP: Record<Sfx, () => void> = {
  swat: sfx.swat,
  shatter: sfx.shatter,
  bonk: sfx.bonk,
  star: sfx.star,
  lights: sfx.lights,
  timber: sfx.timber,
  creak: sfx.creak,
  land: sfx.land,
  cling: sfx.cling,
  tangle: sfx.tangle,
  wriggle: sfx.wriggle,
  pounce: sfx.pounce,
};

function hud(): void {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.textBaseline = 'alphabetic';
  if (phase === 'play' || phase === 'ending') {
    const x = 16;
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.font = `700 40px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f1e6cc';
    const money = `€${world.damage}`;
    ctx.strokeText(money, x, 78);
    ctx.fillStyle = '#b8232f';
    ctx.fillText(money, x, 78);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.strokeText('worth of damage', x + 2, 97);
    ctx.fillText('worth of damage', x + 2, 97);
    const t = Math.ceil(timeLeft);
    const urgent = timeLeft < 10 && phase === 'play';
    ctx.save();
    ctx.translate(x + 2, 126);
    if (urgent) ctx.rotate(Math.sin(clock * 30) * 0.03);
    ctx.font = `700 ${urgent ? 20 : 17}px ${FONT}`;
    const label = phase === 'ending' ? 'they’re home.' : `humans home in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = urgent ? '#b8232f' : INK;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  // Story notes, centred near the top.
  ctx.textAlign = 'center';
  notes.forEach((n, i) => {
    const a = Math.min(1, n.t * 4) * Math.max(0, Math.min(1, (2.8 - n.t) * 2));
    ctx.globalAlpha = a;
    ctx.font = `700 ${Math.min(30, view.cssW / 16)}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f1e6cc';
    const y = view.cssH * 0.24 - n.t * 6 + i * 38;
    ctx.strokeText(n.text, view.cssW / 2, y);
    ctx.fillStyle = INK;
    ctx.fillText(n.text, view.cssW / 2, y);
  });
  ctx.globalAlpha = 1;
  if (phase === 'play' && hintT < 8) {
    ctx.globalAlpha = Math.max(0, Math.min(1, (8 - hintT) / 1.5));
    ctx.font = `700 ${Math.min(20, view.cssW / 22)}px ${FONT}`;
    const narrow = view.cssW < 600;
    const y = view.cssH - (narrow ? 62 : 22);
    const msg = narrow ? 'tap to pounce · rock the tree' : 'tap anywhere to pounce · land on the tree · rock it';
    ctx.lineWidth = 5;
    const hx = narrow ? view.cssW / 2 : view.cssW / 2 + 30;
    ctx.strokeText(msg, hx, y);
    ctx.fillStyle = INK;
    ctx.fillText(msg, hx, y);
    ctx.globalAlpha = 1;
  }
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;

  if (phase === 'play') {
    timeLeft -= dt;
    hintT += dt;
    cue(30, () => {
      headT = 0;
      sfx.car();
      note('…was that a car?');
    });
    cue(15, () => {
      sfx.thunk();
      note('*car door slams*');
    });
    cue(7, () => {
      sfx.jingle();
      note('*keys jingling*');
    });
    for (let s = 5; s >= 1; s--) cue(s, sfx.tick);
    if (timeLeft <= 0) {
      timeLeft = 0;
      phase = 'ending';
      endT = 0;
      world.catchCat();
      sfx.click();
      note('*click*');
    }
  } else if (phase === 'ending') {
    endT += dt;
    door = Math.min(1, endT / 0.7);
    if (endT > 1 && !meowed) {
      meowed = true;
      sfx.meow();
      note('“…mrrp?”');
    }
    if (endT > 2.9) showReport();
  }
  if (headT !== null) {
    headT += dt / 2.8;
    if (headT > 1) headT = null;
  }
  for (const n of notes) n.t += dt;
  notes = notes.filter((n) => n.t < 2.8);

  world.step(dt);
  const sounds = new Set(world.sfx);
  world.sfx.length = 0;
  for (const s of sounds) SFX_MAP[s]();

  renderer.draw(ctx, world, view, { headlight: headT, door }, clock);
  hud();
  requestAnimationFrame(frame);
}

function toWorld(clientX: number, clientY: number): [number, number] {
  return [(clientX - view.ox) / view.s, (clientY - view.oy) / view.s];
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (phase !== 'play') return;
  const [x, y] = toWorld(e.clientX, e.clientY);
  world.tap(x, y);
});

window.addEventListener('keydown', (e) => {
  if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startRound();
    return;
  }
  if (phase !== 'play') return;
  const c = world.cat;
  const hop = (dx: number, dy: number): void => world.tap(c.x + dx, Math.min(c.y + dy, world.L.floorY - CAT_R));
  switch (e.key) {
    case 'ArrowLeft':
    case 'a':
      hop(-220, -60);
      break;
    case 'ArrowRight':
    case 'd':
      hop(220, -60);
      break;
    case 'ArrowUp':
    case 'w':
      hop(c.facing * 130, -330);
      break;
    case ' ':
      if (c.state === 'air') world.tap(c.x + c.facing * 60, c.y - 20);
      else hop(c.facing * 130, -330);
      break;
    default:
      return;
  }
  e.preventDefault();
});

el('start').addEventListener('click', startRound);
el('again').addEventListener('click', startRound);

function renderMute(): void {
  muteBtn.textContent = isMuted() ? 'sound: off' : 'sound: on';
}
setMuted(storage('feline-havoc-muted') === '1');
renderMute();
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  store('feline-havoc-muted', isMuted() ? '1' : '0');
  renderMute();
});

if (best > 0) el('best-title').textContent = `Your worst so far: €${best}`;

window.addEventListener('resize', resize);
resize();
void document.fonts?.load(`700 20px 'Comic Relief'`).catch(() => undefined);
requestAnimationFrame(frame);

// Hooks for automated screenshots: ?demo plays a few pounces by itself.
if (params.has('demo')) {
  startRound();
  const L = world.L;
  const spots: [number, number][] = [
    [-0.6, 0.25],
    [0.3, 0.55],
    [0.9, 0.2],
    [-0.2, 0.8],
    [0.7, 0.4],
    [-0.8, 0.1],
    [0.1, 0.65],
    [-0.5, 0.45],
  ];
  const plan: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) {
    const [fx, fy] = spots[i % spots.length]!;
    plan.push([300 + i * 750, L.pivotX + L.base * fx, L.pivotY - L.treeH * fy]);
  }
  for (const [t, x, y] of plan) setTimeout(() => world.tap(x, y), t);
}
