/**
 * Verifica il service worker: che l'app parta senza rete e che un file
 * modificato venga preso al secondo avvio (stale-while-revalidate).
 *
 * uso: PORT=8123 node tools/verify-offline.mjs
 * ROOT=<cartella> se il server non serve la radice del repo (es. il pacchetto
 * di deploy): il test deve modificare il file che il server sta davvero
 * servendo, altrimenti l'aggiornamento non puo' arrivare.
 * Il server va servito senza cache HTTP (http-server -c-1), come fa
 * Cloudflare Pages grazie al file _headers. Per provare anche i redirect di
 * Cloudflare (`/index.html` -> `/`) c'e' tools/serve-pages.mjs.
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
// le carte della galleria si costruiscono all'apertura, un tema alla volta:
// si conta l'elenco dei disegni caricato dal modulo, che e' quello che cambia
// quando arriva un pages.js nuovo
const nCarte = () => page.evaluate(() => window.__pastellandia.pages.length);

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
  const aree = await page.evaluate(() => window.__pastellandia.regions().regions.length);
  aree > 5 ? ok(`l'app parte offline e riconosce ${aree} aree`) : fail(`offline rotta (${aree} aree)`);
  // l'app installata si apre da start_url, e su Cloudflare Pages `/index.html`
  // e' un redirect: se il service worker risponde con una risposta rediretta
  // il browser la scarta ("Response served by service worker has redirections")
  // e sull'iPad non parte niente
  for (const indirizzo of [URL_APP, URL_APP.replace(/index\.html$/, '')]) {
    const r = await page.goto(indirizzo).then(() => pronta()).then(() => true, () => false);
    r ? ok(`offline si apre anche da ${new URL(indirizzo).pathname}`) : fail(`offline ${new URL(indirizzo).pathname} non si apre`);
  }
  const carteOffline = await nCarte();
  carteOffline === attesi
    ? ok(`galleria completa offline (${attesi} disegni)`)
    : fail(`galleria offline con ${carteOffline} disegni invece di ${attesi}`);

  console.log('\n=== un deploy nuovo arriva? ===');
  await context.setOffline(false);
  const ancora = "      { id: 'pesce',     name: 'Pesciolino', file: 'art/pesce.svg' },";
  if (!originale.includes(ancora)) throw new Error('pages.js: riga di riferimento non trovata');
  writeFileSync(PAGES_JS, originale.replace(
    ancora,
    ancora + "\n      { id: 'prova',     name: 'Prova',      file: 'art/pesce.svg' },"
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
