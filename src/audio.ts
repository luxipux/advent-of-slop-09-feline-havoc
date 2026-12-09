// Every sound is synthesised with the Web Audio API: no sound files.

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

export function initAudio(): void {
  if (ac) {
    void ac.resume();
    return;
  }
  try {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ac = null;
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (master && ac) master.gain.setTargetAtTime(m ? 0 : 0.55, ac.currentTime, 0.02);
}

export function isMuted(): boolean {
  return muted;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, freqEnd?: number, delay = 0): void {
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (freqEnd !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hiss(
  dur: number,
  vol: number,
  type: BiquadFilterType,
  freq: number,
  q = 1,
  delay = 0,
  freqEnd?: number,
  attack = 0.005,
): void {
  if (!ac || !master || !noise) return;
  const t = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function meowAt(delay: number, pitch: number, len: number): void {
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(420 * pitch, t);
  o.frequency.linearRampToValueAtTime(780 * pitch, t + len * 0.35);
  o.frequency.linearRampToValueAtTime(460 * pitch, t + len);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 2.5;
  f.frequency.setValueAtTime(900, t);
  f.frequency.linearRampToValueAtTime(1700, t + len * 0.4);
  f.frequency.linearRampToValueAtTime(800, t + len);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.05);
  g.gain.setValueAtTime(0.35, t + len * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f).connect(g).connect(master);
  o.start(t);
  o.stop(t + len + 0.05);
}

export const sfx = {
  swat(): void {
    hiss(0.09, 0.18, 'bandpass', 1800, 1.2, 0, 5000);
  },
  pounce(): void {
    hiss(0.12, 0.08, 'bandpass', 600, 1, 0, 1400);
  },
  shatter(): void {
    hiss(0.3, 0.3, 'highpass', 3500, 0.7);
    for (let i = 0; i < 6; i++) tone(2600 + Math.random() * 3200, 0.12 + Math.random() * 0.25, 'sine', 0.07, undefined, Math.random() * 0.1);
  },
  bonk(): void {
    tone(300 + Math.random() * 80, 0.14, 'sine', 0.28, 130);
  },
  star(): void {
    hiss(0.14, 0.35, 'bandpass', 1300, 2);
    tone(1900, 0.6, 'triangle', 0.1, 1700);
    tone(2850, 0.5, 'triangle', 0.06, 2600, 0.02);
  },
  lights(): void {
    hiss(0.25, 0.15, 'bandpass', 3000, 3, 0, 800);
    for (let i = 0; i < 7; i++) tone(700 + Math.random() * 700, 0.05, 'square', 0.04, undefined, 0.04 + i * 0.05);
  },
  timber(): void {
    hiss(0.5, 0.25, 'bandpass', 500, 0.8, 0, 2000, 0.3);
    hiss(1.1, 0.55, 'lowpass', 500, 0.7, 0.45);
    tone(80, 0.8, 'sawtooth', 0.22, 35, 0.45);
    for (let i = 0; i < 10; i++) tone(2400 + Math.random() * 3500, 0.2, 'sine', 0.06, undefined, 0.5 + Math.random() * 0.25);
  },
  creak(): void {
    if (!ac || !master) return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(95, t);
    o.frequency.linearRampToValueAtTime(135, t + 0.45);
    const lfo = ac.createOscillator();
    const lg = ac.createGain();
    lfo.frequency.value = 32;
    lg.gain.value = 18;
    lfo.connect(lg).connect(o.frequency);
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 4;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(f).connect(g).connect(master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.55);
    lfo.stop(t + 0.55);
  },
  land(): void {
    tone(140, 0.09, 'sine', 0.14, 80);
  },
  cling(): void {
    hiss(0.12, 0.12, 'bandpass', 2200, 1.5);
    tone(160, 0.1, 'sine', 0.12, 90);
  },
  tangle(): void {
    for (let i = 0; i < 5; i++) tone(3000 + i * 300, 0.08, 'triangle', 0.04, undefined, i * 0.04);
    meowAt(0.05, 1.3, 0.25);
  },
  wriggle(): void {
    tone(600 + Math.random() * 300, 0.07, 'triangle', 0.08, 1000);
  },
  meow(): void {
    meowAt(0, 1, 0.55);
  },
  mrrp(): void {
    meowAt(0, 1.25, 0.28);
    meowAt(0.3, 1.1, 0.35);
  },
  car(): void {
    hiss(3.2, 0.22, 'lowpass', 160, 1, 0, 320, 1.4);
    tone(55, 3, 'sawtooth', 0.05, 70);
  },
  thunk(): void {
    tone(75, 0.25, 'sine', 0.5, 40);
    hiss(0.12, 0.3, 'lowpass', 600, 1);
  },
  jingle(): void {
    for (let i = 0; i < 10; i++) tone(3200 + Math.random() * 2600, 0.22, 'triangle', 0.05, undefined, i * 0.07 + Math.random() * 0.03);
  },
  tick(): void {
    tone(1500, 0.03, 'square', 0.05);
  },
  click(): void {
    hiss(0.05, 0.4, 'bandpass', 2500, 4);
    tone(900, 0.05, 'square', 0.08, undefined, 0.08);
    hiss(0.6, 0.15, 'bandpass', 900, 2, 0.15, 300);
  },
};

export type SfxName = keyof typeof sfx;
