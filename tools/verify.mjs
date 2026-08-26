/**
 * Verifica automatica: apre l'app in Chromium, controlla il riconoscimento
 * delle aree e simula tratti che escono dai bordi.
 * uso: node tools/verify.mjs [--screenshots]
 */
import { chromium } from 'playwright';

const PORT = process.env.PORT || '8123';
const BASE = `http://127.0.0.1:${PORT}/index.html`;
const SHOTS = process.argv.includes('--screenshots');

const PROBES = {
  pesce:     [['corpo', 910, 650], ['coda', 300, 650], ['occhio', 1180, 500], ['bolla', 1560, 270], ['pinna', 900, 300]],
  gatto:     [['testa', 910, 400], ['corpo', 910, 1000], ['orecchio', 703, 243], ['naso', 910, 630], ['coda', 1390, 957]],
  fiore:     [['petalo', 910, 220], ['centro', 910, 560], ['stelo', 910, 1000], ['foglia', 740, 1055], ['sole', 1580, 190], ['prato', 900, 1250]],
  farfalla:  [['corpo', 910, 650], ['testa', 910, 300], ['ala-sx-alta', 700, 480], ['ala-sx-bassa', 800, 900], ['pallino', 540, 410]],
  macchina:  [['carrozzeria', 700, 700], ['finestra', 830, 520], ['ruota', 520, 790], ['prato', 900, 1150], ['nuvola', 330, 200]],
  dinosauro: [['corpo', 845, 660], ['testa', 1380, 400], ['collo', 1120, 480], ['zampa', 1070, 1050], ['macchia', 760, 700], ['prato', 900, 1250]],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
page.on('console', (m) => { if (m.type() === 'error') console.log('  [console]', m.text()); });
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
await page.goto(BASE);
await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());

let failures = 0;
const fail = (msg) => { console.log(`  ✗ ${msg}`); failures++; };
const ok = (msg) => console.log(`  ✓ ${msg}`);

async function toClient(cx, cy) {
  return page.evaluate(([x, y]) => {
    const c = document.getElementById('canvas');
    const r = c.getBoundingClientRect();
    return [r.left + (x / c.width) * r.width, r.top + (y / c.height) * r.height];
  }, [cx, cy]);
}

/** alpha del livello "paint" in un punto (0 = non colorato) */
function alphaAt(cx, cy) {
  return page.evaluate(([x, y]) => {
    const p = window.__pastellandia.layers.paint;
    return p.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
  }, [cx, cy]);
}

async function drag(from, to, steps = 40) {
  const [x0, y0] = await toClient(...from);
  const [x1, y1] = await toClient(...to);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
  }
  await page.mouse.up();
  await page.waitForTimeout(60);
}

for (const [id, probes] of Object.entries(PROBES)) {
  console.log(`\n=== ${id} ===`);
  await page.evaluate((pid) => window.__pastellandia.openPage(
    { id: pid, name: pid, file: `art/${pid}.svg` }), id);
  await page.waitForFunction(() => window.__pastellandia.regions() !== null);
  await page.evaluate(() => window.__pastellandia.clearAll());

  const info = await page.evaluate(() => {
    const R = window.__pastellandia.regions();
    const total = R.w * R.h;
    return {
      count: R.regions.length,
      areas: R.regions.map((r) => +(100 * r.area / total).toFixed(1)).sort((a, b) => b - a).slice(0, 6),
    };
  });
  console.log(`  aree colorabili: ${info.count} — piu' grandi (% del foglio): ${info.areas.join(', ')}`);
  if (info.count < 5) fail(`solo ${info.count} aree: il disegno non e' chiuso bene`);

  // ogni punto interno deve stare in un'area diversa dallo sfondo
  const outside = await page.evaluate(() => window.__pastellandia.labelAt(8, 8));
  for (const [name, x, y] of probes) {
    const lab = await page.evaluate(([px, py]) => window.__pastellandia.labelAt(px, py), [x, y]);
    if (lab === null) fail(`${name}: nessuna area sotto (${x},${y})`);
    else if (lab === outside) fail(`${name}: fa parte dello sfondo → il colore sborda`);
    else ok(`${name}: area #${lab}`);
  }

  if (SHOTS) {
    // coloriamo qualcosa per la foto
    await page.evaluate(() => window.__pastellandia.setTool('riempi'));
    const palette = ['#ffd93d', '#4cc86a', '#3aa0ff', '#ff4d6d', '#8b5cf6'];
    for (let i = 0; i < probes.length; i++) {
      await page.evaluate((c) => { window.__pastellandia.state.color = c; }, palette[i % palette.length]);
      const [cx, cy] = await toClient(probes[i][1], probes[i][2]);
      await page.mouse.click(cx, cy);
    }
    await page.evaluate(() => window.__pastellandia.setTool('pennarello'));
    await page.waitForTimeout(120);
    await page.screenshot({ path: `screenshots/shot-${id}.png` });
    await page.evaluate(() => window.__pastellandia.clearAll());
  }
}

