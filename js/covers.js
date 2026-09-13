/**
 * covers.js — le copertine dei temi, colorate dall'app.
 *
 * Nella schermata dei temi ogni carta mostra il disegno di copertina del tema
 * GIA' COLORATO: e' quello che la rende invitante. Nessuno le dipinge a mano:
 * si rasterizza il disegno a meta' risoluzione, si riconoscono le aree con lo
 * stesso flood fill del foglio e si riempiono, dalla piu' grande alla piu'
 * piccola, con la tavolozza del tema (lo sfondo prende la `tint`).
 *
 * Costa qualche centinaio di millisecondi a copertina, quindi si fa una volta
 * sola: il PNG finisce in IndexedDB e la volta dopo si legge da li'. La
 * chiave include la lista dei colori: se cambi la tavolozza di un tema la
 * copertina si rifa' da sola.
 */

import { loadArtImage, drawArtCentered, soloInchiostro } from './art.js';
import { buildRegions, regionMask } from './regions.js';
import { loadCover, saveCover } from './storage.js';

const W = 910;   // meta' del foglio: per una carta basta e il flood fill costa un quarto
const H = 650;
const PAPER = '#fffdf7';

/** Colora il disegno `page` con `palette` su fondo `tint` e ritorna un Blob PNG. */
export async function paintCover(page, palette, tint) {
  const img = await loadArtImage(page.file);
  const art = document.createElement('canvas');
  art.width = W;
  art.height = H;
  const actx = art.getContext('2d', { willReadFrequently: true });
  drawArtCentered(actx, img, W, H);
  soloInchiostro(actx, W, H);
  const R = buildRegions(art, 15);

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // lo sfondo e' l'area che contiene l'angolo del foglio
  const sfondo = R.labels[8 * R.w + 8];
  const grandi = [...R.regions].sort((a, b) => b.area - a.area);
  let i = 0;
  for (const r of grandi) {
    if (r.area < W * H * 0.0004) continue; // schegge: restano bianche
    const mask = regionMask(R, r.id, 2);
    if (!mask) continue;
    const tint2 = r.id === sfondo ? tint : palette[i++ % palette.length];
    const t = document.createElement('canvas');
    t.width = mask.w;
    t.height = mask.h;
    const tc = t.getContext('2d');
    tc.drawImage(mask.canvas, 0, 0);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = tint2;
    tc.fillRect(0, 0, mask.w, mask.h);
    ctx.drawImage(t, mask.x, mask.y);
  }
  ctx.drawImage(art, 0, 0);
  return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
}

const inCorso = new Map();

/**
 * La copertina di un tema come URL (blob:). Dalla cache se c'e', altrimenti
 * la dipinge e la mette via. Le richieste concorrenti per lo stesso tema
 * condividono lo stesso lavoro.
 */
export function coverUrl(theme) {
  const page = theme.pages.find((p) => p.id === theme.cover) || theme.pages[0];
  const key = `${theme.id}:${page.id}:${theme.tint}:${theme.palette.join(',')}`;
  if (inCorso.has(key)) return inCorso.get(key);
  const p = (async () => {
    let blob = await loadCover(key);
    if (!blob) {
      blob = await paintCover(page, theme.palette, theme.tint);
      if (blob) saveCover(key, blob);
    }
    return blob ? URL.createObjectURL(blob) : null;
  })();
  inCorso.set(key, p);
  return p;
}
