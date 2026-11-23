/**
 * main.js — l'app.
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
import { BRUSHES, BRUSH_BY_ID, brushRadius, drawSegment } from './brushes.js';
import { STICKERS, drawStickers, stickerAt } from './stickers.js';
import { buildRegions, labelAt, regionMask } from './regions.js';
import { sounds } from './sounds.js';
import { music } from './music.js';
import { saveDrawing, loadDrawing, deleteDrawing } from './storage.js';
import { icon } from './icons.js';
import { toolArt } from './tool-art.js';
import { loadArtImage, drawArtCentered, soloInchiostro } from './art.js';
import { coverUrl } from './covers.js';

const W = 1820;
const H = 1300;
const PAPER = '#fffdf7';

// venti colori, quattro per fila: cinque file che stanno tutte sotto gli
// occhi senza scorrere (su un iPad in orizzontale)
const COLORS = [
  '#ff4d6d', '#ff7b54', '#ffa62b', '#ffd93d',
  '#c5e75f', '#4cc86a', '#1fc4b8', '#9edcff',
  '#3aa0ff', '#3b5bdb', '#8b5cf6', '#c4b5fd',
  '#e879f9', '#ff9ecb', '#f7c9a3', '#b06a3b',
  '#a3adb8', '#5b6472', '#111827', '#ffffff',
];
const SIZES = [
  { id: 'S', mul: 0.55, dot: 8 },
  { id: 'M', mul: 1,    dot: 13 },
  { id: 'L', mul: 1.7,  dot: 18 },
];

/* ---------- livelli ---------- */

function layer() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

const view = document.getElementById('canvas');
view.width = W;
view.height = H;
const vctx = view.getContext('2d');

const art = layer();
const artCtx = art.getContext('2d', { willReadFrequently: true });
const paint = layer();
const paintCtx = paint.getContext('2d', { willReadFrequently: true });
const stroke = layer();
const strokeCtx = stroke.getContext('2d');
const masked = layer();
const maskedCtx = masked.getContext('2d');
let snap = null; // copia di paint, serve solo per annullare la gomma

/* ---------- stato ---------- */

const state = {
  page: null,
  tool: 'pennarello',      // id pennello | 'riempi' | 'gomma' | 'sticker'
  color: COLORS[0],
  size: 1,
  sticker: STICKERS[0],
  penOnly: false,
};

let regions = null;
const maskCache = new Map();  // id regione -> maschera (LRU corta)
const undoStack = [];
let undoBytes = 0;
const UNDO_MAX_BYTES = 48 * 1024 * 1024;

let stickersOnPage = [];
let drawing = null;   // { pointerId, mask, last, total, eraser }

/* ---------- render ---------- */

/**
 * Il lavoro pesante (ritaglio nella maschera + composizione a video) succede
 * una volta per fotogramma, non una volta per campione della penna.
 *
 * La Apple Pencil manda ~240 campioni al secondo: prima ognuno faceva un giro
 * completo di clip + `destination-in` + ridisegno di tutta la pagina, cioe'
 * quattro volte il lavoro necessario a ogni fotogramma. Ora `extend` si limita
 * a mettere l'inchiostro sul livello `stroke` e ad allargare il rettangolo
 * sporco; il resto lo fa `frame()`.
 */
let needsRender = false;
let dirty = null;      // rettangolo da ricomporre a video (null = niente)
let dirtyAll = false;  // qualcosa di non localizzabile: si ridisegna tutto
let pending = null;    // tratto disegnato ma non ancora ritagliato nella regione

/** @param {?{x:number,y:number,w:number,h:number}} rect null = tutta la pagina */
function markDirty(rect) {
  if (rect) dirty = union(dirty, rect);
  else dirtyAll = true;
}

function invalidate(rect) {
  markDirty(rect);
  if (needsRender) return;
  needsRender = true;
  requestAnimationFrame(frame);
}

function frame() {
  needsRender = false;
  flushStroke();
  render();
}

/** Ritaglia dentro la regione tutto il tratto accumulato da un fotogramma. */
function flushStroke() {
  if (!drawing || !pending) return;
  const rect = clampRect(pending);
  pending = null;
  if (rect.w === 0 || rect.h === 0) return;
  updateMasked(rect, drawing.mask);
  if (drawing.eraser) eraseRect(rect);
  markDirty(rect); // siamo gia' dentro il fotogramma: basta allargare il rettangolo
}

