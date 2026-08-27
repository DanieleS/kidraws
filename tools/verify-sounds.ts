/**
 * Verifica i suoni degli strumenti: che ci siano, che siano diversi uno
 * dall'altro e che seguano la mano.
 *
 * Non si "ascolta" niente: ogni voce viene resa in un OfflineAudioContext e
 * misurata. Due numeri bastano a dire com'e' fatto un rumore:
 *   rms  quanto suona
 *   zcr  quante volte al secondo il segnale passa da zero: e' la brillantezza
 *        (la matita graffia acuto, il pennello frusica cupo)
 *
 * uso: node tools/verify-sounds.ts (con il server attivo su :8123)
 */
import { chromium } from 'playwright';
import type { OneShotName, SoundKind } from '../src/app/sounds.js';

/** I tipi del modulo che il browser carica: qui serve solo per controllarlo. */
type SoundsModule = typeof import('../src/app/sounds.js');

/** L'indirizzo da cui il *browser* importa i suoni (il compilato in js/). */
const SOUNDS_URL = './js/sounds.js';

/** Le due misure di un rumore. */
interface Misura { rms: number; zcr: number }

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));

const PORT = process.env.PORT ?? '8123';
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());

let failures = 0;
const ok = (m: string): void => console.log(`  ✓ ${m}`);
const fail = (m: string): void => { console.log(`  ✗ ${m}`); failures++; };

/** Rende una voce continua a energia fissa e la misura. */
const misura = (kind: SoundKind, energy: number, pressure = 0.8): Promise<Misura> => page.evaluate(
  async ([k, e, p, url]: [SoundKind, number, number, string]): Promise<Misura> => {
    const m = (await import(url)) as SoundsModule;
    const sr = 44100;
    const dur = 0.5;
    const off = new OfflineAudioContext(1, Math.floor(sr * dur), sr);
    const voice = m.createVoice(off, m.SOUND_RECIPES[k], off.destination);
    // setEnergy copre 30 ms per chiamata: ne serve una per ogni tick del tratto
    for (let i = 0; i < Math.ceil(dur / 0.03) + 1; i++) voice.setEnergy(e, p);
    const buf = await off.startRendering();
    const d = buf.getChannelData(0);
    const from = Math.floor(sr * 0.06); // salta la salita iniziale
    let sum = 0;
    let cross = 0;
    for (let i = from; i < d.length; i++) {
      sum += d[i] * d[i];
      if ((d[i] >= 0) !== (d[i - 1] >= 0)) cross++;
    }
    const n = d.length - from;
    return { rms: Math.sqrt(sum / n), zcr: (cross / n) * sr };
  },
  [kind, energy, pressure, SOUNDS_URL] as [SoundKind, number, number, string],
);

/** Rende un suono secco (secchiello, adesivo, tinnio) e ne misura il picco. */
const misuraSecco = (name: OneShotName | 'tinkle'): Promise<number> => page.evaluate(
  async ([nome, url]: [OneShotName | 'tinkle', string]): Promise<number> => {
    const m = (await import(url)) as SoundsModule;
    const sr = 44100;
    const off = new OfflineAudioContext(1, Math.floor(sr * 0.5), sr);
    if (nome === 'tinkle') m.tinkle(off, off.destination, 0, 1);
    else m.ONE_SHOTS[nome](off, off.destination, 0);
    const buf = await off.startRendering();
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    return peak;
  },
  [name, SOUNDS_URL] as [OneShotName | 'tinkle', string],
);

const STRUMENTI: [SoundKind, string][] = [
  ['marker', 'pennarello'],
  ['crayon', 'pastello'],
  ['soft', 'pennello'],
  ['pencil', 'matita'],
  ['spray', 'spruzzo'],
  ['glitter', 'brillantini'],
  ['gomma', 'gomma'],
];

console.log('\n=== ogni strumento ha il suo rumore ===');
const forte = {} as Record<SoundKind, Misura>;
const piano = {} as Record<SoundKind, Misura>;
for (const [kind, nome] of STRUMENTI) {
  forte[kind] = await misura(kind, 1);
  piano[kind] = await misura(kind, 0);
  const { rms, zcr } = forte[kind];
  if (rms > 0.004) ok(`${nome}: si sente (rms ${rms.toFixed(4)}, brillantezza ${Math.round(zcr)} Hz)`);
  else fail(`${nome}: muto (rms ${rms.toFixed(5)})`);
}

console.log('\n=== nessuno suona come un altro ===');
for (let i = 0; i < STRUMENTI.length; i++) {
  for (let j = i + 1; j < STRUMENTI.length; j++) {
    const [a, na] = STRUMENTI[i];
    const [b, nb] = STRUMENTI[j];
    // due rumori sono "lo stesso rumore" se hanno volume E brillantezza simili
    const dz = Math.abs(forte[a].zcr - forte[b].zcr) / Math.max(forte[a].zcr, forte[b].zcr);
    const dr = Math.abs(forte[a].rms - forte[b].rms) / Math.max(forte[a].rms, forte[b].rms);
    if (dz > 0.12 || dr > 0.25) continue;
    fail(`${na} e ${nb} suonano uguali (Δbrillantezza ${(dz * 100).toFixed(0)}%, Δvolume ${(dr * 100).toFixed(0)}%)`);
  }
}
if (!failures) ok('i sette rumori sono distinguibili a due a due');

