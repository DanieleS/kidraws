/**
 * main.ts — l'app.
 *
 * Livelli (tutti canvas fuori schermo, stessa risoluzione):
 *   art     linee nere del disegno       (sola lettura, ridisegnate in cima)
 *   paint   il colore messo dalla bimba  (quello che si salva)
 *   stroke  il tratto in corso, grezzo
 *   masked  il tratto in corso ritagliato dentro la regione
 *   view    canvas visibile: bianco + paint + masked + art + adesivi
 *
 * Il vincolo "non sforo fuori dai bordi" nasce dal fatto che la maschera viene
 * scelta al pointerdown e non cambia piu' finche' la penna non si alza.
 */

import { PAGES, THEMES } from './pages.js';
import type { Page } from './pages.js';
import { BRUSHES, brushFor, brushRadius, drawSegment } from './brushes.js';
import type { Point, ToolId } from './brushes.js';
import { STICKERS, drawStickers, stickerAt } from './stickers.js';
import type { Sticker } from './stickers.js';
import { buildRegions, labelAt, regionMask } from './regions.js';
import type { Mask, RegionMap } from './regions.js';
import { sounds } from './sounds.js';
import { saveDrawing, loadDrawing, deleteDrawing } from './storage.js';
import { ctx2d, newCanvas } from './canvas.js';
import type { AppState } from './bridge.js';

const W = 1820;
const H = 1300;
const PAPER = '#fffdf7';

const COLORS: readonly string[] = [
  '#ff4d6d', '#ff7b54', '#ffa62b', '#ffd93d', '#c5e75f', '#4cc86a',
  '#1fc4b8', '#3aa0ff', '#3b5bdb', '#8b5cf6', '#e879f9', '#ff9ecb',
  '#b06a3b', '#f7c9a3', '#a3adb8', '#5b6472', '#111827', '#ffffff',
];

/** Le tre misure del tratto: `mul` moltiplica lo spessore, `dot` e' il pallino nel bottone. */
interface SizeChoice { id: string; mul: number; dot: number }

const SIZES: readonly SizeChoice[] = [
  { id: 'S', mul: 0.55, dot: 14 },
  { id: 'M', mul: 1,    dot: 22 },
  { id: 'L', mul: 1.7,  dot: 32 },
];

/** Un rettangolo del foglio: serve per i dirty rect e per l'annulla. */
interface Rect { x: number; y: number; w: number; h: number }

/** Cosa c'e' sotto la penna adesso. Due casi ben distinti, da qui il `kind`. */
interface StickerDrag {
  kind: 'sticker';
  pointerId: number;
  /** indice dell'adesivo che si sta spostando */
  movingSticker: number;
}
interface StrokeDrag {
  kind: 'stroke';
  pointerId: number;
  /** la maschera scelta all'appoggio: e' lei che tiene il colore dentro i bordi */
  mask: Mask;
  last: Point;
  /** unione dei rettangoli toccati, per sapere cosa riversare e cosa salvare */
  total: Rect | null;
  eraser: boolean;
}
type Drawing = StickerDrag | StrokeDrag;

/** Una mossa da annullare: la fetta di `paint` di prima, e/o gli adesivi di prima. */
interface UndoEntry {
  paint?: { x: number; y: number; data: ImageData };
  stickers?: Sticker[];
}

/** Un elemento della pagina che deve esserci: se manca, l'app non ha senso. */
function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`manca l'elemento #${id} in index.html`);
  return node as T;
}

/* ---------- livelli ---------- */

function layer(): HTMLCanvasElement {
  return newCanvas(W, H);
}

const view = el<HTMLCanvasElement>('canvas');
view.width = W;
view.height = H;
const vctx = ctx2d(view);

const art = layer();
const artCtx = ctx2d(art, { willReadFrequently: true });
const paint = layer();
const paintCtx = ctx2d(paint, { willReadFrequently: true });
const stroke = layer();
const strokeCtx = ctx2d(stroke);
const masked = layer();
const maskedCtx = ctx2d(masked);
let snap: HTMLCanvasElement | null = null; // copia di paint, serve solo per annullare la gomma

/* ---------- stato ---------- */

const state: AppState = {
  page: null,
  tool: 'pennarello',      // id pennello | 'riempi' | 'gomma' | 'sticker'
  color: COLORS[0],
  size: 1,
  sticker: STICKERS[0],
  penOnly: false,
};

