/**
 * Verifica il service worker: che l'app parta senza rete e che un file
 * modificato venga preso al secondo avvio (stale-while-revalidate).
 *
 * uso: PORT=8123 node tools/verify-offline.mjs
 * ROOT=<cartella> se il server non serve la radice del repo (es. il pacchetto
 * di deploy): il test deve modificare il file che il server sta davvero
 * servendo, altrimenti l'aggiornamento non puo' arrivare.
 * Il server va servito senza cache HTTP (http-server -c-1), come fa
 * Cloudflare Pages grazie al file _headers.
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const PORT = process.env.PORT || '8123';
const ROOT = process.env.ROOT || '.';
const URL_APP = `http://127.0.0.1:${PORT}/index.html`;
const PAGES_JS = `${ROOT}/js/pages.js`;
const originale = readFileSync(PAGES_JS, 'utf8');

let failures = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const fail = (m) => { console.log(`  ✗ ${m}`); failures++; };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));

const pronta = () => page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());
const nCarte = () => page.evaluate(() => document.querySelectorAll('#gallery .card').length);

try {
  console.log('\n=== installazione ===');
  await page.goto(URL_APP);
  await pronta();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 })
    .catch(() => {});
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
  const aree = await page.evaluate(() => window.__pastellandia.regions().regions.length);
  aree > 5 ? ok(`l'app parte offline e riconosce ${aree} aree`) : fail(`offline rotta (${aree} aree)`);
  const carteOffline = await nCarte();
  carteOffline === 6 ? ok('galleria completa offline (6 disegni)') : fail(`galleria offline con ${carteOffline} disegni`);

  console.log('\n=== un deploy nuovo arriva? ===');
  await context.setOffline(false);
  writeFileSync(PAGES_JS, originale.replace(
    "  { id: 'dinosauro', name: 'Dinosauro',  file: 'art/dinosauro.svg' },",
    "  { id: 'dinosauro', name: 'Dinosauro',  file: 'art/dinosauro.svg' },\n  { id: 'prova',     name: 'Prova',      file: 'art/pesce.svg' },"
  ));
  await page.reload();          // serve la copia in cache, e aggiorna in sottofondo
  await pronta();
  const primo = await nCarte();
  primo === 6 ? ok('primo avvio dopo il deploy: parte subito con la copia in cache') : fail(`atteso 6 disegni, trovati ${primo}`);
  await page.waitForTimeout(1000);
  await page.reload();          // adesso deve vedere la versione nuova
  await pronta();
  const secondo = await nCarte();
  secondo === 7 ? ok('secondo avvio: prende la versione nuova (7 disegni)') : fail(`aggiornamento non arrivato (${secondo} disegni)`);
} finally {
  writeFileSync(PAGES_JS, originale);
  await browser.close();
}

console.log(failures === 0 ? '\nTUTTO OK ✅' : `\n${failures} PROBLEMI ❌`);
process.exit(failures === 0 ? 0 : 1);