/* ---- il test che conta: il tratto non deve uscire dall'area ---- */
console.log('\n=== vincolo dei bordi (pesce) ===');
await page.evaluate(() => window.__pastellandia.openPage({ id: 'pesce', name: 'pesce', file: 'art/pesce.svg' }));
await page.waitForFunction(() => window.__pastellandia.regions() !== null);
await page.evaluate(() => {
  window.__pastellandia.clearAll();
  window.__pastellandia.setTool('pennarello');
  window.__pastellandia.state.color = '#ff0000';
  window.__pastellandia.state.size = 1.7;
});

// tratto che parte dentro il corpo e tira su fino a uscire dal foglio
await drag([910, 650], [910, 60]);
const inside = await alphaAt(910, 600);
const above = await alphaAt(910, 240);
const wayAbove = await alphaAt(910, 120);
if (inside > 200) ok(`dentro il corpo e' colorato (alpha ${inside})`); else fail(`dentro il corpo non colorato (alpha ${inside})`);
if (above === 0) ok('sopra il bordo: pulito'); else fail(`sopra il bordo sbordato (alpha ${above})`);
if (wayAbove === 0) ok('molto sopra il bordo: pulito'); else fail(`sbordato in alto (alpha ${wayAbove})`);

// tratto dentro l'occhio, minuscolo, tirato lontanissimo
await page.evaluate(() => { window.__pastellandia.state.color = '#0000ff'; });
await drag([1180, 500], [1750, 1050]);
const eye = await alphaAt(1180, 505);
const outEye = await alphaAt(1500, 800);
if (eye > 200) ok(`occhio colorato (alpha ${eye})`); else fail(`occhio non colorato (alpha ${eye})`);
if (outEye === 0) ok('fuori dall\'occhio: pulito'); else fail(`sbordato fuori dall'occhio (alpha ${outEye})`);

// riempimento: deve fermarsi ai bordi
await page.evaluate(() => {
  window.__pastellandia.clearAll();
  window.__pastellandia.setTool('riempi');
  window.__pastellandia.state.color = '#00aa00';
});
const [fx, fy] = await toClient(300, 650);
await page.mouse.click(fx, fy);
await page.waitForTimeout(80);
const tail = await alphaAt(300, 650);
const notTail = await alphaAt(910, 650);
if (tail > 200) ok('coda riempita'); else fail(`coda non riempita (alpha ${tail})`);
if (notTail === 0) ok('corpo intatto'); else fail(`il riempimento e' passato nel corpo (alpha ${notTail})`);

// annulla
await page.evaluate(() => window.__pastellandia.undo());
const afterUndo = await alphaAt(300, 650);
if (afterUndo === 0) ok('annulla funziona'); else fail(`annulla non ha ripulito (alpha ${afterUndo})`);

// gomma
await page.evaluate(() => {
  window.__pastellandia.setTool('pennarello');
  window.__pastellandia.state.color = '#ff00ff';
});
await drag([910, 650], [910, 500]);
const painted = await alphaAt(910, 600);
await page.evaluate(() => window.__pastellandia.setTool('gomma'));
await drag([910, 650], [910, 500]);
const erased = await alphaAt(910, 600);
if (painted > 200 && erased === 0) ok('gomma funziona'); else fail(`gomma: prima ${painted}, dopo ${erased}`);

await browser.close();
console.log(failures === 0 ? '\nTUTTO OK ✅' : `\n${failures} PROBLEMI ❌`);
process.exit(failures === 0 ? 0 : 1);
