"use strict";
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
 *
 * Nota sui tipi: questo file resta uno script classico (niente import/export),
 * cosi' `sw.js` si puo' registrare senza `{ type: 'module' }`. Per questo il
 * global tipizzato si prende con un cast invece di ridichiarare `self`.
 */
const sw = self;
const CACHE_VERSION = 'pastellandia-v1';
const ASSETS = [
    './',
    './index.html',
    './manifest.webmanifest',
    './css/style.css',
    './js/main.js',
    './js/canvas.js',
    './js/regions.js',
    './js/brushes.js',
    './js/sounds.js',
    './js/stickers.js',
    './js/storage.js',
    './js/pages.js',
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
    './icons/icon-192.png',
    './icons/icon-512.png',
];
sw.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE_VERSION)
        .then((c) => c.addAll(ASSETS))
        .then(() => sw.skipWaiting()));
});
sw.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
        .then(() => sw.clients.claim()));
});
sw.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET')
        return;
    if (new URL(e.request.url).origin !== location.origin)
        return;
    e.respondWith((async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(e.request);
        const fresh = fetch(e.request)
            .then((res) => {
            if (res && res.ok)
                cache.put(e.request, res.clone());
            return res;
        })
            .catch(() => null);
        if (cached) {
            // aggiorna in sottofondo per il prossimo avvio
            try {
                e.waitUntil(fresh);
            }
            catch { /* evento già chiuso: pazienza */ }
            return cached;
        }
        return (await fresh) ?? new Response('offline', { status: 503 });
    })());
});
