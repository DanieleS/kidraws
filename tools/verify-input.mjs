/**
 * Verifica i tre modi di disegnare: mouse, dito (touch) e Pencil.
 * Controlla anche che il palm rejection si accenda da solo con la penna e che
 * il pulsante ✋ lo spenga.
 * uso: node tools/verify-input.mjs (con il server attivo su :8123)
 */
import { chromium } from 'playwright';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
const cdp = await context.newCDPSession(page);

const PORT = process.env.PORT || '8123';
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());
await page.evaluate(() => window.__pastellandia.openPage({ id: 'pesce', name: 'p', file: 'art/pesce.svg' }));
await page.waitForFunction(() => window.__pastellandia.regions() !== null);

let failures = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const fail = (m) => { console.log(`  ✗ ${m}`); failures++; };

const toClient = (x, y) => page.evaluate(([a, b]) => {
  const c = document.getElementById('canvas');
  const r = c.getBoundingClientRect();
  return [r.left + (a / c.width) * r.width, r.top + (b / c.height) * r.height];
}, [x, y]);

/** quanti pixel colorati ci sono nel corpo del pesce */
const painted = () => page.evaluate(() => {
  const d = window.__pastellandia.layers.paint.getContext('2d').getImageData(900, 560, 260, 200).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});

async function reset() {
  await page.evaluate(() => {
    window.__pastellandia.clearAll();
    window.__pastellandia.setTool('pennarello');
    window.__pastellandia.state.color = '#ff0000';
    window.__pastellandia.state.size = 1.7;
  });
  await page.waitForTimeout(30);
}

const PATH = [[960, 600], [1080, 640], [960, 700]];

async function drawMouse() {
  const pts = await Promise.all(PATH.map(([x, y]) => toClient(x, y)));
  await page.mouse.move(...pts[0]);
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) {
    for (let s = 1; s <= 20; s++) {
      await page.mouse.move(
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * s / 20,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s / 20);
    }
  }
  await page.mouse.up();
  await page.waitForTimeout(60);
}

async function drawTouch() {
  const pts = await Promise.all(PATH.map(([x, y]) => toClient(x, y)));
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, force: 1, radiusX: 12, radiusY: 12 }],
  });
  await send('touchStart', ...pts[0]);
  for (let i = 1; i < pts.length; i++) {
    for (let s = 1; s <= 20; s++) {
      await send('touchMove',
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * s / 20,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s / 20);
    }
  }
  await send('touchEnd', 0, 0);
  await page.waitForTimeout(60);
}

async function drawPen(force = 0.7) {
  const pts = await Promise.all(PATH.map(([x, y]) => toClient(x, y)));
  const send = (type, x, y, buttons) => cdp.send('Input.dispatchMouseEvent', {
    type, x, y, button: 'left', buttons, clickCount: 1, pointerType: 'pen', force,
  });
  await send('mousePressed', ...pts[0], 1);
  for (let i = 1; i < pts.length; i++) {
    for (let s = 1; s <= 20; s++) {
      await send('mouseMoved',
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * s / 20,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s / 20, 1);
    }
  }
  await send('mouseReleased', ...pts[pts.length - 1], 0);
  await page.waitForTimeout(60);
}

console.log('\n=== mouse ===');
await reset();
await drawMouse();
let n = await painted();
n > 2000 ? ok(`disegna col mouse (${n} px)`) : fail(`mouse non disegna (${n} px)`);

console.log('\n=== dito (touch) ===');
await reset();
await drawTouch();
n = await painted();
n > 2000 ? ok(`disegna col dito (${n} px)`) : fail(`touch non disegna (${n} px)`);
let solo = await page.evaluate(() => window.__pastellandia.state.penOnly);
solo === false ? ok('il dito non accende "solo Pencil"') : fail('il dito ha acceso "solo Pencil"');

console.log('\n=== Apple Pencil ===');
await reset();
await drawPen();
n = await painted();
n > 2000 ? ok(`disegna con la penna (${n} px)`) : fail(`penna non disegna (${n} px)`);
solo = await page.evaluate(() => window.__pastellandia.state.penOnly);
solo === true ? ok('la penna accende "solo Pencil" da sola') : fail('palm rejection non attivata');

console.log('\n=== palmo ignorato dopo la penna ===');
await reset();
await drawTouch();
n = await painted();
n === 0 ? ok('il dito viene ignorato (palm rejection)') : fail(`il dito ha disegnato comunque (${n} px)`);

console.log('\n=== ✋ riabilita il dito ===');
await page.evaluate(() => {
  const b = [...document.querySelectorAll('#toolbar .btn')].find((x) => x.title.startsWith('Solo Pencil'));
  b.click();
});
solo = await page.evaluate(() => window.__pastellandia.state.penOnly);
solo === false ? ok('pulsante ✋ spegne "solo Pencil"') : fail('il pulsante non ha spento la modalita');
await reset();
await drawTouch();
n = await painted();
n > 2000 ? ok(`il dito disegna di nuovo (${n} px)`) : fail(`il dito resta muto (${n} px)`);

console.log('\n=== pointerup perso: il tratto dopo deve atterrare ===');
// Safari con tratti rapidi a volte non consegna il pointerup: prima il tratto
// successivo veniva scartato dal guardiano `drawing`, uno si' e uno no.
// Qui si simula con eventi sintetici: un tratto senza pointerup, poi uno
// intero con lo stesso puntatore.
await reset();
await page.evaluate(([path]) => {
  const c = document.getElementById('canvas');
  const r = c.getBoundingClientRect();
  const at = ([x, y]) => [r.left + (x / c.width) * r.width, r.top + (y / c.height) * r.height];
  const ev = (type, [cx, cy], extra = {}) => c.dispatchEvent(new PointerEvent(type, {
    pointerId: 9, pointerType: 'pen', isPrimary: true, pressure: 0.6, buttons: 1,
    clientX: cx, clientY: cy, bubbles: true, cancelable: true, ...extra,
  }));
  const seg = (a, b) => { for (let s = 1; s <= 12; s++) ev('pointermove', [a[0] + (b[0] - a[0]) * s / 12, a[1] + (b[1] - a[1]) * s / 12]); };
  const p = path.map(at);
  // primo tratto: giu', un pezzo, e nessun pointerup
  ev('pointerdown', p[0]); seg(p[0], p[1]);
  // secondo tratto, completo, con lo stesso puntatore
  ev('pointerdown', p[1]); seg(p[1], p[2]); ev('pointerup', p[2], { buttons: 0 });
}, [PATH]);
await page.waitForTimeout(80);
n = await painted();
n > 2000 ? ok(`dopo un pointerup perso il tratto seguente atterra (${n} px)`) : fail(`tratto scartato dopo un pointerup perso (${n} px)`);
const ancora = await page.evaluate(() => !!window.__pastellandia.drawing);
ancora === false ? ok('nessun tratto rimasto appeso') : fail('un tratto e\' rimasto appeso');

console.log('\n=== pressione della penna ===');
await reset();
await drawPen(0.15);
const leggero = await painted();
await reset();
await drawPen(1.0);
const forte = await painted();
forte > leggero * 1.4
  ? ok(`la pressione cambia lo spessore (leggero ${leggero} px, forte ${forte} px)`)
  : fail(`pressione ignorata (leggero ${leggero}, forte ${forte})`);

await browser.close();
console.log(failures === 0 ? '\nTUTTO OK ✅' : `\n${failures} PROBLEMI ❌`);
process.exit(failures === 0 ? 0 : 1);
