/**
 * Service worker: l'app funziona anche senza rete e si aggiorna da sola.
 *
 * Strategia "stale-while-revalidate": rispondiamo subito con la copia in cache
 * (avvio istantaneo, e offline funziona) e in parallelo scarichiamo la versione
 * nuova per la volta dopo. Cosi' un deploy arriva sull'iPad al secondo avvio,
 * senza dover toccare CACHE_VERSION a ogni push.
 *
 * Non ricarichiamo la pagina da soli: se lo facessimo mentre la bimba sta
 * colorando le sparirebbe il disegno sotto le mani.
 */
// v2: le copie in cache della v1 potevano essere risposte "redirette" (vedi
// pulita()), inservibili per aprire l'app: meglio buttarle e rifarle
// v4: 20 nuove tavole raster → SVG, per un totale di 44 disegni offline.
// v7: 9 disegni Morbidi amici v2, per un totale di 53.
const CACHE_VERSION = 'pastellandia-v7-morbidi-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/main.js',
  './js/regions.js',
  './js/brushes.js',
  './js/sounds.js',
  './js/stickers.js',
  './js/storage.js',
  './js/pages.js',
  './js/extra-pages.js',
  './js/morbidi-v2-pages.js',
  './js/music.js',
  './js/icons.js',
  './js/tool-art.js',
  './js/art.js',
  './js/covers.js',
  './fonts/fredoka.woff2',
  './art/morbidi-v1/pesce.svg',
  './art/morbidi-v1/polpo.svg',
  './art/morbidi-v1/tartaruga.svg',
  './art/morbidi-v1/granchio.svg',
  './art/morbidi-v1/balena.svg',
  './art/morbidi-v1/dinosauro.svg',
  './art/morbidi-v1/brontosauro.svg',
  './art/morbidi-v1/triceratopo.svg',
  './art/morbidi-v1/trex.svg',
  './art/morbidi-v1/fiore.svg',
  './art/morbidi-v1/farfalla.svg',
  './art/morbidi-v1/ape.svg',
  './art/morbidi-v1/gatto.svg',
  './art/morbidi-v1/macchina.svg',
  './art/morbidi-v1/barca.svg',
  './art/morbidi-v1/maialino.svg',
  './art/morbidi-v1/mucca.svg',
  './art/morbidi-v1/pulcino.svg',
  './art/morbidi-v1/coniglio.svg',
  './art/morbidi-v1/razzo.svg',
  './art/morbidi-v1/astronave.svg',
  './art/morbidi-v1/torta.svg',
  './art/morbidi-v1/gelato.svg',
  './art/morbidi-v1/treno.svg',
  './art/morbidi-extra-v1/cavalluccio.svg',
  './art/morbidi-extra-v1/medusa.svg',
  './art/morbidi-extra-v1/stella-marina.svg',
  './art/morbidi-extra-v1/squaletto.svg',
  './art/morbidi-extra-v1/cagnolino.svg',
  './art/morbidi-extra-v1/pecorella.svg',
  './art/morbidi-extra-v1/cavallino.svg',
  './art/morbidi-extra-v1/anatroccolo.svg',
  './art/morbidi-extra-v1/pterodattilo.svg',
  './art/morbidi-extra-v1/anchilosauro.svg',
  './art/morbidi-extra-v1/coccinella.svg',
  './art/morbidi-extra-v1/chiocciola-v2.svg',
  './art/morbidi-extra-v1/riccio.svg',
  './art/morbidi-extra-v1/ranocchio.svg',
  './art/morbidi-extra-v1/astronauta.svg',
  './art/morbidi-extra-v1/rover.svg',
  './art/morbidi-extra-v1/cupcake.svg',
  './art/morbidi-extra-v1/palloncini.svg',
  './art/morbidi-extra-v1/camioncino.svg',
  './art/morbidi-extra-v1/elicottero-v2.svg',
  './art/morbidi-v2/pinguino.svg',
  './art/morbidi-v2/sottomarino.svg',
  './art/morbidi-v2/topolino.svg',
  './art/morbidi-v2/gufo.svg',
  './art/morbidi-v2/sole.svg',
  './art/morbidi-v2/cucciolo.svg',
  './art/morbidi-v2/pianeta.svg',
  './art/morbidi-v2/regalo.svg',
  './art/morbidi-v2/autobus.svg',
  './audio/ninnananna.mp3',
  './audio/mattino.mp3',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

/**
 * Cloudflare Pages non serve `/index.html`: risponde con un 308 verso `/`.
 * fetch() segue il redirect da solo, ma la risposta che ne esce si porta
 * dietro il segno `redirected`, e il browser si rifiuta di aprire una pagina
 * con una risposta cosi' presa dal service worker ("Response served by service
 * worker has redirections"). Online non se ne accorge nessuno, offline l'app
 * installata non parte. Quindi in cache ci va sempre una copia pulita: stesso
 * contenuto, stesse intestazioni, niente redirect.
 */
async function pulita(res) {
  if (!res || !res.redirected) return res;
  return new Response(await res.blob(), {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then((c) => Promise.all(ASSETS.map(async (url) => {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        await c.put(url, await pulita(res));
      })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/**
 * Un pezzo di file, per chi lo chiede a pezzi. Safari non si accontenta di un
 * 200 con tutto il file quando riproduce un `<audio>`: vuole un 206 con il
 * tratto richiesto, altrimenti la musica non parte (e offline non c'e' la rete
 * a cui girare la domanda).
 */
async function partial(res, range) {
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) return res;
  const start = m[1] ? Number(m[1]) : 0;
  const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  if (start >= buf.byteLength || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${buf.byteLength}` },
    });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;

  const range = e.request.headers.get('range');

  e.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    // Aprire l'app, da qualunque indirizzo ci si arrivi (`/`, `/index.html`,
    // con o senza `?qualcosa`), e' sempre la stessa pagina: la teniamo sotto
    // `./` e la riscarichiamo da li'. Chiedendo `/index.html` torna solo il
    // redirect, e la copia in cache non si aggiornerebbe mai piu'.
    const req = e.request.mode === 'navigate' ? new Request('./') : e.request;
    // le richieste a pezzi non stanno in cache con l'header: si cerca l'intero
    const cached = await pulita(await cache.match(req, { ignoreVary: true }));

    if (cached && range) return partial(cached, range);

    const fresh = fetch(req)
      .then(async (res) => {
        // un 206 in cache non ci va (e non ci starebbe: Cache API lo rifiuta)
        if (res && res.ok && res.status !== 206) await cache.put(req, await pulita(res.clone()));
        return pulita(res);
      })
      .catch(() => null);

    if (cached) {
      // aggiorna in sottofondo per il prossimo avvio
      try { e.waitUntil(fresh); } catch { /* evento già chiuso: pazienza */ }
      return cached;
    }
    return (await fresh) || new Response('offline', { status: 503 });
  })());
});

