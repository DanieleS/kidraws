/**
 * brushes.ts — i "pennelli".
 *
 * Ogni pennello disegna un segmento da un punto al successivo. La pressione
 * della Apple Pencil (`p`, 0..1) modula lo spessore. Nessuno di questi tocca
 * la maschera: il ritaglio dentro i bordi lo fa main.ts, cosi' i pennelli
 * restano semplici.
 */

/** Un campione della penna: dove sta sul foglio e con quanta pressione. */
export interface Point {
  x: number;
  y: number;
  /** pressione 0..1 (dito e mouse usano un valore fisso a metà scala) */
  p: number;
}

export type BrushId =
  | 'pennarello'
  | 'pastello'
  | 'pennello'
  | 'matita'
  | 'spruzzo'
  | 'brillantini';

/** Come si disegna un pennello. Ogni `kind` ha anche la sua ricetta in sounds.ts. */
export type BrushKind = 'marker' | 'crayon' | 'soft' | 'pencil' | 'spray' | 'glitter';

/** Lo strumento attivo: un pennello, oppure uno dei tre che pennelli non sono. */
export type ToolId = BrushId | 'riempi' | 'gomma' | 'sticker';

export interface Brush {
  id: BrushId;
  icon: string;
  name: string;
  /** spessore a pressione 0 e a pressione 1, in pixel di foglio */
  min: number;
  max: number;
  kind: BrushKind;
}

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export const BRUSHES: readonly Brush[] = [
  { id: 'pennarello',  icon: '🖊️', name: 'Pennarello',  min: 16, max: 52,  kind: 'marker' },
  { id: 'pastello',    icon: '🖍️', name: 'Pastello',    min: 26, max: 68,  kind: 'crayon' },
  { id: 'pennello',    icon: '🖌️', name: 'Pennello',    min: 60, max: 150, kind: 'soft' },
  { id: 'matita',      icon: '✏️', name: 'Matita',      min: 9,  max: 24,  kind: 'pencil' },
  { id: 'spruzzo',     icon: '💨', name: 'Spruzzo',     min: 60, max: 150, kind: 'spray' },
  { id: 'brillantini', icon: '✨', name: 'Brillantini', min: 50, max: 130, kind: 'glitter' },
];

/**
 * La chiave e' un `string` e non un `BrushId` di proposito: qui ci si arriva
 * con lo strumento attivo, che puo' anche essere 'gomma' o 'sticker'.
 */
export const BRUSH_BY_ID: ReadonlyMap<string, Brush> = new Map(
  BRUSHES.map((b) => [b.id, b] as const),
);

/** Il pennarello: primo della lista, e il ripiego quando lo strumento non e' un pennello. */
const DEFAULT_BRUSH = BRUSHES[0];

/** Il pennello di uno strumento, col pennarello come ripiego. */
export function brushFor(tool: string): Brush {
  return BRUSH_BY_ID.get(tool) ?? DEFAULT_BRUSH;
}

/** Spessore massimo che il pennello puo' occupare: serve per il dirty rect. */
export function brushRadius(brush: Brush, sizeMul: number): number {
  return (brush.max * sizeMul) / 2 + 6;
}

function widthAt(brush: Brush, p: number, sizeMul: number): number {
  return lerp(brush.min, brush.max, Math.min(1, Math.max(0, p))) * sizeMul;
}

/** Disegna il segmento a -> b. */
export function drawSegment(
  ctx: CanvasRenderingContext2D,
  brush: Brush,
  a: Point,
  b: Point,
  color: string,
  sizeMul: number,
): void {
  const w = widthAt(brush, (a.p + b.p) / 2, sizeMul);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);

  ctx.save();
  switch (brush.kind) {
    case 'marker':  marker(ctx, a, b, color, w); break;
    case 'crayon':  crayon(ctx, a, b, color, w, dist); break;
    case 'soft':    soft(ctx, a, b, color, w, dist); break;
    case 'pencil':  pencil(ctx, a, b, color, w, dist); break;
    case 'spray':   spray(ctx, a, b, color, w, dist); break;
    case 'glitter': glitter(ctx, a, b, color, w, dist); break;
  }
  ctx.restore();
}

function marker(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  if (a.x === b.x && a.y === b.y) {
    // singolo tocco: un puntino, altrimenti non si vede nulla
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(a.x, a.y, w / 2, 0, TAU);
    ctx.fill();
  }
}

function crayon(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number, dist: number): void {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.13;
  const steps = Math.max(1, Math.ceil(dist / 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = lerp(a.x, b.x, t);
    const cy = lerp(a.y, b.y, t);
    for (let k = 0; k < 3; k++) {
      if (Math.random() < 0.22) continue; // grana: qualche buco
      const j = w * 0.26;
      ctx.beginPath();
      ctx.arc(cx + rnd(-j, j), cy + rnd(-j, j), (w / 2) * rnd(0.45, 0.9), 0, TAU);
      ctx.fill();
    }
  }
}

function soft(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number, dist: number): void {
  const steps = Math.max(1, Math.ceil(dist / Math.max(2, w * 0.14)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = lerp(a.x, b.x, t);
    const cy = lerp(a.y, b.y, t);
    const r = w / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, withAlpha(color, 0.1));
    g.addColorStop(0.55, withAlpha(color, 0.06));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }
}

function pencil(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number, dist: number): void {
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x + rnd(-0.7, 0.7), a.y + rnd(-0.7, 0.7));
  ctx.lineTo(b.x + rnd(-0.7, 0.7), b.y + rnd(-0.7, 0.7));
  ctx.stroke();
  // granina della grafite
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = color;
  const dots = Math.ceil(dist / 3);
  for (let i = 0; i < dots; i++) {
    const t = Math.random();
    ctx.beginPath();
    ctx.arc(lerp(a.x, b.x, t) + rnd(-w, w), lerp(a.y, b.y, t) + rnd(-w, w), rnd(0.4, 1.1), 0, TAU);
    ctx.fill();
  }
}

function spray(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number, dist: number): void {
  ctx.fillStyle = color;
  const steps = Math.max(1, Math.ceil(dist / 5));
  const r = w / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = lerp(a.x, b.x, t);
    const cy = lerp(a.y, b.y, t);
    for (let k = 0; k < 12; k++) {
      const ang = Math.random() * TAU;
      const rad = r * Math.sqrt(Math.random());
      ctx.globalAlpha = rnd(0.15, 0.5);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, rnd(1.2, 3), 0, TAU);
      ctx.fill();
    }
  }
}

function glitter(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, w: number, dist: number): void {
  const [h, s, l] = hexToHsl(color);
  const steps = Math.max(1, Math.ceil(dist / 5));
  const r = w / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = lerp(a.x, b.x, t);
    const cy = lerp(a.y, b.y, t);
    for (let k = 0; k < 3; k++) {
      const ang = Math.random() * TAU;
      const rad = r * Math.sqrt(Math.random());
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      const size = rnd(7, 18);
      ctx.globalAlpha = rnd(0.7, 1);
      ctx.fillStyle = `hsl(${(h + rnd(-28, 28) + 360) % 360} ${Math.min(100, s + 20)}% ${Math.min(78, l + 14)}%)`;
      star(ctx, x, y, size);
      ctx.globalAlpha = rnd(0.5, 0.9);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, size * 0.22, 0, TAU);
      ctx.fill();
    }
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.35;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/* ---- colori ---- */

export function withAlpha(hex: string, a: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** [tinta 0..360, saturazione 0..100, luminosita' 0..100] */
function hexToHsl(hex: string): [number, number, number] {
  let { r, g, b } = hexToRgb(hex);
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}
