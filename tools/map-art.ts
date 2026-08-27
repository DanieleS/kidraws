/**
 * map-art.ts — mappa visiva delle aree colorabili di un disegno.
 *
 * Riempie ogni area rilevata con un colore diverso e salva un PNG. Serve per
 * capire, guardando, se un disegno preso da fuori si colora bene: i numeri di
 * check-art dicono che le aree sono chiuse, non che siano quelle giuste.
 * Quello che resta bianco non e' colorabile.
 *
 * uso: PORT=8123 node tools/map-art.ts _prove/ape.png [altro.png ...]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { basename, extname } from 'node:path';

/** Un punto da cliccare dentro un'area, con quanto e' grande l'area (% del foglio). */
interface Punto { id: number; x: number; y: number; pct: number }

const PORT = process.env.PORT ?? '8123';
const files = process.argv.slice(2);
if (!files.length) {
  console.log('uso: node tools/map-art.ts <file servito dal server>');
  process.exit(2);
}
mkdirSync('screenshots', { recursive: true });

const PALETTE = ['#ff4d6d', '#ff7b54', '#ffa62b', '#ffd93d', '#c5e75f', '#4cc86a',
  '#1fc4b8', '#3aa0ff', '#3b5bdb', '#8b5cf6', '#e879f9', '#ff9ecb', '#b06a3b', '#a3adb8'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());

for (const file of files) {
  await page.evaluate(async (f) => {
    await window.__pastellandia.openPage({ id: `map-${Date.now()}`, name: 'map', file: f });
  }, file);
  await page.waitForFunction(() => window.__pastellandia.regions() !== null);
  await page.evaluate(() => {
    window.__pastellandia.clearAll();
    window.__pastellandia.setTool('riempi');
  });

  // per ogni area, un punto che le appartiene: il piu' vicino al centro del suo
  // rettangolo, cosi' il click cade sicuramente dentro
  const punti = await page.evaluate((): Punto[] => {
    const R = window.__pastellandia.regions()!;
    const sfondo = window.__pastellandia.labelAt(8, 8);
    const out: Punto[] = [];
    for (const r of R.regions) {
      if (r.id === sfondo) continue;
      const cx = Math.round((r.minX + r.maxX) / 2);
      const cy = Math.round((r.minY + r.maxY) / 2);
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (let y = r.minY; y <= r.maxY; y += 2) {
        for (let x = r.minX; x <= r.maxX; x += 2) {
          if (R.labels[y * R.w + x] !== r.id) continue;
          const d = (x - cx) ** 2 + (y - cy) ** 2;
          if (d < bestD) { bestD = d; best = [x, y]; }
        }
      }
      if (best) out.push({ id: r.id, x: best[0], y: best[1], pct: (100 * r.area) / (R.w * R.h) });
    }
    return out;
  });

  for (let i = 0; i < punti.length; i++) {
    const p = punti[i];
    await page.evaluate((c) => { window.__pastellandia.state.color = c; },
      PALETTE[i % PALETTE.length]);
    const [cx, cy] = await page.evaluate(([x, y]): [number, number] => {
      const el = document.getElementById('canvas') as HTMLCanvasElement;
      const r = el.getBoundingClientRect();
      return [r.left + (x / el.width) * r.width, r.top + (y / el.height) * r.height];
    }, [p.x, p.y]);
    await page.mouse.click(cx, cy);
  }
  await page.waitForTimeout(200);

  const nome = basename(file, extname(file));
  const out = `screenshots/mappa-${nome}.png`;
  await page.screenshot({ path: out });
  const grandi = punti.filter((p) => p.pct >= 0.15).length;
  console.log(`${file}: ${punti.length} aree riempite (${grandi} sopra lo 0.15%) → ${out}`);
}

await browser.close();