let regions: RegionMap | null = null;
const maskCache = new Map<number, Mask>();  // id regione -> maschera (LRU corta)
const undoStack: UndoEntry[] = [];
let undoBytes = 0;
const UNDO_MAX_BYTES = 48 * 1024 * 1024;

let stickersOnPage: Sticker[] = [];
let drawing: Drawing | null = null;
let needsRender = false;

/* ---------- render ---------- */

function invalidate(): void {
  if (needsRender) return;
  needsRender = true;
  requestAnimationFrame(() => {
    needsRender = false;
    render();
  });
}

function render(): void {
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.globalCompositeOperation = 'source-over';
  vctx.fillStyle = PAPER;
  vctx.fillRect(0, 0, W, H);
  vctx.drawImage(paint, 0, 0);
  if (drawing && drawing.kind === 'stroke' && !drawing.eraser) vctx.drawImage(masked, 0, 0);
  vctx.drawImage(art, 0, 0);
  drawStickers(vctx, stickersOnPage);
}

/* ---------- caricamento disegno ---------- */

function loadArtImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Il blob URL e' same-origin, quindi getImageData non viene bloccato.
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        return r.blob();
      })
      .then((blob) => {
        const objUrl = URL.createObjectURL(blob);
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          reject(new Error(`immagine non caricata: ${url}`));
        };
        img.src = objUrl;
      })
      .catch(reject);
  });
}

async function openPage(page: Page): Promise<void> {
  setLoading(true);
  state.page = page;
  const img = await loadArtImage(page.file);

  artCtx.clearRect(0, 0, W, H);
  // Il disegno viene inserito senza deformarlo, centrato: così va bene
  // qualunque proporzione (un A4 verticale scaricato, un quadrato...) e i
  // margini diventano semplicemente parte dello sfondo colorabile.
  const iw = img.naturalWidth || img.width || W;
  const ih = img.naturalHeight || img.height || H;
  const scala = Math.min(W / iw, H / ih);
  const dw = iw * scala;
  const dh = ih * scala;
  artCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  soloInchiostro();
  paintCtx.clearRect(0, 0, W, H);
  strokeCtx.clearRect(0, 0, W, H);
  maskedCtx.clearRect(0, 0, W, H);
  maskCache.clear();
  undoStack.length = 0;
  undoBytes = 0;
  stickersOnPage = [];

  // il flood fill e' la parte pesante: lasciamo respirare il browser
  await new Promise((r) => setTimeout(r, 0));
  regions = buildRegions(art);

  const saved = await loadDrawing(page.id);
  if (saved && saved.blob) {
    try {
      const bmp = await createImageBitmap(saved.blob);
      paintCtx.drawImage(bmp, 0, 0, W, H);
      bmp.close?.();
      stickersOnPage = Array.isArray(saved.stickers) ? saved.stickers : [];
    } catch (err) {
      console.warn('disegno salvato illeggibile', err);
    }
  }

  localStorage.setItem('ultimaPagina', page.id);
  setLoading(false);
  invalidate();
}

/**
 * Tiene solo l'inchiostro del disegno, buttando il fondo.
 *
 * Serve per la line art raster: un PNG scaricato ha il fondo bianco OPACO, e
 * siccome le linee stanno sopra il livello del colore, quel bianco copriva
 * tutto quello che veniva colorato. Qui ogni pixel diventa nero con
 * trasparenza pari a quanto e' scuro: il fondo sparisce, le linee restano e
 * l'antialiasing si conserva.
 *
 * La formula tiene conto dell'alpha di partenza (colore visto su bianco),
 * quindi va bene anche per i nostri SVG, che il fondo trasparente lo hanno
 * gia': per loro e' quasi un'operazione a vuoto.
 */
function soloInchiostro(): void {
  const img = artCtx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const suBianco = lum * a + 255 * (1 - a);
    d[i] = 0;
    d[i + 1] = 0;
    d[i + 2] = 0;
    d[i + 3] = 255 - Math.round(suBianco);
  }
  artCtx.putImageData(img, 0, 0);
}

/* ---------- maschere ---------- */

function getMask(R: RegionMap, id: number): Mask | null {
  const cached = maskCache.get(id);
  if (cached) {
    maskCache.delete(id);
    maskCache.set(id, cached);
    return cached;
  }
  const m = regionMask(R, id, 4);
  if (!m) return null;
  maskCache.set(id, m);
  while (maskCache.size > 5) {
    const oldest = maskCache.keys().next();
    if (oldest.done) break;
    maskCache.delete(oldest.value);
  }
  return m;
}

