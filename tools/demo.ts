/**
 * Genera docs/anteprima.png: un tratto per ogni pennello + qualche adesivo.
 * uso: node tools/demo.ts (con il server attivo su :8123)
 */
import { chromium } from 'playwright';
import type { ToolId } from '../src/app/brushes.js';

/** Un punto in pixel di foglio (1820x1300). */
type Punto = [number, number];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
const PORT = process.env.PORT ?? '8123';
await p.goto(`http://127.0.0.1:${PORT}/index.html`);
await p.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());
await p.evaluate(() => window.__pastellandia.openPage({ id: 'pesce', name: 'p', file: 'art/pesce.svg' }));
await p.waitForFunction(() => window.__pastellandia.regions() !== null);
await p.evaluate(() => window.__pastellandia.clearAll());

const toClient = (x: number, y: number): Promise<Punto> => p.evaluate(([a, c]): Punto => {
  const el = document.getElementById('canvas') as HTMLCanvasElement;
  const r = el.getBoundingClientRect();
  return [r.left + (a / el.width) * r.width, r.top + (c / el.height) * r.height];
}, [x, y]);

async function stroke(pts: Punto[]): Promise<void> {
  const [x0, y0] = await toClient(pts[0][0], pts[0][1]);
  await p.mouse.move(x0, y0); await p.mouse.down();
  for (let i = 1; i < pts.length; i++) {
    const [xa, ya] = await toClient(pts[i - 1][0], pts[i - 1][1]);
    const [xb, yb] = await toClient(pts[i][0], pts[i][1]);
    for (let s = 1; s <= 25; s++) await p.mouse.move(xa + (xb - xa) * s / 25, ya + (yb - ya) * s / 25);
  }
  await p.mouse.up(); await p.waitForTimeout(40);
}

// un tratto per pennello, tutti dentro il corpo del pesce
const demo: [ToolId, string, Punto[]][] = [
  ['pennarello', '#ff4d6d', [[960, 470], [1080, 560], [960, 650]]],
  ['pastello', '#ffa62b', [[700, 500], [800, 600], [700, 720]]],
  ['pennello', '#3aa0ff', [[980, 760], [1090, 820], [980, 880]]],
  ['matita', '#5b6472', [[700, 780], [810, 840], [700, 880]]],
  ['spruzzo', '#4cc86a', [[560, 620], [600, 700]]],
  ['brillantini', '#8b5cf6', [[1000, 300], [900, 250], [820, 300]]],
];
for (const [tool, color, pts] of demo) {
  await p.evaluate(([t, c]: [ToolId, string]) => {
    window.__pastellandia.setTool(t);
    window.__pastellandia.state.color = c;
  }, [tool, color] as [ToolId, string]);
  await stroke(pts);
}
// adesivi
await p.evaluate(() => { window.__pastellandia.setTool('sticker'); window.__pastellandia.state.sticker = '⭐'; });
let [sx, sy] = await toClient(300, 300); await p.mouse.click(sx, sy);
await p.evaluate(() => { window.__pastellandia.state.sticker = '🌈'; });
[sx, sy] = await toClient(1500, 1050); await p.mouse.click(sx, sy);
await p.evaluate(() => { window.__pastellandia.state.sticker = '🦋'; });
[sx, sy] = await toClient(430, 1050); await p.mouse.click(sx, sy);
await p.waitForTimeout(150);
const OUT = 'docs';
await p.screenshot({ path: `${OUT}/anteprima.png` });
// controllo che il pennello morbido non abbia sforato nel corpo vicino
const bleed = await p.evaluate(() => {
  const pc = window.__pastellandia.layers.paint.getContext('2d')!;
  const at = (x: number, y: number): number => pc.getImageData(x, y, 1, 1).data[3];
  return { fuori: at(1300, 1100), dentro: at(1000, 560) };
});
console.log('alpha fuori dal pesce:', bleed.fuori, ' dentro:', bleed.dentro);
await b.close();
