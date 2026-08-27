/**
 * regions.ts — riconoscimento delle "aree colorabili" di un disegno.
 *
 * Idea: il disegno di partenza (line art) e' fatto di linee nere su fondo
 * bianco/trasparente. Rasterizziamo il disegno, marchiamo i pixel "inchiostro"
 * e poi facciamo un flood fill su tutto il resto: ogni zona chiusa diventa una
 * regione con un suo id. Il risultato e' una mappa (Int32Array) che per ogni
 * pixel dice a quale regione appartiene.
 *
 * Serve per due cose:
 *  - capire dove ha appoggiato la penna (labelAt)
 *  - costruire una maschera con cui ritagliare il tratto (regionMask)
 */

import { ctx2d, newCanvas } from './canvas.js';

/** Valore in `labels` per un pixel di linea nera. */
export const INK = -1;
const UNVISITED = -2;

/** Una zona chiusa del disegno, col suo rettangolo di ingombro. */
export interface Region {
  id: number;
  /** pixel occupati */
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** La mappa delle aree di un disegno. */
export interface RegionMap {
  w: number;
  h: number;
  /** un valore per pixel: l'id della regione, oppure INK */
  labels: Int32Array;
  regions: Region[];
  byId: Map<number, Region>;
}

/** Maschera di un'area, ritagliata al suo rettangolo di ingombro. */
export interface Mask {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Un pixel e' inchiostro se e' abbastanza opaco E abbastanza scuro. */
function isInk(d: Uint8ClampedArray, o: number): boolean {
  if (d[o + 3] < 90) return false;
  const lum = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
  return lum < 140;
}

/**
 * @param artCanvas canvas con il disegno rasterizzato
 * @param minArea regioni piu' piccole di cosi' vengono scartate (sono schegge
 *        dell'antialiasing, non aree da colorare)
 */
export function buildRegions(artCanvas: HTMLCanvasElement, minArea = 60): RegionMap {
  const w = artCanvas.width;
  const h = artCanvas.height;
  const ctx = ctx2d(artCanvas, { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, w, h).data;

  const labels = new Int32Array(w * h);
  for (let p = 0, n = w * h; p < n; p++) {
    labels[p] = isInk(d, p * 4) ? INK : UNVISITED;
  }

  const list: Region[] = [];
  let next = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (labels[y * w + x] !== UNVISITED) continue;
      const info = floodFill(labels, w, h, x, y, next);
      if (info.area < minArea) {
        // troppo piccola: la trattiamo come linea, cosi' non da' fastidio
        eraseRegion(labels, w, next, info);
      } else {
        info.id = next;
        list.push(info);
        next++;
      }
    }
  }

  const byId = new Map(list.map((r) => [r.id, r]));
  return { w, h, labels, regions: list, byId };
}

function floodFill(
  labels: Int32Array,
  w: number,
  h: number,
  sx: number,
  sy: number,
  id: number,
): Region {
  let minX = sx, maxX = sx, minY = sy, maxY = sy, area = 0;
  // lo stack tiene coppie x,y: se c'e' qualcosa dentro, ci sono due numeri
  const stack: number[] = [sx, sy];
  while (stack.length) {
    const y = stack.pop() as number;
    const x = stack.pop() as number;
    const row = y * w;
    if (labels[row + x] !== UNVISITED) continue;

    let left = x;
    while (left > 0 && labels[row + left - 1] === UNVISITED) left--;
    let right = x;
    while (right < w - 1 && labels[row + right + 1] === UNVISITED) right++;

    for (let i = left; i <= right; i++) labels[row + i] = id;
    area += right - left + 1;
    if (left < minX) minX = left;
    if (right > maxX) maxX = right;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    for (let k = 0; k < 2; k++) {
      const ny = k === 0 ? y - 1 : y + 1;
      if (ny < 0 || ny >= h) continue;
      const nrow = ny * w;
      let i = left;
      while (i <= right) {
        if (labels[nrow + i] === UNVISITED) {
          let j = i;
          while (j + 1 <= right && labels[nrow + j + 1] === UNVISITED) j++;
          stack.push(j, ny);
          i = j + 2;
        } else i++;
      }
    }
  }
  return { id, area, minX, minY, maxX, maxY };
}

function eraseRegion(labels: Int32Array, w: number, id: number, info: Region): void {
  for (let y = info.minY; y <= info.maxY; y++) {
    const row = y * w;
    for (let x = info.minX; x <= info.maxX; x++) {
      if (labels[row + x] === id) labels[row + x] = INK;
    }
  }
}

/**
 * Regione sotto un punto. Se il dito/penna e' finito esattamente sulla linea
 * nera cerchiamo a spirale la regione piu' vicina, cosi' il tratto parte
 * comunque (invece di non fare niente, che a un bambino sembra un bug).
 */
export function labelAt(R: RegionMap, x: number, y: number, radius = 18): number | null {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= R.w || y >= R.h) return null;
  const direct = R.labels[y * R.w + x];
  if (direct >= 0) return direct;
  for (let r = 1; r <= radius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= R.w || ny >= R.h) continue;
        const l = R.labels[ny * R.w + nx];
        if (l >= 0) return l;
      }
    }
  }
  return null;
}

/**
 * Maschera bianca della regione, ritagliata al suo bounding box (per non
 * tenere in memoria un canvas grande per ogni regione).
 * `dilate` allarga la maschera di qualche pixel *sotto* la linea nera: senza
 * questo resta un alone bianco antiestetico lungo i bordi.
 */
export function regionMask(R: RegionMap, id: number, dilate = 4): Mask | null {
  const r = R.byId.get(id);
  if (!r) return null;
  const pad = dilate + 1;
  const x0 = Math.max(0, r.minX - pad);
  const y0 = Math.max(0, r.minY - pad);
  const x1 = Math.min(R.w - 1, r.maxX + pad);
  const y1 = Math.min(R.h - 1, r.maxY + pad);
  const mw = x1 - x0 + 1;
  const mh = y1 - y0 + 1;

  const base = newCanvas(mw, mh);
  const bctx = ctx2d(base);
  const img = bctx.createImageData(mw, mh);
  const d = img.data;
  for (let y = 0; y < mh; y++) {
    const src = (y0 + y) * R.w + x0;
    const dst = y * mw;
    for (let x = 0; x < mw; x++) {
      if (R.labels[src + x] === id) {
        const o = (dst + x) * 4;
        d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = 255;
      }
    }
  }
  bctx.putImageData(img, 0, 0);

  if (dilate <= 0) return { canvas: base, x: x0, y: y0, w: mw, h: mh };

  const out = newCanvas(mw, mh);
  const octx = ctx2d(out);
  const rr = dilate * dilate;
  for (let dy = -dilate; dy <= dilate; dy++) {
    for (let dx = -dilate; dx <= dilate; dx++) {
      if (dx * dx + dy * dy > rr) continue;
      octx.drawImage(base, dx, dy);
    }
  }
  return { canvas: out, x: x0, y: y0, w: mw, h: mh };
}