/* ---------- rettangoli sporchi ---------- */

function clampRect(r: Rect): Rect {
  const x = Math.max(0, Math.floor(r.x));
  const y = Math.max(0, Math.floor(r.y));
  const x2 = Math.min(W, Math.ceil(r.x + r.w));
  const y2 = Math.min(H, Math.ceil(r.y + r.h));
  return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
}

function segmentRect(a: Point, b: Point, pad: number): Rect {
  return clampRect({
    x: Math.min(a.x, b.x) - pad,
    y: Math.min(a.y, b.y) - pad,
    w: Math.abs(b.x - a.x) + pad * 2,
    h: Math.abs(b.y - a.y) + pad * 2,
  });
}

function union(a: Rect | null, b: Rect): Rect {
  if (!a) return b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/**
 * Ritaglia il tratto dentro la regione, ma solo nel rettangolo appena
 * toccato. Il clip e' fondamentale: `destination-in` altrimenti cancellerebbe
 * tutto il resto del canvas.
 */
function updateMasked(rect: Rect, mask: Mask): void {
  if (rect.w === 0 || rect.h === 0) return;
  maskedCtx.save();
  maskedCtx.beginPath();
  maskedCtx.rect(rect.x, rect.y, rect.w, rect.h);
  maskedCtx.clip();
  maskedCtx.clearRect(rect.x, rect.y, rect.w, rect.h);
  maskedCtx.globalCompositeOperation = 'source-over';
  maskedCtx.drawImage(stroke, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  maskedCtx.globalCompositeOperation = 'destination-in';
  maskedCtx.drawImage(mask.canvas, mask.x, mask.y);
  maskedCtx.globalCompositeOperation = 'source-over';
  maskedCtx.restore();
}

/* ---------- annulla ---------- */

function pushUndo(entry: UndoEntry): void {
  if (entry.paint) undoBytes += entry.paint.data.data.byteLength;
  undoStack.push(entry);
  while (undoStack.length > 24 || (undoBytes > UNDO_MAX_BYTES && undoStack.length > 1)) {
    const old = undoStack.shift();
    if (old?.paint) undoBytes -= old.paint.data.data.byteLength;
  }
  refreshTools();
}

function undo(): void {
  const e = undoStack.pop();
  if (!e) return;
  if (e.paint) {
    undoBytes -= e.paint.data.data.byteLength;
    paintCtx.putImageData(e.paint.data, e.paint.x, e.paint.y);
  }
  if (e.stickers) stickersOnPage = e.stickers;
  refreshTools();
  invalidate();
  scheduleSave();
}

function undoEntryForRect(rect: Rect, fromSnapshot: boolean): UndoEntry | null {
  const r = clampRect(rect);
  if (r.w === 0 || r.h === 0) return null;
  const src = fromSnapshot && snap ? ctx2d(snap) : paintCtx;
  return { paint: { x: r.x, y: r.y, data: src.getImageData(r.x, r.y, r.w, r.h) } };
}

/* ---------- input penna ---------- */

function pointFrom(e: PointerEvent): Point {
  const rect = view.getBoundingClientRect();
  let p = e.pressure > 0 ? e.pressure : 0.5;
  if (e.pointerType === 'pen') p = Math.max(0.12, p);
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
    p,
  };
}

function ignorePointer(e: PointerEvent): boolean {
  // Palm rejection: appena vediamo la Pencil, i tocchi delle dita/palmo
  // vengono scartati (si puo' riattivare col pulsantino ✋).
  return state.penOnly && e.pointerType !== 'pen';
}

view.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen' && !state.penOnly) setPenOnly(true, true);
  const R = regions;
  if (ignorePointer(e) || drawing || !R) return;
  e.preventDefault();
  // il contesto audio puo' nascere solo dentro un gesto: e' questo
  sounds.unlock();
  view.setPointerCapture(e.pointerId);
  const pt = pointFrom(e);

  if (state.tool === 'sticker') {
    const idx = stickerAt(stickersOnPage, pt.x, pt.y);
    pushUndo({ stickers: stickersOnPage.map((s) => ({ ...s })) });
    if (idx >= 0) {
      drawing = { kind: 'sticker', pointerId: e.pointerId, movingSticker: idx };
    } else {
      stickersOnPage.push({
        emoji: state.sticker,
        x: pt.x,
        y: pt.y,
        size: 150 * state.size,
        rot: (Math.random() - 0.5) * 0.4,
      });
      drawing = { kind: 'sticker', pointerId: e.pointerId, movingSticker: stickersOnPage.length - 1 };
      sounds.oneShot('sticker');
    }
    invalidate();
    return;
  }

  const id = labelAt(R, pt.x, pt.y);
  if (id === null) return;
  const mask = getMask(R, id);
  if (!mask) return;

  if (state.tool === 'riempi') {
    fillRegion(mask);
    sounds.oneShot('riempi');
    return;
  }

  const eraser = state.tool === 'gomma';
  if (eraser) {
    if (!snap) snap = layer();
    const sctx = ctx2d(snap, { willReadFrequently: true });
    sctx.clearRect(0, 0, W, H);
    sctx.drawImage(paint, 0, 0);
  }

  strokeCtx.clearRect(0, 0, W, H);
  maskedCtx.clearRect(0, 0, W, H);
  const d: StrokeDrag = { kind: 'stroke', pointerId: e.pointerId, mask, last: pt, total: null, eraser };
  drawing = d;
  sounds.strokeStart(state.tool, pt.p);
  extend(d, pt); // un tocco secco deve lasciare un segno
});