function render() {
  const full = dirtyAll || !dirty;
  const r = full ? { x: 0, y: 0, w: W, h: H } : clampRect(dirty);
  dirty = null;
  dirtyAll = false;
  if (r.w === 0 || r.h === 0) return;

  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.save();
  if (!full) {
    vctx.beginPath();
    vctx.rect(r.x, r.y, r.w, r.h);
    vctx.clip();
  }
  vctx.globalCompositeOperation = 'source-over';
  vctx.fillStyle = PAPER;
  vctx.fillRect(r.x, r.y, r.w, r.h);
  vctx.drawImage(paint, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  if (drawing && !drawing.eraser) vctx.drawImage(masked, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  vctx.drawImage(art, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  drawStickers(vctx, stickersOnPage, full ? null : r);
  vctx.restore();
}

/** Ricompone tutta la pagina subito: serve prima di leggere il canvas. */
function renderAll() {
  dirtyAll = true;
  render();
}

/* ---------- caricamento disegno ---------- */

/**
 * Apre un disegno sul foglio. Con `show: false` lo prepara soltanto, senza
 * mostrare il foglio: e' quello che si fa all'avvio con l'ultimo disegno,
 * cosi' "Continua" e' istantaneo mentre lei guarda i temi.
 */
async function openPage(page, { show = true } = {}) {
  if (!page.theme) {
    const nota = PAGES.find((p) => p.id === page.id);
    if (nota) page = { ...nota, ...page, theme: nota.theme };
  }
  if (show) showScreen('foglio');
  // e' gia' sul foglio: niente da ricaricare
  if (state.page && state.page.id === page.id && regions) return;
  if (show) setLoading(true);
  state.page = page;
  const img = await loadArtImage(page.file);

  // Il disegno viene inserito senza deformarlo, centrato: così va bene
  // qualunque proporzione (un A4 verticale scaricato, un quadrato...) e i
  // margini diventano semplicemente parte dello sfondo colorabile.
  drawArtCentered(artCtx, img, W, H);
  soloInchiostro(artCtx, W, H);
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

/* ---------- maschere ---------- */

function getMask(id) {
  let m = maskCache.get(id);
  if (m) {
    maskCache.delete(id);
    maskCache.set(id, m);
    return m;
  }
  m = regionMask(regions, id, 4);
  maskCache.set(id, m);
  while (maskCache.size > 5) maskCache.delete(maskCache.keys().next().value);
  return m;
}

/* ---------- rettangoli sporchi ---------- */

function clampRect(r) {
  const x = Math.max(0, Math.floor(r.x));
  const y = Math.max(0, Math.floor(r.y));
  const x2 = Math.min(W, Math.ceil(r.x + r.w));
  const y2 = Math.min(H, Math.ceil(r.y + r.h));
  return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
}

function segmentRect(a, b, pad) {
  return clampRect({
    x: Math.min(a.x, b.x) - pad,
    y: Math.min(a.y, b.y) - pad,
    w: Math.abs(b.x - a.x) + pad * 2,
    h: Math.abs(b.y - a.y) + pad * 2,
  });
}

function union(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/**
 * Ritaglia il tratto dentro la regione, ma solo nel rettangolo appena
 * toccato. Il clip e' fondamentale: `destination-in` altrimenti cancellerebbe
 * tutto il resto del canvas.
 */
function updateMasked(rect, mask) {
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

function pushUndo(entry) {
  if (entry.paint) undoBytes += entry.paint.data.data.byteLength;
  undoStack.push(entry);
  while (undoStack.length > 24 || (undoBytes > UNDO_MAX_BYTES && undoStack.length > 1)) {
    const old = undoStack.shift();
    if (old.paint) undoBytes -= old.paint.data.data.byteLength;
  }
  refreshTools();
}

function undo() {
  const e = undoStack.pop();
  if (!e) return;
  let rect = null;
  if (e.paint) {
    undoBytes -= e.paint.data.data.byteLength;
    paintCtx.putImageData(e.paint.data, e.paint.x, e.paint.y);
    rect = { x: e.paint.x, y: e.paint.y, w: e.paint.data.width, h: e.paint.data.height };
  }
  // gli adesivi si spostano dove vogliono: li' non sappiamo cosa e' cambiato
  if (e.stickers) {
    stickersOnPage = e.stickers;
    rect = null;
  }
  refreshTools();
  invalidate(rect);
  scheduleSave();
}

function undoEntryForRect(rect, fromSnapshot) {
  const r = clampRect(rect);
  if (r.w === 0 || r.h === 0) return null;
  const src = fromSnapshot ? snap.getContext('2d') : paintCtx;
  return { paint: { x: r.x, y: r.y, data: src.getImageData(r.x, r.y, r.w, r.h) } };
}

/* ---------- input penna ---------- */

function pointFrom(e) {
  const rect = view.getBoundingClientRect();
  let p = e.pressure > 0 ? e.pressure : 0.5;
  if (e.pointerType === 'pen') p = Math.max(0.12, p);
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
    p,
  };
}

function ignorePointer(e) {
  // Palm rejection: appena vediamo la Pencil, i tocchi delle dita/palmo
  // vengono scartati (si puo' riattivare col pulsantino ✋).
  return state.penOnly && e.pointerType !== 'pen';
}

view.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen' && !state.penOnly) setPenOnly(true, true);
  if (ignorePointer(e) || !regions) return;
  if (drawing) {
    // C'e' ancora un tratto "in corso". Se questo e' un secondo dito appoggiato
    // mentre il primo disegna davvero, si ignora (palmo, altro dito). In ogni
    // altro caso il pointerup del tratto precedente si e' perso (succede su
    // Safari con tratti rapidi): si chiude quello e si parte col nuovo, invece
    // di buttare via il tocco. Prima si scartava, e con la Pencil ne
    // atterrava uno su due.
    if (e.isPrimary === false && e.pointerId !== drawing.pointerId) return;
    finish();
  }
  e.preventDefault();
  // il contesto audio puo' nascere solo dentro un gesto: e' questo
  sounds.unlock();
  // un tocco velocissimo puo' essere gia' finito quando arriviamo qui: la
  // cattura fallisce, ma il tratto (almeno il puntino) va messo lo stesso
  try { view.setPointerCapture(e.pointerId); } catch { /* puntatore gia' via */ }
  const pt = pointFrom(e);

  if (state.tool === 'sticker') {
    const idx = stickerAt(stickersOnPage, pt.x, pt.y);
    pushUndo({ stickers: stickersOnPage.map((s) => ({ ...s })) });
    if (idx >= 0) {
      drawing = { pointerId: e.pointerId, movingSticker: idx };
    } else {
      stickersOnPage.push({
        emoji: state.sticker,
        x: pt.x,
        y: pt.y,
        size: 150 * state.size,
        rot: (Math.random() - 0.5) * 0.4,
      });
      drawing = { pointerId: e.pointerId, movingSticker: stickersOnPage.length - 1 };
      sounds.oneShot('sticker');
    }
    invalidate();
    return;
  }

  // la gomma toglie anche gli adesivi: un tocco sopra e via (con annulla)
  if (state.tool === 'gomma') {
    const idx = stickerAt(stickersOnPage, pt.x, pt.y);
    if (idx >= 0) {
      pushUndo({ stickers: stickersOnPage.map((s) => ({ ...s })) });
      stickersOnPage.splice(idx, 1);
      sounds.oneShot('sticker');
      invalidate();
      scheduleSave();
      return;
    }
  }

  const id = labelAt(regions, pt.x, pt.y);
  if (id === null) return;
  const mask = getMask(id);

  if (state.tool === 'riempi') {
    fillRegion(mask);
    sounds.oneShot('riempi');
    ripple(e.clientX, e.clientY, state.color);
    return;
  }

  const eraser = state.tool === 'gomma';
  if (eraser) {
    if (!snap) snap = layer();
    const sctx = snap.getContext('2d', { willReadFrequently: true });
    sctx.clearRect(0, 0, W, H);
    sctx.drawImage(paint, 0, 0);
  }

  strokeCtx.clearRect(0, 0, W, H);
  maskedCtx.clearRect(0, 0, W, H);
  pending = null;
  drawing = { pointerId: e.pointerId, mask, last: pt, total: null, eraser };
  sounds.strokeStart(state.tool, pt.p);
  extend(pt); // un tocco secco deve lasciare un segno
});

view.addEventListener('pointermove', (e) => {
  if (!drawing || e.pointerId !== drawing.pointerId) return;
  e.preventDefault();
  if (drawing.movingSticker !== undefined) {
    const pt = pointFrom(e);
    const s = stickersOnPage[drawing.movingSticker];
    s.x = pt.x;
    s.y = pt.y;
    invalidate();
    return;
  }
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  if (events.length) for (const ev of events) extend(pointFrom(ev));
  else extend(pointFrom(e));
});

// `lostpointercapture` e' la rete di sicurezza: se il browser ci toglie il
// puntatore senza un pointerup pulito, il tratto si chiude comunque
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  view.addEventListener(type, (e) => {
    if (!drawing || e.pointerId !== drawing.pointerId) return;
    if (e.cancelable) e.preventDefault();
    finish();
  });
}

// niente zoom/scroll/menu contestuale mentre si colora
view.addEventListener('contextmenu', (e) => e.preventDefault());
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(t, (e) => e.preventDefault());
}
document.addEventListener('dblclick', (e) => e.preventDefault());

function extend(pt) {
  const brush = BRUSH_BY_ID.get(state.tool) || BRUSH_BY_ID.get('pennarello');
  const pad = brushRadius(brush, state.size);
  const a = drawing.last;
  // smorziamo un filo il tremolio dei campioni
  const b = { x: a.x + (pt.x - a.x) * 0.72, y: a.y + (pt.y - a.y) * 0.72, p: pt.p };
  drawSegment(strokeCtx, brush, a, b, state.color, state.size);
  const rect = segmentRect(a, b, pad);
  // il ritaglio nella regione costa caro: lo accorpiamo e lo facciamo una
  // volta sola nel prossimo fotogramma (vedi flushStroke)
  pending = union(pending, rect);
  drawing.total = union(drawing.total, rect);
  drawing.last = b;
  sounds.strokeMove(Math.hypot(b.x - a.x, b.y - a.y), b.p);
  invalidate(rect);
}

function eraseRect(rect) {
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

function finish() {
  flushStroke(); // l'ultimo pezzo di tratto non e' ancora passato dalla maschera
  const d = drawing;
  drawing = null;
  sounds.strokeEnd();
  if (d.movingSticker !== undefined) {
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
    invalidate(r);
  }
  strokeCtx.clearRect(0, 0, W, H);
  maskedCtx.clearRect(0, 0, W, H);
  scheduleSave();
}

function fillRegion(mask) {
  const entry = undoEntryForRect({ x: mask.x, y: mask.y, w: mask.w, h: mask.h }, false);
  if (entry) pushUndo(entry);
  const tint = document.createElement('canvas');
  tint.width = mask.w;
  tint.height = mask.h;
  const t = tint.getContext('2d');
  t.drawImage(mask.canvas, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = state.color;
  t.fillRect(0, 0, mask.w, mask.h);
  paintCtx.drawImage(tint, mask.x, mask.y);
  invalidate({ x: mask.x, y: mask.y, w: mask.w, h: mask.h });
  scheduleSave();
}

function clearAll() {
  const entry = undoEntryForRect({ x: 0, y: 0, w: W, h: H }, false) || {};
  entry.stickers = stickersOnPage.map((s) => ({ ...s }));
  pushUndo(entry);
  paintCtx.clearRect(0, 0, W, H);
  stickersOnPage = [];
  invalidate();
  if (state.page) deleteDrawing(state.page.id);
  scheduleSave();
}

/**
 * Il cestino chiede prima. Un dito di tre anni ci finisce sopra per sbaglio,
 * e vedersi sparire il disegno e' un dramma (annulla c'e', ma lei non lo sa).
 * Le due risposte hanno un'emoji grande: si capiscono anche senza leggere.
 */
const confirmBox = document.getElementById('confirm');
function askClear() {
  if (undoStack.length === 0 && stickersOnPage.length === 0 && paintIsEmpty()) return;
  confirmBox.classList.remove('hidden');
}
document.getElementById('confirm-no').addEventListener('click', () => confirmBox.classList.add('hidden'));
document.getElementById('confirm-yes').addEventListener('click', () => {
  confirmBox.classList.add('hidden');
  clearAll();
});
confirmBox.addEventListener('click', (e) => {
  if (e.target === confirmBox) confirmBox.classList.add('hidden');
});

/** Il foglio e' bianco? Cosi' il cestino su un foglio vuoto non chiede niente. */
function paintIsEmpty() {
  const d = paintCtx.getImageData(0, 0, W, H).data;
  for (let i = 3; i < d.length; i += 64) if (d[i]) return false;
  return true;
}

/* ---------- feedback: onda e festa ---------- */

/** Un cerchio del colore scelto che si allarga da dove ha toccato il dito. */
function ripple(cx, cy, color) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div');
  el.className = 'ripple';
  el.style.left = `${cx}px`;
  el.style.top = `${cy}px`;
  el.style.setProperty('--c', color === '#ffffff' ? '#ffd978' : color);
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

const FESTA = ['🎉', '⭐', '✨', '🌈', '💖', '🎈', '🌟', '🎊'];
/** Coriandoli dal cielo: il disegno e' salvato, e' una festa. */
function festa() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.getElementById('festa');
  box.innerHTML = '';
  for (let i = 0; i < 34; i++) {
    const s = document.createElement('span');
    s.textContent = FESTA[Math.floor(Math.random() * FESTA.length)];
    s.style.setProperty('--x', `${Math.random() * 100}%`);
    s.style.setProperty('--d', `${1.6 + Math.random() * 1.2}s`);
    s.style.setProperty('--ritardo', `${Math.random() * 0.6}s`);
    s.style.setProperty('--r', `${(Math.random() - 0.5) * 900}deg`);
    s.style.setProperty('--s', `${26 + Math.random() * 22}px`);
    box.appendChild(s);
  }
  setTimeout(() => { box.innerHTML = ''; }, 3600);
}

/* ---------- salvataggio automatico ---------- */

let saveTimer = null;
function scheduleSave() {
  if (!state.page) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const id = state.page.id;
    const stickers = stickersOnPage.map((s) => ({ ...s }));
    paint.toBlob((blob) => {
      if (blob) saveDrawing(id, blob, stickers);
    }, 'image/png');
  }, 1200);
}

