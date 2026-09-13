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
const CACHE_VERSION = 'pastellandia-v1';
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
  './js/music.js',
  './js/icons.js',
  './js/art.js',
  './js/covers.js',
  './fonts/fredoka.woff2',
  './art/pesce.svg',
  './art/polpo.svg',
  './art/tartaruga.svg',
  './art/granchio.svg',
  './art/balena.svg',
  './art/dinosauro.svg',
  './art/brontosauro.svg',
  './art/triceratopo.svg',
  './art/trex.svg',
  './art/fiore.svg',
  './art/farfalla.svg',
  './art/ape.svg',
  './art/gatto.svg',
  './art/macchina.svg',
  './art/barca.svg',
  './art/maialino.svg',
  './art/mucca.svg',
  './art/pulcino.svg',
  './art/coniglio.svg',
  './art/razzo.svg',
  './art/astronave.svg',
  './art/torta.svg',
  './art/gelato.svg',
  './art/treno.svg',
  './audio/ninnananna.mp3',
  './audio/mattino.mp3',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then((c) => c.addAll(ASSETS))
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
    // le richieste a pezzi non stanno in cache con l'header: si cerca l'intero
    const cached = await cache.match(e.request, { ignoreVary: true });

    if (cached && range) return partial(cached, range);

    const fresh = fetch(e.request)
      .then((res) => {
        // un 206 in cache non ci va (e non ci starebbe: Cache API lo rifiuta)
        if (res && res.ok && res.status !== 206) cache.put(e.request, res.clone());
        return res;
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