console.log('\n=== il timbro e\' quello giusto ===');
const brill = (k: SoundKind): number => forte[k].zcr;
brill('pencil') > brill('crayon') ? ok('la matita graffia piu\' acuto del pastello')
  : fail(`matita ${Math.round(brill('pencil'))} Hz non piu' acuta del pastello ${Math.round(brill('crayon'))} Hz`);
brill('crayon') > brill('soft') ? ok('il pastello e\' piu\' acuto del pennello')
  : fail(`pastello ${Math.round(brill('crayon'))} Hz non piu' acuto del pennello ${Math.round(brill('soft'))} Hz`);
brill('soft') > brill('gomma') ? ok('la gomma e\' la piu\' cupa')
  : fail(`gomma ${Math.round(brill('gomma'))} Hz non piu' cupa del pennello ${Math.round(brill('soft'))} Hz`);
brill('glitter') > brill('pencil') ? ok('i brillantini sono i piu\' cristallini')
  : fail('i brillantini non sono i piu\' acuti');

console.log('\n=== il rumore segue la mano ===');
for (const [kind, nome] of STRUMENTI) {
  if (kind === 'spray') continue; // la bomboletta sibila anche a mano ferma
  const giu = piano[kind].rms / forte[kind].rms;
  giu < 0.35 ? ok(`${nome}: a mano ferma quasi tace (${(giu * 100).toFixed(0)}% del volume)`)
    : fail(`${nome}: a mano ferma resta al ${(giu * 100).toFixed(0)}% del volume`);
}
const sp = piano.spray.rms / forte.spray.rms;
sp > 0.4 ? ok(`spruzzo: continua a sibilare a mano ferma (${(sp * 100).toFixed(0)}%)`)
  : fail(`spruzzo: si spegne a mano ferma (${(sp * 100).toFixed(0)}%)`);

console.log('\n=== suoni secchi ===');
const SECCHI: [OneShotName | 'tinkle', string][] = [
  ['riempi', 'secchiello'],
  ['sticker', 'adesivo'],
  ['tinkle', 'tinnio dei brillantini'],
];
for (const [nome, etichetta] of SECCHI) {
  const peak = await misuraSecco(nome);
  peak > 0.01 ? ok(`${etichetta}: picco ${peak.toFixed(3)}`) : fail(`${etichetta}: muto (${peak.toFixed(4)})`);
}

console.log('\n=== dentro l\'app ===');
const toClient = (x: number, y: number): Promise<[number, number]> =>
  page.evaluate(([a, b]): [number, number] => {
    const c = document.getElementById('canvas') as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return [r.left + (a / c.width) * r.width, r.top + (b / c.height) * r.height];
  }, [x, y]);

async function tratto(): Promise<{ durante: boolean; dopo: boolean }> {
  const p0 = await toClient(960, 600);
  const p1 = await toClient(1080, 660);
  await page.mouse.move(...p0);
  await page.mouse.down();
  const stati: boolean[] = [];
  for (let s = 1; s <= 12; s++) {
    await page.mouse.move(p0[0] + (p1[0] - p0[0]) * s / 12, p0[1] + (p1[1] - p0[1]) * s / 12);
    stati.push(await page.evaluate(() => !!window.__pastellandia.sounds.voice));
  }
  await page.mouse.up();
  await page.waitForTimeout(60);
  const dopo = await page.evaluate(() => !!window.__pastellandia.sounds.voice);
  return { durante: stati.some(Boolean), dopo };
}

await page.evaluate(() => {
  window.__pastellandia.sounds.setEnabled(true);
  window.__pastellandia.setTool('pastello');
});
let r = await tratto();
r.durante ? ok('il tratto accende la voce dello strumento') : fail('nessuna voce durante il tratto');
!r.dopo ? ok('alzando la penna la voce si spegne') : fail('la voce resta accesa dopo il tratto');

const stato = await page.evaluate(() => {
  const s = window.__pastellandia.sounds;
  return { ctx: s.ctx ? s.ctx.state : null };
});
stato.ctx ? ok(`contesto audio attivo (${stato.ctx})`) : fail('contesto audio mai creato');

await page.evaluate(() => window.__pastellandia.sounds.setEnabled(false));
r = await tratto();
!r.durante ? ok('col pulsante 🔇 non parte nessun suono') : fail('il muto non zittisce il tratto');
const ricorda = await page.evaluate(() => localStorage.getItem('suoni'));
ricorda === '0' ? ok('il muto viene ricordato') : fail(`il muto non e' stato salvato (${ricorda})`);
await page.evaluate(() => window.__pastellandia.sounds.setEnabled(true));

console.log(failures ? `\n${failures} problemi\n` : '\nTutto a posto\n');
await browser.close();
process.exit(failures ? 1 : 0);