view.addEventListener('pointermove', (e) => {
  const d = drawing;
  if (!d || e.pointerId !== d.pointerId) return;
  e.preventDefault();
  if (d.kind === 'sticker') {
    const pt = pointFrom(e);
    const s = stickersOnPage[d.movingSticker];
    s.x = pt.x;
    s.y = pt.y;
    invalidate();
    return;
  }
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  if (events.length) for (const ev of events) extend(d, pointFrom(ev));
  else extend(d, pointFrom(e));
});

for (const type of ['pointerup', 'pointercancel'] as const) {
  view.addEventListener(type, (e) => {
    if (!drawing || e.pointerId !== drawing.pointerId) return;
    e.preventDefault();
    finish();
  });
}

// niente zoom/scroll/menu contestuale mentre si colora
view.addEventListener('contextmenu', (e) => e.preventDefault());
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(t, (e) => e.preventDefault());
}
document.addEventListener('dblclick', (e) => e.preventDefault());

function extend(d: StrokeDrag, pt: Point): void {
  const brush = brushFor(state.tool);
  const pad = brushRadius(brush, state.size);
  const a = d.last;
  // smorziamo un filo il tremolio dei campioni
  const b: Point = { x: a.x + (pt.x - a.x) * 0.72, y: a.y + (pt.y - a.y) * 0.72, p: pt.p };
  drawSegment(strokeCtx, brush, a, b, state.color, state.size);
  const rect = segmentRect(a, b, pad);
  updateMasked(rect, d.mask);
  if (d.eraser) {
    eraseRect(rect);
  }
  d.total = union(d.total, rect);
  d.last = b;
  sounds.strokeMove(Math.hypot(b.x - a.x, b.y - a.y), b.p);
  invalidate();
}

