/**
 * sounds.ts — il rumore che fa ogni strumento sulla carta.
 *
 * Niente file audio: tutto sintetizzato con la Web Audio API. Sono pochi nodi
 * per tratto, pesano meno di un'icona e funzionano offline senza aggiungere
 * megabyte alla cache.
 *
 * L'idea e' sempre la stessa: un anello di **rumore** che gira in continuo,
 * filtrato in modo diverso per ogni strumento, e un volume che segue la mano.
 * Se la penna sta ferma il rumore si spegne (tranne lo spruzzo, che continua a
 * sibilare finche' tieni premuto), se corre si apre e diventa piu' brillante.
 * Il "graffio" viene dagli scatti di volume: `grainHz` scatti al secondo,
 * profondi `grain`. Un pastello ne ha tanti e profondi, un pennello quasi
 * nessuno.
 *
 * Il contesto audio nasce al primo tocco: i browser non lo lasciano partire
 * prima di un gesto dell'utente, e su iPad va anche riattivato ogni volta che
 * l'app torna in primo piano.
 */

import { BRUSH_BY_ID } from './brushes.js';
import type { BrushKind, ToolId } from './brushes.js';

const KEY = 'suoni';
const TICK = 30;        // ms fra due aggiornamenti di volume
const IDLE_MS = 80;     // penna ferma da tanto: il rumore si spegne
const REF_SPEED = 1.5;  // px di canvas per ms: la velocita' di un tratto normale

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Un filtro della catena. `bright` e' quanto la mano veloce lo apre. */
export interface FilterSpec {
  type: BiquadFilterType;
  freq: number;
  q?: number;
  gain?: number;
  bright?: number;
}

/** La ricetta del rumore di uno strumento. */
export interface SoundRecipe {
  /** velocita' di lettura del rumore: sotto 1 la grana si fa grossa */
  rate: number;
  /** la catena in cascata: il primo riceve il rumore */
  filters: FilterSpec[];
  /** volume massimo */
  gain: number;
  /** quota di volume che resta a mano ferma */
  idle: number;
  /** scatti di volume al secondo, e quanto sono profondi (0..1) */
  grainHz: number;
  grain: number;
  /** se c'e', la velocita' di lettura sfarfalla di questa quota */
  rateGrain?: number;
  /** se c'e', un tinnio ogni tanti px percorsi */
  sparkleEvery?: number;
}

/** Chi ha una voce: i sei pennelli (per `kind`) piu' la gomma. */
export type SoundKind = BrushKind | 'gomma';

export const SOUND_RECIPES: Record<SoundKind, SoundRecipe> = {
  // pennarello: punta di feltro, morbida e un po' cigolante
  marker: {
    rate: 0.9,
    filters: [
      { type: 'lowpass', freq: 1900, q: 0.8 },
      { type: 'bandpass', freq: 620, q: 6, bright: 0.55 },
    ],
    gain: 0.34, idle: 0.06, grainHz: 26, grain: 0.28,
  },

  // pastello: la cera che raspa: e' il vero "scritch scrotch"
  crayon: {
    rate: 0.55,
    filters: [
      { type: 'highpass', freq: 420, q: 0.7 },
      { type: 'bandpass', freq: 1350, q: 1.1, bright: 0.5 },
      { type: 'peaking', freq: 2600, q: 1.2, gain: 6 },
    ],
    gain: 0.24, idle: 0.04, grainHz: 120, grain: 0.85, rateGrain: 0.35,
  },

  // pennello: fruscio pieno e senza spigoli
  soft: {
    rate: 0.75,
    filters: [
      { type: 'lowpass', freq: 520, q: 0.9, bright: 0.6 },
      { type: 'bandpass', freq: 300, q: 0.8 },
    ],
    gain: 0.22, idle: 0.05, grainHz: 14, grain: 0.2,
  },

  // matita: graffio fine e sottile della grafite
  pencil: {
    rate: 1.15,
    filters: [
      { type: 'highpass', freq: 2400, q: 0.7 },
      { type: 'bandpass', freq: 4200, q: 1.4, bright: 0.35 },
    ],
    gain: 0.2, idle: 0.03, grainHz: 150, grain: 0.7,
  },

  // spruzzo: sibilo della bomboletta, va anche a mano ferma
  spray: {
    rate: 1,
    filters: [
      { type: 'highpass', freq: 1100, q: 0.7 },
      { type: 'peaking', freq: 5200, q: 0.9, gain: 7 },
    ],
    gain: 0.075, idle: 0.72, grainHz: 8, grain: 0.12,
  },

  // brillantini: un velo d'aria, piu' i tinnii sparsi (vedi tinkle)
  glitter: {
    rate: 1.2,
    filters: [
      { type: 'highpass', freq: 3200, q: 0.7 },
      { type: 'peaking', freq: 7000, q: 1, gain: 5 },
    ],
    gain: 0.085, idle: 0.1, grainHz: 20, grain: 0.5, sparkleEvery: 46,
  },

  // gomma: gommosa e bassa, quasi un brontolio
  gomma: {
    rate: 0.45,
    filters: [
      { type: 'bandpass', freq: 230, q: 1.4, bright: 0.35 },
      { type: 'lowpass', freq: 560, q: 0.9 },
    ],
    gain: 0.3, idle: 0.04, grainHz: 70, grain: 0.75, rateGrain: 0.3,
  },
};

