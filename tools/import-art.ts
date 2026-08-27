/**
 * import-art.ts — converte line art raster in SVG, semplificandola.
 *
 * Un PNG scaricato funziona, ma porta due problemi: ingrandito sfoca le linee
 * finche' non sigillano piu', e i dettagli fini (riflessi negli occhi,
 * nervature, testi) diventano decine di aree troppo piccole per una mano di
 * tre anni. Qui si risolvono entrambi.
 *
 * Cosa fa, in ordine:
 *   1. binarizza l'immagine (linea / non linea)
 *   2. ispessisce le linee, se chiesto
 *   3. chiude le areole bianche troppo piccole: diventano linea invece di
 *      restare buchi da colorare. E' questa la vera semplificazione, perche'
 *      la "pulizia" di potrace scarta le macchie NERE, mentre le schegge che
 *      danno noia a noi sono piccole aree BIANCHE
 *   4. vettorizza con potrace
 *
 * uso: node tools/import-art.ts ingresso.png uscita.svg [opzioni]
 *   --soglia=170      quanto scuro deve essere un pixel per contare come linea (0-255)
 *   --minarea=N       areole bianche sotto N pixel diventano linea
 *                     (default: 0.05% dell'immagine)
 *   --spessore=0      ispessisce le linee di N pixel
 *   --macchie=40      scarta le macchie nere sotto N pixel (turdSize di potrace)
 *   --morbidezza=1    0..1.33, quanto arrotondare gli spigoli
 *   --tolleranza=0.4  quanto semplificare le curve (piu' alto = meno punti)
 */
import { trace } from 'potrace';
import Jimp from 'jimp';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
if (files.length !== 2) {
  console.log('uso: node tools/import-art.ts ingresso.png uscita.svg [--minarea=N ...]');
  process.exit(2);
}
const [ingresso, uscita] = files;
const opt = (nome: string, def: number): number => {
  const a = args.find((x) => x.startsWith(`--${nome}=`));
  return a ? Number(a.split('=')[1]) : def;
};

const img = await Jimp.read(ingresso);
const w = img.bitmap.width;
const h = img.bitmap.height;
const px = img.bitmap.data;

const soglia = opt('soglia', 170);
const minarea = opt('minarea', Math.round(w * h * 0.0005));
const spessore = opt('spessore', 0);

/* 1. binarizza, valutando il colore come si vedrebbe su fondo bianco */
let linea = new Uint8Array(w * h);
for (let p = 0, n = w * h; p < n; p++) {
  const o = p * 4;
  const a = px[o + 3] / 255;
  const lum = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2];
  linea[p] = (lum * a + 255 * (1 - a)) < soglia ? 1 : 0;
}
const lineaIniziale = linea.reduce((s, v) => s + v, 0);

/* 2. ispessimento: ogni pixel di linea contagia i vicini entro il raggio */
if (spessore > 0) {
  const out = new Uint8Array(linea);
  const r2 = spessore * spessore;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!linea[y * w + x]) continue;
      for (let dy = -spessore; dy <= spessore; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -spessore; dx <= spessore; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w || dx * dx + dy * dy > r2) continue;
          out[ny * w + nx] = 1;
        }
      }
    }
  }
  linea = out;
}

/* 3. chiude le areole bianche piccole. Quella esterna si riconosce perche'
      tocca il bordo dell'immagine: non va toccata. */
const visto = new Uint8Array(w * h);
let chiuse = 0;
let pixelChiusi = 0;
for (let y0 = 0; y0 < h; y0++) {
  for (let x0 = 0; x0 < w; x0++) {
    const start = y0 * w + x0;
    if (linea[start] || visto[start]) continue;
    const gruppo: number[] = [];
    let bordo = false;
    // lo stack tiene coppie x,y: se c'e' qualcosa dentro, ci sono due numeri
    const stack: number[] = [x0, y0];
    visto[start] = 1;
    while (stack.length) {
      const y = stack.pop() as number;
      const x = stack.pop() as number;
      const p = y * w + x;
      gruppo.push(p);
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) bordo = true;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const np = ny * w + nx;
        if (linea[np] || visto[np]) continue;
        visto[np] = 1;
        stack.push(nx, ny);
      }
    }
    if (!bordo && gruppo.length < minarea) {
      for (const p of gruppo) linea[p] = 1;
      chiuse++;
      pixelChiusi += gruppo.length;
    }
  }
}

/* 4. immagine pulita in bianco e nero, poi potrace */
for (let p = 0, n = w * h; p < n; p++) {
  const o = p * 4;
  const v = linea[p] ? 0 : 255;
  px[o] = v; px[o + 1] = v; px[o + 2] = v; px[o + 3] = 255;
}
const buf = await img.getBufferAsync(Jimp.MIME_PNG);

const svg = await new Promise<string>((res, rej) => {
  trace(buf, {
    threshold: 128,
    turdSize: opt('macchie', 40),
    alphaMax: opt('morbidezza', 1),
    optTolerance: opt('tolleranza', 0.4),
    optCurve: true,
    blackOnWhite: true,
    color: '#141018',
    background: 'transparent',
  }, (err, out) => (err ? rej(err) : res(out)));
});

// Safari pretende width e height dichiarate per disegnare un SVG su canvas:
// col solo viewBox l'immagine arriva vuota.
if (!/<svg[^>]*\bwidth=/.test(svg)) {
  throw new Error('SVG senza width/height: Safari non lo disegnerebbe sul canvas');
}
writeFileSync(uscita, svg.trim() + '\n');

const comandi = (svg.match(/[MmCcLlVvHhZz]/g) ?? []).length;
console.log(`${ingresso} → ${uscita}`);
console.log(`  ${w}x${h}px, ${(svg.length / 1024).toFixed(0)} KB, ~${comandi} comandi`);
console.log(`  soglia ${soglia}, minarea ${minarea}px, spessore ${spessore}, `
  + `macchie ${opt('macchie', 40)}`);
console.log(`  linea: ${(100 * lineaIniziale / (w * h)).toFixed(1)}% dell'immagine`
  + ` → chiuse ${chiuse} areole (${pixelChiusi}px)`);
