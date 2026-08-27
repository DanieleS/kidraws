/**
 * Verifica il service worker: che l'app parta senza rete e che un file
 * modificato venga preso al secondo avvio (stale-while-revalidate).
 *
 * uso: PORT=8123 node tools/verify-offline.ts
 * ROOT=<cartella> se il server non serve la radice del repo (es. il pacchetto
 * di deploy): il test deve modificare il file che il server sta davvero
 * servendo, altrimenti l'aggiornamento non puo' arrivare.
 * Il server va servito senza cache HTTP (http-server -c-1), come fa
 * Cloudflare Pages grazie al file _headers.
 *
 * Attenzione: il file che si modifica e' `js/pages.js`, cioe' il *compilato*
 * (il sorgente e' src/app/pages.ts). E' voluto: quello che deve arrivare
 * sull'iPad e' esattamente il file che il server pubblica.
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const PORT = process.env.PORT ?? '8123';
const ROOT = process.env.ROOT ?? '.';
const URL_APP = `http://127.0.0.1:${PORT}/index.html`;
const PAGES_JS = `${ROOT}/js/pages.js`;
const originale = readFileSync(PAGES_JS, 'utf8');

// La voce del pesce, come la scrive il compilatore: l'indentazione dipende da
// tsc, quindi la cerchiamo con un'espressione regolare invece che a memoria.
const VOCE_PESCE = /\{\s*id:\s*'pesce',[^}]*\},/;

let failures = 0;
const ok = (m: string): void => console.log(`  ✓ ${m}`);
const fail = (m: string): void => { console.log(`  ✗ ${m}`); failures++; };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));

const pronta = (): Promise<unknown> =>
  page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());
const nCarte = (): Promise<number> =>
  page.evaluate(() => document.querySelectorAll('#gallery .card').length);

try {
  console.log('\n=== installazione ===');
  await page.goto(URL_APP);
  await pronta();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 })
    .catch(() => {});
  // quanti disegni ci sono davvero: cosi' il test non va ricablato ogni volta
  // che se ne aggiunge uno
  const attesi = await nCarte();
  console.log(`  (${attesi} disegni in galleria)`);
  const attivo = await page.evaluate(() => !!navigator.serviceWorker.controller);
  attivo ? ok('service worker attivo e in controllo') : fail('service worker non ha preso il controllo');

  const inCache = await page.evaluate(async () => {
    const keys = await caches.keys();
    if (!keys.length) return 0;
    const c = await caches.open(keys[0]);
    return (await c.keys()).length;
  });
  inCache >= 18 ? ok(`${inCache} file in cache`) : fail(`solo ${inCache} file in cache`);

  console.log('\n=== senza rete ===');
  await context.setOffline(true);
  await page.reload();
  await pronta();
  const aree = await page.evaluate(() => window.__pastellandia.regions()!.regions.length);
  aree > 5 ? ok(`l'app parte offline e riconosce ${aree} aree`) : fail(`offline rotta (${aree} aree)`);
  const carteOffline = await nCarte();
  carteOffline === attesi
    ? ok(`galleria completa offline (${attesi} disegni)`)
    : fail(`galleria offline con ${carteOffline} disegni invece di ${attesi}`);

  console.log('\n=== un deploy nuovo arriva? ===');
  await context.setOffline(false);
  const voce = originale.match(VOCE_PESCE);
  if (!voce) throw new Error(`${PAGES_JS}: la voce del pesce non si trova (ricompilato?)`);
  writeFileSync(PAGES_JS, originale.replace(
    voce[0],
    `${voce[0]}\n{ id: 'prova', name: 'Prova', file: 'art/pesce.svg' },`,
  ));
  await page.reload();          // serve la copia in cache, e aggiorna in sottofondo
  await pronta();
  const primo = await nCarte();
  primo === attesi
    ? ok('primo avvio dopo il deploy: parte subito con la copia in cache')
    : fail(`attesi ${attesi} disegni, trovati ${primo}`);
  await page.waitForTimeout(1000);
  await page.reload();          // adesso deve vedere la versione nuova
  await pronta();
  const secondo = await nCarte();
  secondo === attesi + 1
    ? ok(`secondo avvio: prende la versione nuova (${attesi + 1} disegni)`)
    : fail(`aggiornamento non arrivato (${secondo} disegni invece di ${attesi + 1})`);
} finally {
  writeFileSync(PAGES_JS, originale);
  await browser.close();
}

console.log(failures === 0 ? '\nTUTTO OK ✅' : `\n${failures} PROBLEMI ❌`);
process.exit(failures === 0 ? 0 : 1);