/** Rumore in anello, uno per contesto audio (2 s bastano, non si sente il giro). */
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx);
  if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // bianco + una copia smorzata: un pizzico di "rosa", meno sibilo da radiolina
  let low = 0;
  let max = 1e-6;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    low = low * 0.94 + w * 0.06;
    const v = w * 0.75 + low * 2.6;
    d[i] = v;
    if (Math.abs(v) > max) max = Math.abs(v);
  }
  for (let i = 0; i < len; i++) d[i] /= max;
  noiseCache.set(ctx, buf);
  return buf;
}

/** La voce continua di uno strumento: si guida con `setEnergy`, si chiude con `stop`. */
export interface Voice {
  nodes: {
    src: AudioBufferSourceNode;
    filters: BiquadFilterNode[];
    gain: GainNode;
  };
  /**
   * @param energy 0 = mano ferma, 1 = tratto veloce
   * @param pressure 0..1, la pressione della Pencil
   */
  setEnergy(energy: number, pressure?: number): void;
  stop(): void;
}

/**
 * Costruisce la voce continua di uno strumento. Ritorna `setEnergy` (da
 * chiamare a ritmo di TICK) e `stop`.
 */
export function createVoice(ctx: BaseAudioContext, recipe: SoundRecipe, dest: AudioNode): Voice {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const rate = recipe.rate;
  src.playbackRate.value = rate;

  let node: AudioNode = src;
  const filters: { node: BiquadFilterNode; base: number; bright: number }[] = [];
  for (const f of recipe.filters) {
    const b = ctx.createBiquadFilter();
    b.type = f.type;
    b.frequency.value = f.freq;
    if (f.q != null) b.Q.value = f.q;
    if (f.gain != null) b.gain.value = f.gain;
    node.connect(b);
    node = b;
    filters.push({ node: b, base: f.freq, bright: f.bright ?? 0 });
  }

  const g = ctx.createGain();
  g.gain.value = 0;
  node.connect(g);
  g.connect(dest);
  src.start();

  let cursor = ctx.currentTime;
  let stopped = false;

  return {
    nodes: { src, filters: filters.map((f) => f.node), gain: g },

    setEnergy(energy: number, pressure = 0.5): void {
      if (stopped) return;
      const now = ctx.currentTime;
      const e = clamp01(energy);
      const target = recipe.gain
        * (recipe.idle + (1 - recipe.idle) * Math.pow(e, 0.85))
        * (0.6 + 0.4 * clamp01(pressure));

      for (const f of filters) {
        if (f.bright) f.node.frequency.setTargetAtTime(f.base * (1 + f.bright * e), now, 0.04);
      }
      if (recipe.rateGrain) {
        const j = 1 + (Math.random() * 2 - 1) * recipe.rateGrain;
        src.playbackRate.setTargetAtTime(rate * j, now, 0.02);
      }

      // la grana: N scatti di volume dentro questo tick
      const steps = Math.max(1, Math.round((recipe.grainHz * TICK) / 1000));
      const step = TICK / 1000 / steps;
      if (cursor < now || cursor > now + 0.2) cursor = now + 0.005;
      for (let i = 0; i < steps; i++) {
        const j = 1 - recipe.grain * Math.random();
        cursor += step;
        g.gain.linearRampToValueAtTime(target * j, cursor);
      }
    },

    stop(): void {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.linearRampToValueAtTime(0, t + 0.09);
      try { src.stop(t + 0.14); } catch { /* già fermo */ }
      setTimeout(() => { try { g.disconnect(); } catch { /* via */ } }, 400);
    },
  };
}

/* ---------- suoni secchi (una botta e via) ---------- */

const SPARKLE_NOTES = [1568, 1760, 2093, 2349, 2637, 3136]; // sol-la-do-re-mi-sol

/** Brillantini: un tinnio cristallino. */
export function tinkle(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when = ctx.currentTime,
  energy = 1,
): void {
  const f = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const g = ctx.createGain();
  const peak = 0.05 * (0.5 + 0.5 * clamp01(energy));
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
  o.connect(g);
  g.connect(dest);
  o.start(when);
  o.stop(when + 0.25);
}

