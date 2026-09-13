/**
 * brushes.js — i "pennelli".
 *
 * Ogni pennello disegna un segmento da un punto al successivo. La pressione
 * della Apple Pencil (`p`, 0..1) modula lo spessore. Nessuno di questi tocca
 * la maschera: il ritaglio dentro i bordi lo fa main.js, cosi' i pennelli
 * restano semplici.
 */

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);

// `icon` e' il nome dell'icona in icons.js (l'id del pennello, di fatto)
export const BRUSHES = [
  { id: 'pennarello',  icon: 'pennarello',  name: 'Pennarello',  min: 16, max: 52,  kind: 'marker' },
  { id: 'pastello',    icon: 'pastello',    name: 'Pastello',    min: 26, max: 68,  kind: 'crayon' },
  { id: 'pennello',    icon: 'pennello',    name: 'Pennello',    min: 60, max: 150, kind: 'soft' },
  { id: 'matita',      icon: 'matita',      name: 'Matita',      min: 9,  max: 24,  kind: 'pencil' },
  { id: 'spruzzo',     icon: 'spruzzo',     name: 'Spruzzo',     min: 60, max: 150, kind: 'spray' },
  { id: 'brillantini', icon: 'brillantini', name: 'Brillantini', min: 50, max: 130, kind: 'glitter' },
  { id: 'arcobaleno',  icon: 'arcobaleno',  name: 'Arcobaleno',  min: 22, max: 64,  kind: 'rainbow' },
];

export const BRUSH_BY_ID = new Map(BRUSHES.map((b) => [b.id, b]));

/**
 * Quanto lontano dall'asse del tratto puo' finire un pixel, per ogni tipo di
 * pennello: `f` e' in frazioni della larghezza, `add` sono pixel fissi.
 *
 * Non e' un dettaglio estetico, e' quello che decide il *dirty rect*: tutto
 * cio' che cade fuori dal rettangolo non viene mai ritagliato dentro la
 * regione, quindi sparisce dal disegno finale. La matita e' il caso peggiore,
 * perche' sparpaglia la grana della grafite fino a `w` di distanza (vedi
 * `pencil`), non a `w/2` come il tratto pieno.
 */
const REACH = {
  marker:  { f: 0.5,  add: 6 },
  crayon:  { f: 0.72, add: 6 },   // arc spostati di 0.26w, raggio fino a 0.45w
  soft:    { f: 0.5,  add: 6 },
  pencil:  { f: 1,    add: 8 },   // grana sparsa di +/- w, pallini fino a 1.1
  spray:   { f: 0.5,  add: 9 },   // pallini fino a 3 px oltre il bordo
  glitter: { f: 0.5,  add: 20 },  // le stelline arrivano a 18 px
  rainbow: { f: 0.5,  add: 6 },
};

/** Quanto il pennello puo' sbordare dall'asse del tratto: serve per il dirty rect. */
export function brushRadius(brush, sizeMul) {
  const reach = REACH[brush.kind] || REACH.marker;
  return brush.max * sizeMul * reach.f + reach.add;
}

function widthAt(brush, p, sizeMul) {
  return lerp(brush.min, brush.max, Math.min(1, Math.max(0, p))) * sizeMul;
}

/**
 * Disegna il segmento a -> b.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,p:number}} a
 * @param {{x:number,y:number,p:number}} b
 */
export function drawSegment(ctx, brush, a, b, color, sizeMul) {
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
    case 'rainbow': rainbow(ctx, a, b, w); break;
  }
  ctx.restore();
}

function marker(ctx, a, b, color, w) {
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

function crayon(ctx, a, b, color, w, dist) {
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

function soft(ctx, a, b, color, w, dist) {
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

function pencil(ctx, a, b, color, w, dist) {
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

function spray(ctx, a, b, color, w, dist) {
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

function glitter(ctx, a, b, color, w, dist) {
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

/**
 * Arcobaleno: il colore non si sceglie, lo decide il punto del foglio. La
 * tonalita' cresce lungo la diagonale, quindi un'area riempita a tratti
 * viene a strisce colorate come un arcobaleno vero, e due tratti vicini hanno
 * colori vicini (se dipendesse dal tempo, ripassando verrebbe un pasticcio).
 */
export function rainbowHue(x, y) {
  return (((x + y) * 0.3) % 360 + 360) % 360;
}

function rainbow(ctx, a, b, w) {
  const hue = rainbowHue((a.x + b.x) / 2, (a.y + b.y) / 2);
  const color = `hsl(${hue.toFixed(0)} 92% 58%)`;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  if (a.x === b.x && a.y === b.y) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(a.x, a.y, w / 2, 0, TAU);
    ctx.fill();
  }
}

function star(ctx, x, y, r) {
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

export function withAlpha(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function hexToHsl(hex) {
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