function eraseRect(rect: Rect): void {
  if (rect.w === 0 || rect.h === 0) return;
  paintCtx.save();
  paintCtx.beginPath();
  paintCtx.rect(rect.x, rect.y, rect.w, rect.h);
  paintCtx.clip();
  paintCtx.globalCompositeOperation = 'destination-out';
  paintCtx.drawImage(masked, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  paintCtx.restore();
  strokeCtx.clearRect(rect.x, rect.y, rect.w, rect.h);
  maskedCtx.clearRect(rect.x, rect.y, rect.w, rect.h);
}

function finish(): void {
  const d = drawing;
  drawing = null;
  sounds.strokeEnd();
  if (!d) return;
  if (d.kind === 'sticker') {
    invalidate();
    scheduleSave();
    return;
  }
  if (d.total) {
    const r = clampRect(d.total);
    // per la gomma i pixel "prima" stanno nella copia, paint e' gia' cambiato
    const entry = undoEntryForRect(r, d.eraser);
    if (entry) pushUndo(entry);
    if (!d.eraser) {
      paintCtx.drawImage(masked, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    }
  }
  strokeCtx.clearRect(0, 0, W, H);
  maskedCtx.clearRect(0, 0, W, H);
  invalidate();
  scheduleSave();
}

function fillRegion(mask: Mask): void {
  const entry = undoEntryForRect({ x: mask.x, y: mask.y, w: mask.w, h: mask.h }, false);
  if (entry) pushUndo(entry);
  const tint = newCanvas(mask.w, mask.h);
  const t = ctx2d(tint);
  t.drawImage(mask.canvas, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = state.color;
  t.fillRect(0, 0, mask.w, mask.h);
  paintCtx.drawImage(tint, mask.x, mask.y);
  invalidate();
  scheduleSave();
}

function clearAll(): void {
  const entry: UndoEntry = undoEntryForRect({ x: 0, y: 0, w: W, h: H }, false) ?? {};
  entry.stickers = stickersOnPage.map((s) => ({ ...s }));
  pushUndo(entry);
  paintCtx.clearRect(0, 0, W, H);
  stickersOnPage = [];
  invalidate();
  if (state.page) deleteDrawing(state.page.id);
  scheduleSave();
}

/* ---------- salvataggio automatico ---------- */

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSave(): void {
  const page = state.page;
  if (!page) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const stickers = stickersOnPage.map((s) => ({ ...s }));
    paint.toBlob((blob) => {
      if (blob) saveDrawing(page.id, blob, stickers);
    }, 'image/png');
  }, 1200);
}

/* ---------- esportazione ---------- */

async function exportImage(): Promise<void> {
  render();
  const blob = await new Promise<Blob | null>((r) => view.toBlob(r, 'image/png'));
  if (!blob) return;
  const name = `${state.page ? state.page.id : 'disegno'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Il mio disegno' });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- interfaccia ---------- */

const toolsRow = el('tools');
const colorsRow = el('colors');
const stickerRow = el('stickerbar');
const gallery = el('gallery');

function button(label: string, cls: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = `btn ${cls}`;
  b.type = 'button';
  b.innerHTML = label;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  b.addEventListener('click', onClick);
  return b;
}

function setTool(tool: ToolId): void {
  state.tool = tool;
  stickerRow.classList.toggle('hidden', tool !== 'sticker');
  refreshTools();
}

function setPenOnly(on: boolean, silent = false): void {
  state.penOnly = on;
  refreshTools();
  if (!silent) localStorage.setItem('soloPencil', on ? '1' : '0');
}

let toolButtons: HTMLButtonElement[] = [];
let undoBtn: HTMLButtonElement | null = null;
let penBtn: HTMLButtonElement | null = null;
let audioBtn: HTMLButtonElement | null = null;

function buildTools(): void {
  toolsRow.innerHTML = '';
  toolButtons = [];

  toolsRow.appendChild(button('🖼️', 'ghost', openGallery, 'Scegli disegno'));
  const sep = document.createElement('span');
  sep.className = 'sep';
  toolsRow.appendChild(sep);

  const add = (id: ToolId, icon: string, name: string, cls = ''): void => {
    const b = button(icon, cls, () => setTool(id), name);
    b.dataset.tool = id;
    toolButtons.push(b);
    toolsRow.appendChild(b);
  };
  for (const br of BRUSHES) add(br.id, br.icon, br.name);
  add('riempi', '🪣', 'Riempi tutta l\'area');
  add('gomma', '🧽', 'Gomma');
  add('sticker', '😀', 'Adesivi');

  const spacer = document.createElement('span');
  spacer.className = 'spacer';
  toolsRow.appendChild(spacer);

  undoBtn = button('↩️', 'ghost', undo, 'Annulla');
  toolsRow.appendChild(undoBtn);
  toolsRow.appendChild(button('🗑️', 'ghost', clearAll, 'Ricomincia da capo'));
  toolsRow.appendChild(button('💾', 'ghost', exportImage, 'Salva nelle foto'));
  audioBtn = button('🔊', 'ghost', () => {
    sounds.setEnabled(!sounds.enabled);
    if (sounds.enabled) sounds.oneShot('sticker'); // fa sentire che e' tornato
    refreshTools();
  }, 'Suoni degli strumenti');
  toolsRow.appendChild(audioBtn);
  penBtn = button('✋', 'ghost', () => setPenOnly(!state.penOnly), 'Solo Pencil (ignora le dita)');
  toolsRow.appendChild(penBtn);
}

function buildColors(): void {
  colorsRow.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.dataset.color = c;
    b.setAttribute('aria-label', `colore ${c}`);
    b.addEventListener('click', () => {
      state.color = c;
      if (state.tool === 'gomma' || state.tool === 'sticker') setTool('pennarello');
      refreshTools();
    });
    colorsRow.appendChild(b);
  }
  const spacer = document.createElement('span');
  spacer.className = 'spacer';
  colorsRow.appendChild(spacer);
  for (const s of SIZES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'size';
    b.dataset.size = s.id;
    b.innerHTML = `<i style="width:${s.dot}px;height:${s.dot}px"></i>`;
    b.setAttribute('aria-label', `tratto ${s.id}`);
    b.addEventListener('click', () => {
      state.size = s.mul;
      refreshTools();
    });
    colorsRow.appendChild(b);
  }
}

function buildStickerBar(): void {
  stickerRow.innerHTML = '';
  for (const e of STICKERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sticker';
    b.textContent = e;
    b.dataset.sticker = e;
    b.addEventListener('click', () => {
      state.sticker = e;
      setTool('sticker');
    });
    stickerRow.appendChild(b);
  }
}

function refreshTools(): void {
  for (const b of toolButtons) b.classList.toggle('on', b.dataset.tool === state.tool);
  for (const b of colorsRow.querySelectorAll<HTMLElement>('.swatch')) {
    b.classList.toggle('on', b.dataset.color === state.color);
  }
  for (const b of colorsRow.querySelectorAll<HTMLElement>('.size')) {
    const s = SIZES.find((x) => x.id === b.dataset.size);
    b.classList.toggle('on', s?.mul === state.size);
  }
  for (const b of stickerRow.querySelectorAll<HTMLElement>('.sticker')) {
    b.classList.toggle('on', b.dataset.sticker === state.sticker);
  }
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (penBtn) {
    penBtn.classList.toggle('on', state.penOnly);
    penBtn.innerHTML = state.penOnly ? '✏️' : '✋';
  }
  if (audioBtn) {
    audioBtn.classList.toggle('on', sounds.enabled);
    audioBtn.innerHTML = sounds.enabled ? '🔊' : '🔇';
  }
}

function buildGallery(): void {
  gallery.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'gallery-box';
  const h = document.createElement('h1');
  h.textContent = 'Cosa coloriamo?';
  box.appendChild(h);
  for (const tema of THEMES) {
    const titolo = document.createElement('h2');
    titolo.innerHTML = `<span aria-hidden="true">${tema.icon}</span> ${tema.name}`;
    box.appendChild(titolo);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const p of tema.pages) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      const img = document.createElement('img');
      img.src = p.file;
      img.alt = p.name;
      img.loading = 'lazy';
      card.appendChild(img);
      const label = document.createElement('span');
      label.textContent = p.name;
      card.appendChild(label);
      card.addEventListener('click', () => {
        gallery.classList.add('hidden');
        openPage(p).catch(showError);
      });
      grid.appendChild(card);
    }
    box.appendChild(grid);
  }
  const close = button('Chiudi', 'close', () => gallery.classList.add('hidden'));
  box.appendChild(close);
  gallery.appendChild(box);
}

function openGallery(): void {
  gallery.classList.remove('hidden');
}

function setLoading(on: boolean): void {
  el('loading').classList.toggle('hidden', !on);
}

function showError(err: unknown): void {
  console.error(err);
  setLoading(false);
  const element = el('loading');
  element.textContent = `Ops: ${err instanceof Error ? err.message : String(err)}`;
  element.classList.remove('hidden');
}

/* ---------- avvio ---------- */

buildTools();
buildColors();
buildStickerBar();
buildGallery();
setPenOnly(localStorage.getItem('soloPencil') === '1', true);
setTool('pennarello');
refreshTools();

const lastId = localStorage.getItem('ultimaPagina');
const first = PAGES.find((p) => p.id === lastId) ?? PAGES[0];
openPage(first).catch(showError);

// isSecureContext e' esattamente la condizione che serve: vero su https, su
// localhost e su 127.0.0.1, falso su file:// e su http in rete locale.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// comodo per i test automatici e per smanettare dalla console
window.__pastellandia = {
  state, regions: () => regions, openPage, undo, clearAll, setTool, sounds,
  layers: { view, art, paint, stroke, masked },
  labelAt: (x, y) => (regions ? labelAt(regions, x, y) : null),
  size: { W, H },
};