/* ---------- esportazione ---------- */

async function exportImage() {
  renderAll();
  const blob = await new Promise((r) => view.toBlob(r, 'image/png'));
  if (!blob) return;
  const name = `${state.page ? state.page.id : 'disegno'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Il mio disegno' });
      festa();
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  festa();
}

/* ---------- interfaccia ---------- */

const toolsRow = document.getElementById('tools');
const colorsRow = document.getElementById('colors');
const sizesRow = document.getElementById('sizes');
const stickerRow = document.getElementById('stickerbar');
const paletteBox = document.getElementById('palette');
const paletteLabel = document.getElementById('palette-label');
const barTop = document.getElementById('bartop');
const barActions = document.getElementById('baractions');
const barScroll = document.getElementById('barscroll');
const barWrap = document.getElementById('barwrap');
const scrollHint = document.getElementById('scrollhint');

function button(label, cls, onClick, title) {
  const b = document.createElement('button');
  b.className = cls;
  b.type = 'button';
  b.innerHTML = label;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Con gli adesivi il colore non serve (l'emoji ha i suoi), quindi la fila
 * degli adesivi prende il posto dei colori invece di aggiungere una riga.
 */
function setTool(tool) {
  const prima = state.tool;
  state.tool = tool;
  const adesivi = tool === 'sticker';
  stickerRow.classList.toggle('hidden', !adesivi);
  colorsRow.classList.toggle('hidden', adesivi);
  paletteLabel.textContent = adesivi ? 'Adesivi' : 'Colori';
  refreshTools();
  updateScrollHints();
  // il cambio di tavolozza va visto: se e' fuori schermo, portalo sotto gli occhi
  if (adesivi !== (prima === 'sticker')) scrollBarTo(paletteBox);
}

function setPenOnly(on, silent) {
  state.penOnly = on;
  refreshTools();
  if (!silent) localStorage.setItem('soloPencil', on ? '1' : '0');
}

/* ---------- schermo intero ---------- */

/**
 * "Schermo intero" ha due facce: se l'app e' stata aggiunta alla Home
 * dell'iPad ci pensa il manifest (display: fullscreen) e non c'e' niente da
 * fare; nel browser serve la Fullscreen API, che pero' vuole per forza un
 * gesto dell'utente. Quindi: pulsante ⛶ sempre disponibile, piu' un tentativo
 * automatico al primo tocco. Se qualcuno esce di proposito, non insistiamo.
 */
const root = document.documentElement;
const fsSupported = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const fsStandalone = () =>
  window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
  window.navigator.standalone === true;
const fsActive = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

function fsEnter() {
  try {
    const p = root.requestFullscreen
      ? root.requestFullscreen({ navigationUI: 'hide' })
      : root.webkitRequestFullscreen?.();
    if (p && p.catch) p.catch(() => {});
  } catch { /* il browser puo' dire di no: pazienza */ }
}

function fsLeave() {
  try {
    const p = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.();
    if (p && p.catch) p.catch(() => {});
  } catch { /* idem */ }
}

function toggleFullscreen() {
  const vai = !fsActive();
  localStorage.setItem('schermoIntero', vai ? '1' : '0');
  fsChiesto = true;
  fsUscitaVoluta = !vai;
  if (vai) fsEnter();
  else fsLeave();
}

let fsChiesto = false;
let fsUscitaVoluta = false;
function fullscreenAlPrimoTocco() {
  if (fsChiesto || !fsSupported || fsActive() || fsStandalone()) return;
  if (localStorage.getItem('schermoIntero') === '0') return;
  fsChiesto = true;
  fsEnter();
}
// al *rilascio*, non al tocco: cosi' il primo tratto lo finisce in pace, senza
// che la pagina gli cambi dimensione sotto la penna
document.addEventListener('pointerup', fullscreenAlPrimoTocco);

/*
 * Sull'iPad ogni browser e' WebKit (Chrome compreso), e WebKit mette sopra la
 * pagina a schermo intero un gesto di sistema: un colpo di dito verso il basso
 * e si esce. E' un riconoscitore di UIKit, non un evento della pagina, quindi
 * ne' preventDefault ne' touch-action lo fermano; e per un'app di disegno un
 * tratto veloce all'ingiu' e' la cosa piu' normale del mondo.
 * Non potendo impedirlo, lo ripariamo: se si esce senza passare dal pulsante
 * ⛶, al prossimo dito alzato si rientra. Il pulsante resta l'unico modo per
 * uscire davvero (e quella scelta viene ricordata).
 */
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(ev, () => {
    if (!fsActive()) {
      if (!fsUscitaVoluta) fsChiesto = false;
      fsUscitaVoluta = false;
    }
    refreshTools();
    updateScrollHints();
  });
}

/* ---------- la barra scorre, e si deve vedere ---------- */

function updateScrollHints() {
  const max = barScroll.scrollHeight - barScroll.clientHeight;
  const su = barScroll.scrollTop > 4;
  const giu = barScroll.scrollTop < max - 4;
  barWrap.classList.toggle('more-up', su);
  barWrap.classList.toggle('more-down', giu);
  // se non c'e' proprio niente da scorrere la freccia sparisce e lascia il
  // posto ai bottoni; se c'e' ma siamo gia' in fondo resta invisibile al suo
  // posto, cosi' la barra non balla
  scrollHint.classList.toggle('gone', max <= 4);
  scrollHint.classList.toggle('invisible', !su && !giu);
  const versoSu = su && !giu;
  scrollHint.classList.toggle('up', versoSu);
  scrollHint.innerHTML = icon(versoSu ? 'su' : 'giu', 16, 2.8);
  scrollHint.setAttribute('aria-label', versoSu ? 'Torna in cima' : 'Scorri per vedere il resto');
}

scrollHint.addEventListener('click', () => {
  const passo = Math.max(120, barScroll.clientHeight * 0.7);
  scrollBarBy(scrollHint.classList.contains('up') ? -passo : passo);
});
barScroll.addEventListener('scroll', updateScrollHints, { passive: true });
// se il dito (o la rotella) prende in mano la barra, la nostra animazione si
// fa da parte: comanda l'utente
for (const ev of ['pointerdown', 'touchstart', 'wheel']) {
  barScroll.addEventListener(ev, () => {
    if (scrollAnim) cancelAnimationFrame(scrollAnim);
    scrollAnim = null;
  }, { passive: true });
}
window.addEventListener('resize', updateScrollHints);
if (window.ResizeObserver) new ResizeObserver(updateScrollHints).observe(barScroll);

/**
 * Lo scorrimento lo animiamo a mano invece di usare `behavior: 'smooth'`.
 * Motivo: il browser annulla le animazioni di scorrimento quando arriva un
 * gesto dell'utente, e qui il gesto c'e' sempre (il dito che tocca la
 * freccia), quindi lo scorrimento morbido non partirebbe mai.
 */
let scrollAnim = null;
function scrollBarBy(delta) {
  const da = barScroll.scrollTop;
  const max = Math.max(0, barScroll.scrollHeight - barScroll.clientHeight);
  const a = Math.min(max, Math.max(0, da + delta));
  if (scrollAnim) cancelAnimationFrame(scrollAnim);
  scrollAnim = null;
  if (a === da) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    barScroll.scrollTop = a;
    return;
  }
  const t0 = performance.now();
  const durata = 260;
  const passo = (t) => {
    const k = Math.min(1, (t - t0) / durata);
    const e = k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2; // ease-in-out
    barScroll.scrollTop = da + (a - da) * e;
    scrollAnim = k < 1 ? requestAnimationFrame(passo) : null;
  };
  scrollAnim = requestAnimationFrame(passo);
}

/** Porta un pezzo della barra in cima alla parte visibile. */
function scrollBarTo(el) {
  const r = el.getBoundingClientRect();
  const c = barScroll.getBoundingClientRect();
  scrollBarBy(r.top - c.top - 6);
}

/** Una spintarella all'avvio: la barra si muove da sola, cosi' si capisce. */
function peekScroll() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (barScroll.scrollHeight <= barScroll.clientHeight + 8) return;
  scrollBarBy(52);
  setTimeout(() => scrollBarBy(-52), 620);
}

/* ---------- costruzione della barra ---------- */

let toolButtons = [];
let undoBtn = null;
let penBtn = null;
let audioBtn = null;
let musicBtn = null;
let fsBtn = null;

const ICO = 24;   // le icone dei bottoni di servizio

const gearBtn = document.getElementById('gear');
const altroBox = document.getElementById('altro');

/** Il pannello delle cose da grandi: si apre e si chiude con l'ingranaggio. */
function setAltro(open) {
  altroBox.classList.toggle('hidden', !open);
  gearBtn.classList.toggle('on', open);
  gearBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
gearBtn.innerHTML = icon('ingranaggio', 24, 2.4);
gearBtn.addEventListener('click', () => setAltro(altroBox.classList.contains('hidden')));
// un tocco fuori dal pannello lo chiude (anche sul foglio: e' un tocco "perso",
// ma meglio di un pannello che resta aperto sopra il disegno)
document.addEventListener('pointerdown', (e) => {
  if (altroBox.classList.contains('hidden')) return;
  if (altroBox.contains(e.target) || gearBtn.contains(e.target)) return;
  setAltro(false);
}, true);

function buildBarTop() {
  // La macchina fotografica stava qui, in cima alla barra. Ma su iPad
  // "salva" apre il foglio di condivisione di iOS (AirDrop, Messaggi...):
  // roba da grandi. Adesso sta dietro l'ingranaggio, e qui gli strumenti
  // ci stanno tutti senza scorrere.
  barTop.innerHTML = '';
}

/** Anche la colonna degli strumenti puo' scorrere: sfuma dal lato dove c'e' altro. */
function updateToolsFade() {
  const max = toolsRow.scrollHeight - toolsRow.clientHeight;
  toolsRow.classList.toggle('more-up', toolsRow.scrollTop > 4);
  toolsRow.classList.toggle('more-down', toolsRow.scrollTop < max - 4);
}
toolsRow.addEventListener('scroll', updateToolsFade, { passive: true });
window.addEventListener('resize', updateToolsFade);
if (window.ResizeObserver) new ResizeObserver(updateToolsFade).observe(toolsRow);

function buildTools() {
  toolsRow.innerHTML = '';
  toolButtons = [];
  const add = (id, name) => {
    const b = button(toolArt(id), 'tool', () => setTool(id), name);
    b.dataset.tool = id;
    toolButtons.push(b);
    toolsRow.appendChild(b);
  };
  for (const br of BRUSHES) add(br.id, br.name);
  add('riempi', 'Riempi tutta l\'area');
  add('gomma', 'Gomma');
  add('sticker', 'Adesivi');
}

function buildActions() {
  // in fondo alla colonna degli strumenti: annulla e "torna ai disegni"
  // (la galleria porta ai disegni dello stesso tema: un passo indietro, non due)
  barActions.innerHTML = '';
  undoBtn = button(icon('annulla', 30, 2.8), 'btn act undo', undo, 'Annulla');
  barActions.appendChild(undoBtn);
  barActions.appendChild(button(icon('galleria', 30, 2.6), 'btn act back',
    () => { setAltro(false); showTema(themeOf(state.page).id); }, 'Scegli disegno'));

  // dietro l'ingranaggio
  altroBox.innerHTML = '';
  const voce = (btn, testo) => {
    const riga = document.createElement('div');
    riga.className = 'voce';
    riga.appendChild(btn);
    const t = document.createElement('span');
    t.textContent = testo;
    riga.appendChild(t);
    altroBox.appendChild(riga);
  };
  voce(button(icon('salva', ICO), 'btn act', () => { setAltro(false); exportImage(); }, 'Salva nelle foto'), 'Salva nelle Foto');
  voce(button(icon('cestino', ICO), 'btn act', () => { setAltro(false); askClear(); }, 'Ricomincia da capo'), 'Ricomincia');
  audioBtn = button(icon('suoni', ICO), 'btn act', () => {
    sounds.setEnabled(!sounds.enabled);
    if (sounds.enabled) sounds.oneShot('sticker'); // fa sentire che e' tornato
    refreshTools();
  }, 'Suoni degli strumenti');
  voce(audioBtn, 'Suoni');
  musicBtn = button(icon('musica', ICO), 'btn act', () => {
    // il click e' un gesto dell'utente: e' qui che la musica puo' partire
    music.setEnabled(!music.enabled);
    refreshTools();
  }, 'Musica di sottofondo');
  voce(musicBtn, 'Musica');
  penBtn = button(icon('mano', ICO), 'btn act', () => setPenOnly(!state.penOnly), 'Solo Pencil (ignora le dita)');
  voce(penBtn, 'Solo Pencil');
  if (fsSupported && !fsStandalone()) {
    fsBtn = button(icon('schermo', ICO), 'btn act', toggleFullscreen, 'Schermo intero');
    voce(fsBtn, 'Schermo intero');
  }
}

function buildColors() {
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
      // con gomma, adesivi e arcobaleno il colore non conta: se lei ne sceglie
      // uno vuole colorare, quindi si passa al pennarello
      if (['gomma', 'sticker', 'arcobaleno'].includes(state.tool)) setTool('pennarello');
      refreshTools();
    });
    colorsRow.appendChild(b);
  }
}

/**
 * Lo spessore del tratto e' un bottone solo: un pallino del colore scelto
 * che a ogni tocco si fa piu' grosso, e dopo il piu' grosso torna piccolo.
 * Tre pillole una sopra l'altra rubavano posto ai colori.
 */
let sizeBtn = null;
function buildSizes() {
  sizesRow.innerHTML = '';
  sizeBtn = document.createElement('button');
  sizeBtn.type = 'button';
  sizeBtn.className = 'size';
  sizeBtn.title = 'Spessore del tratto';
  sizeBtn.innerHTML = '<i></i>';
  sizeBtn.addEventListener('click', () => {
    const i = SIZES.findIndex((x) => x.mul === state.size);
    state.size = SIZES[(i + 1) % SIZES.length].mul;
    refreshTools();
  });
  sizesRow.appendChild(sizeBtn);
}

function buildStickerBar() {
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

function refreshTools() {
  // lo strumento scelto si riempie del colore scelto (il bianco non si
  // vedrebbe: per lui un giallo caldo)
  const accent = state.color === '#ffffff' ? '#ffd93d' : state.color;
  document.documentElement.style.setProperty('--accent', accent);
  for (const b of toolButtons) b.classList.toggle('on', b.dataset.tool === state.tool);
  for (const b of colorsRow.querySelectorAll('.swatch')) {
    b.classList.toggle('on', b.dataset.color === state.color);
  }
  if (sizeBtn) {
    const s = SIZES.find((x) => x.mul === state.size) || SIZES[1];
    sizeBtn.dataset.size = s.id;
    sizeBtn.setAttribute('aria-label', `tratto ${s.id}`);
  }
  for (const b of stickerRow.querySelectorAll('.sticker')) {
    b.classList.toggle('on', b.dataset.sticker === state.sticker);
  }
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (penBtn) {
    penBtn.classList.toggle('on', state.penOnly);
    penBtn.innerHTML = icon(state.penOnly ? 'penna' : 'mano', ICO);
  }
  if (audioBtn) {
    audioBtn.classList.toggle('on', sounds.enabled);
    audioBtn.innerHTML = icon(sounds.enabled ? 'suoni' : 'suoniNo', ICO);
  }
  if (musicBtn) {
    musicBtn.classList.toggle('on', music.enabled);
    musicBtn.innerHTML = icon(music.enabled ? 'musica' : 'musicaNo', ICO);
  }
  homeMusic.classList.toggle('off', !music.enabled);
  homeMusic.innerHTML = icon(music.enabled ? 'musica' : 'musicaNo', 26, 2.4);
  if (fsBtn) {
    const pieno = fsActive();
    fsBtn.classList.toggle('on', pieno);
    fsBtn.innerHTML = icon(pieno ? 'schermoEsci' : 'schermo', ICO);
    fsBtn.title = pieno ? 'Esci da schermo intero' : 'Schermo intero';
    fsBtn.setAttribute('aria-label', fsBtn.title);
  }
}

/* ---------- le tre schermate: temi, disegni di un tema, foglio ---------- */

/**
 * Tre schermate, una alla volta: si apre sui temi, un tema porta ai suoi
 * disegni, un disegno al foglio. Dal foglio la galleria torna ai disegni
 * dello stesso tema (un passo indietro), e da li' la freccia ai temi.
 */
const screens = {
  home: document.getElementById('home'),
  tema: document.getElementById('tema'),
  foglio: document.getElementById('foglio'),
};
const temiBox = document.getElementById('temi');
const disegniBox = document.getElementById('disegni');
const temaTitle = document.getElementById('tema-title');
const temaCount = document.getElementById('tema-count');
const homeMusic = document.getElementById('home-music');
let foglioVisto = false;

function showScreen(name) {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('hidden', k !== name);
  if (name === 'foglio') {
    // finche' era nascosto la barra non aveva misure: adesso si'
    requestAnimationFrame(() => {
      updateScrollHints();
      if (!foglioVisto) {
        foglioVisto = true;
        setTimeout(peekScroll, 700);
      }
    });
  }
}

/** Il tema di un disegno (anche di uno aperto "a mano", senza il campo). */
function themeOf(page) {
  return THEMES.find((t) => page && t.id === page.theme)
    || THEMES.find((t) => page && t.pages.some((p) => p.id === page.id))
    || THEMES[0];
}

const artCache = new Map();  // file -> Promise<Image>, per le anteprime

function artImage(file) {
  let p = artCache.get(file);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`anteprima non caricata: ${file}`));
      img.src = file;
    });
    artCache.set(file, p);
  }
  return p;
}

/**
 * Disegna in `canvas` la pagina con il colore salvato (o quello in corso).
 * Ritorna true se c'e' del colore: e' cosi' che le carte sanno di essere
 * "gia' colorate".
 */
async function thumbnail(pg, canvas) {
  const tw = 546;
  const th = 390;
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, tw, th);
  let stickers = [];
  let colorata = false;
  if (state.page && pg.id === state.page.id) {
    // la pagina aperta: quello che c'e' sul foglio, anche se non ancora salvato
    ctx.drawImage(paint, 0, 0, tw, th);
    stickers = stickersOnPage;
    colorata = stickers.length > 0 || !paintIsEmpty();
  } else {
    const saved = await loadDrawing(pg.id);
    if (saved && saved.blob) {
      try {
        const bmp = await createImageBitmap(saved.blob);
        ctx.drawImage(bmp, 0, 0, tw, th);
        bmp.close?.();
        stickers = Array.isArray(saved.stickers) ? saved.stickers : [];
        colorata = true;
      } catch { /* salvataggio illeggibile: si mostra il disegno bianco */ }
    }
  }
  try {
    const img = await artImage(pg.file);
    const iw = img.naturalWidth || W;
    const ih = img.naturalHeight || H;
    const k = Math.min(tw / iw, th / ih);
    ctx.drawImage(img, (tw - iw * k) / 2, (th - ih * k) / 2, iw * k, ih * k);
  } catch (err) {
    console.warn(err);
  }
  ctx.save();
  ctx.scale(tw / W, th / H);
  drawStickers(ctx, stickers, null);
  ctx.restore();
  return colorata;
}

/** Una carta: immagine (o canvas) sopra, nome sotto, tinta del tema. */
function card({ name, tint, media, cls = '', onClick }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `card ${cls}`;
  b.style.setProperty('--tinta', tint);
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  thumb.appendChild(media);
  b.appendChild(thumb);
  const label = document.createElement('span');
  label.className = 'name';
  label.innerHTML = name;
  b.appendChild(label);
  b.addEventListener('click', () => {
    sounds.oneShot('sticker');
    onClick();
  });
  return { el: b, thumb, label };
}

/**
 * La schermata dei temi. La prima carta e' "Continua": l'ultimo disegno
 * com'e' stato lasciato, un tocco e ci torna sopra. Poi un tema per carta,
 * con la copertina che l'app ha colorato da sola (covers.js): finche' non e'
 * pronta si vede il disegno in bianco e nero.
 */
function buildHome() {
  temiBox.innerHTML = '';
  const lastId = localStorage.getItem('ultimaPagina');
  const last = PAGES.find((p) => p.id === lastId);
  if (last) {
    const cv = document.createElement('canvas');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', last.name);
    const c = card({
      name: `${icon('play', 22, 2.6)} Continua`,
      tint: themeOf(last).tint,
      media: cv,
      cls: 'continua',
      onClick: () => openPage(last).catch(showError),
    });
    temiBox.appendChild(c.el);
    // "Continua" ha senso solo se c'e' qualcosa da continuare: su un foglio
    // ancora bianco la carta sparisce
    thumbnail(last, cv).then((colorata) => { if (!colorata) c.el.remove(); }).catch(console.warn);
  }
  for (const tema of THEMES) {
    const img = document.createElement('img');
    img.alt = tema.name;
    const coverPage = tema.pages.find((p) => p.id === tema.cover) || tema.pages[0];
    img.src = coverPage.file;
    const c = card({ name: tema.name, tint: tema.tint, media: img, onClick: () => showTema(tema.id) });
    temiBox.appendChild(c.el);
    coverUrl(tema).then((url) => { if (url) img.src = url; }).catch(console.warn);
  }
}

function showHome() {
  buildHome();
  showScreen('home');
}

/** I disegni di un tema: quelli gia' colorati si vedono colorati. */
function showTema(id) {
  const tema = THEMES.find((t) => t.id === id) || THEMES[0];
  temaTitle.textContent = tema.name;
  const n = tema.pages.length;
  temaCount.textContent = n === 1 ? '1 disegno' : `${n} disegni`;
  disegniBox.innerHTML = '';
  disegniBox.scrollTop = 0;
  for (const p of tema.pages) {
    const cv = document.createElement('canvas');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', p.name);
    const corrente = state.page && p.id === state.page.id;
    const c = card({
      name: p.name,
      tint: tema.tint,
      media: cv,
      cls: corrente ? 'current' : '',
      onClick: () => openPage(p).catch(showError),
    });
    disegniBox.appendChild(c.el);
    thumbnail(p, cv).then((colorata) => {
      if (!colorata) return;
      const tag = document.createElement('span');
      tag.className = 'badge';
      tag.innerHTML = `${icon('check', 16, 3)} Colorato`;
      c.thumb.appendChild(tag);
    }).catch(console.warn);
  }
  showScreen('tema');
}

document.getElementById('tema-back').addEventListener('click', () => {
  sounds.oneShot('sticker');
  showHome();
});
homeMusic.addEventListener('click', () => {
  // il click e' un gesto dell'utente: e' qui che la musica puo' partire
  music.setEnabled(!music.enabled);
  refreshTools();
});

function setLoading(on) {
  document.getElementById('loading').classList.toggle('hidden', !on);
}

function showError(err) {
  console.error(err);
  setLoading(false);
  const el = document.getElementById('loading');
  el.textContent = `Ops: ${err.message}`;
  el.classList.remove('hidden');
}

/* ---------- avvio ---------- */

document.getElementById('tema-back').innerHTML = icon('indietro', 30, 3);
document.getElementById('loading').querySelector('.crayon').innerHTML = icon('pastello', 26, 2.4);
document.querySelector('#confirm-no .ico-wrap').innerHTML = icon('sorriso', 32, 2.4);
document.querySelector('#confirm-yes .ico-wrap').innerHTML = icon('cestino', 32, 2.4);

buildBarTop();
buildTools();
buildColors();
buildSizes();
buildStickerBar();
buildActions();
setPenOnly(localStorage.getItem('soloPencil') === '1', true);
setTool('pennarello');
refreshTools();

// Si apre sui temi. L'ultimo disegno si prepara intanto sotto, senza
// mostrarlo: cosi' "Continua" e' istantaneo.
showHome();
const lastId = localStorage.getItem('ultimaPagina');
const first = PAGES.find((p) => p.id === lastId) || PAGES[0];
openPage(first, { show: false }).catch(showError);

// isSecureContext e' esattamente la condizione che serve: vero su https, su
// localhost e su 127.0.0.1, falso su file:// e su http in rete locale.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// La musica parte al primo tocco, ovunque cada: sul foglio, su un pulsante,
// sulla galleria. Prima di un gesto i browser non fanno suonare niente.
for (const evento of ['pointerdown', 'keydown']) {
  document.addEventListener(evento, () => music.unlock(), { capture: true });
}

// L'app va in secondo piano (o l'iPad si blocca): la musica si ferma dov'e' e
// riprende da li' al ritorno, senza ricominciare il brano da capo.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) music.pauseAll();
  else music.resumeAll();
});

// comodo per i test automatici e per smanettare dalla console
window.__pastellandia = {
  state, regions: () => regions, openPage, undo, clearAll, setTool, sounds, music,
  showHome, showTema, festa, pages: PAGES,
  get drawing() { return drawing; },
  layers: { view, art, paint, stroke, masked },
  labelAt: (x, y) => labelAt(regions, x, y),
  size: { W, H },
  ui: { barScroll, updateScrollHints, toggleFullscreen, fsActive },
};