/** Secchiello: il colore che arriva tutto in una volta. */
export function fillSound(ctx: BaseAudioContext, dest: AudioNode, when = ctx.currentTime): void {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(240, when);
  o.frequency.exponentialRampToValueAtTime(760, when + 0.16);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.16, when + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
  o.connect(g);
  g.connect(dest);
  o.start(when);
  o.stop(when + 0.36);

  // lo sciacquio del colore che si spande
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  n.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(700, when);
  bp.frequency.exponentialRampToValueAtTime(2200, when + 0.2);
  bp.Q.value = 1.2;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0, when);
  ng.gain.linearRampToValueAtTime(0.1, when + 0.03);
  ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.28);
  n.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  n.start(when);
  n.stop(when + 0.3);
}

/** Adesivo: il "plop" di una cosa appiccicata sul foglio. */
export function plopSound(ctx: BaseAudioContext, dest: AudioNode, when = ctx.currentTime): void {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(680, when);
  o.frequency.exponentialRampToValueAtTime(180, when + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.2, when + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
  o.connect(g);
  g.connect(dest);
  o.start(when);
  o.stop(when + 0.2);
}

/** I suoni che non seguono la mano: partono e finiscono da soli. */
export type OneShotName = 'riempi' | 'sticker';

export type OneShot = (ctx: BaseAudioContext, dest: AudioNode, when?: number) => void;

export const ONE_SHOTS: Record<OneShotName, OneShot> = {
  riempi: fillSound,
  sticker: plopSound,
};

/** id dello strumento -> ricetta (i pennelli passano dal loro `kind`). */
export function recipeFor(tool: ToolId): SoundRecipe | null {
  if (tool === 'gomma') return SOUND_RECIPES.gomma;
  const brush = BRUSH_BY_ID.get(tool);
  return brush ? SOUND_RECIPES[brush.kind] : null;
}

/* ---------- il motore che sta dietro all'app ---------- */

function stored(): boolean {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}

export class Sounds {
  enabled: boolean = stored();
  ctx: AudioContext | null = null;
  /** il compressore da cui passa tutto, prima dell'uscita */
  bus: DynamicsCompressorNode | null = null;
  voice: Voice | null = null;
  recipe: SoundRecipe | null = null;
  timer: ReturnType<typeof setInterval> | null = null;
  acc = 0;            // px percorsi da valutare
  travel = 0;         // px percorsi in totale (per i brillantini)
  nextSparkle = 0;
  pressure = 0.5;
  lastMove = 0;
  lastTick = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* pazienza */ }
    if (!on) this.strokeEnd();
  }

  /** Da chiamare dentro un gesto dell'utente: prima i browser non ci lasciano. */
  unlock(): AudioContext | null {
    if (!this.enabled) return null;
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx) {
      this.ctx = new Ctx();
      // un filo di compressione: i tinnii non devono bucare le orecchie
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.ratio.value = 4;
      const out = this.ctx.createGain();
      out.gain.value = 0.9;
      comp.connect(out);
      out.connect(this.ctx.destination);
      this.bus = comp;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  strokeStart(tool: ToolId, pressure = 0.5): void {
    this.strokeEnd();
    const recipe = recipeFor(tool);
    if (!recipe) return;
    const ctx = this.unlock();
    if (!ctx || !this.bus) return;
    this.recipe = recipe;
    this.voice = createVoice(ctx, recipe, this.bus);
    this.pressure = pressure;
    this.acc = 0;
    this.travel = 0;
    this.nextSparkle = recipe.sparkleEvery ?? 0;
    const now = performance.now();
    this.lastMove = now;
    this.lastTick = now;
    this.voice.setEnergy(recipe.idle > 0.3 ? 1 : 0.25, pressure);
    this.timer = setInterval(() => this.tick(), TICK);
  }

  strokeMove(dist: number, pressure = 0.5): void {
    if (!this.voice) return;
    this.acc += dist;
    this.travel += dist;
    this.pressure = pressure;
    this.lastMove = performance.now();
  }

  tick(): void {
    const { voice, recipe, ctx, bus } = this;
    if (!voice || !recipe || !ctx || !bus) return;
    const now = performance.now();
    const dt = Math.max(TICK / 2, now - this.lastTick);
    this.lastTick = now;
    const fermo = now - this.lastMove > IDLE_MS;
    const speed = fermo ? 0 : this.acc / dt;
    this.acc = 0;
    const energy = clamp01(speed / REF_SPEED);
    voice.setEnergy(energy, this.pressure);

    if (this.nextSparkle && recipe.sparkleEvery && this.travel >= this.nextSparkle) {
      this.nextSparkle = this.travel + recipe.sparkleEvery * (0.6 + Math.random() * 0.8);
      tinkle(ctx, bus, ctx.currentTime + 0.01, energy);
    }
  }

  strokeEnd(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.voice) this.voice.stop();
    this.voice = null;
    this.recipe = null;
  }

  /** Suoni secchi: 'riempi', 'sticker'. */
  oneShot(name: OneShotName): void {
    const fn = ONE_SHOTS[name];
    if (!fn || !this.enabled) return;
    const ctx = this.unlock();
    if (!ctx || !this.bus) return;
    fn(ctx, this.bus, ctx.currentTime + 0.01);
  }
}

export const sounds = new Sounds();
