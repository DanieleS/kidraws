import { EXTRA_PAGES } from './extra-pages.js';
import { MORBIDI_V2_PAGES } from './morbidi-v2-pages.js';

/**
 * pages.js — i disegni, raggruppati per tema.
 *
 * Ogni tema ha una `cover` (l'id del disegno che fa da copertina nella
 * schermata dei temi: l'app lo colora da sola con la sua `palette`, su un
 * fondo `tint`) e la `tint` colora anche le carte del tema.
 *
 * Per aggiungerne uno: mettilo in art/, aggiungi una riga nel tema giusto e
 * aggiungi il file alla lista in sw.js (così è disponibile offline).
 * Funziona con SVG e con PNG/JPG (linee scure su fondo chiaro), purché le aree
 * siano chiuse. Proporzione 7:5, es. 1820x1300.
 *
 * L’album Morbidi amici si genera con `python3 tools/draw_pages.py`: così lo stile
 * resta coerente e gli attacchi cadono esatti sui contorni.
 */
export const THEMES = [
  {
    id: 'mare',
    name: 'Mare',
    icon: '🐠',
    cover: 'pesce',
    tint: '#dff3ff',
    palette: ['#ffa62b', '#ff7b54', '#ffd93d', '#4cc86a', '#1fc4b8', '#ff4d6d', '#9edcff'],
    pages: [
      { id: 'pesce',     name: 'Pesciolino', file: 'art/pesce.svg' },
      { id: 'polpo',     name: 'Polpo',      file: 'art/polpo.svg' },
      { id: 'tartaruga', name: 'Tartaruga',  file: 'art/tartaruga.svg' },
      { id: 'granchio',  name: 'Granchio',   file: 'art/granchio.svg' },
      { id: 'balena',    name: 'Balena',     file: 'art/balena.svg' },
      { id: 'barca',     name: 'Barca',      file: 'art/barca.svg' },
    ],
  },
  {
    id: 'fattoria',
    name: 'Fattoria',
    icon: '🐷',
    cover: 'maialino',
    tint: '#eaf7d9',
    palette: ['#ffb3c7', '#ff9ecb', '#f7c9a3', '#b06a3b', '#ffd93d', '#4cc86a', '#ff7b54'],
    pages: [
      { id: 'maialino', name: 'Maialino', file: 'art/maialino.svg' },
      { id: 'mucca',    name: 'Mucca',    file: 'art/mucca.svg' },
      { id: 'pulcino',  name: 'Pulcino',  file: 'art/pulcino.svg' },
      { id: 'coniglio', name: 'Coniglio', file: 'art/coniglio.svg' },
    ],
  },
  {
    id: 'dinosauri',
    name: 'Dinosauri',
    icon: '🦕',
    cover: 'dinosauro',
    tint: '#fff3c4',
    palette: ['#4cc86a', '#c5e75f', '#ffa62b', '#ff7b54', '#1fc4b8', '#ffd93d', '#8b5cf6'],
    pages: [
      { id: 'dinosauro',   name: 'Stegosauro',  file: 'art/dinosauro.svg' },
      { id: 'brontosauro', name: 'Brontosauro', file: 'art/brontosauro.svg' },
      { id: 'triceratopo', name: 'Triceratopo', file: 'art/triceratopo.svg' },
      { id: 'trex',        name: 'T-Rex',       file: 'art/trex.svg' },
    ],
  },
  {
    id: 'giardino',
    name: 'Giardino',
    icon: '🌼',
    cover: 'fiore',
    tint: '#e4f2ff',
    palette: ['#ff4d6d', '#ffd93d', '#4cc86a', '#c5e75f', '#ffa62b', '#ff9ecb', '#3aa0ff'],
    pages: [
      { id: 'fiore',    name: 'Fiore',    file: 'art/fiore.svg' },
      { id: 'farfalla', name: 'Farfalla', file: 'art/farfalla.svg' },
      { id: 'ape',      name: 'Ape',      file: 'art/ape.svg' },
      { id: 'gatto',    name: 'Gattino',  file: 'art/gatto.svg' },
    ],
  },
  {
    id: 'spazio',
    name: 'Spazio',
    icon: '🚀',
    cover: 'razzo',
    tint: '#e6e4ff',
    palette: ['#ff4d6d', '#3aa0ff', '#ffd93d', '#ffa62b', '#8b5cf6', '#1fc4b8', '#c4b5fd'],
    pages: [
      { id: 'razzo',     name: 'Razzo',     file: 'art/razzo.svg' },
      { id: 'astronave', name: 'Astronave', file: 'art/astronave.svg' },
    ],
  },
  {
    id: 'festa',
    name: 'Festa',
    icon: '🎂',
    cover: 'torta',
    tint: '#ffe4ee',
    palette: ['#ff9ecb', '#c4b5fd', '#ffd93d', '#ff4d6d', '#9edcff', '#c5e75f', '#ffa62b'],
    pages: [
      { id: 'torta',  name: 'Torta',  file: 'art/torta.svg' },
      { id: 'gelato', name: 'Gelato', file: 'art/gelato.svg' },
    ],
  },
  {
    id: 'strada',
    name: 'Per strada',
    icon: '🚗',
    cover: 'treno',
    tint: '#e2f5ee',
    palette: ['#ff4d6d', '#3aa0ff', '#ffd93d', '#4cc86a', '#ffa62b', '#a3adb8', '#8b5cf6'],
    pages: [
      { id: 'macchina', name: 'Macchina', file: 'art/macchina.svg' },
      { id: 'treno',    name: 'Treno',    file: 'art/treno.svg' },
    ],
  },
];

// Nuova geometria = nuove chiavi di salvataggio: i colori del vecchio album
// restano in IndexedDB senza essere sovrapposti ai contorni nuovi.
export const ART_EDITION = 'morbidi-v1';
for (const theme of THEMES) {
  theme.cover = `${theme.cover}-${ART_EDITION}`;
  theme.pages = theme.pages.map((page) => ({
    ...page,
    id: `${page.id}-${ART_EDITION}`,
    file: `art/${ART_EDITION}/${page.id}.svg`,
  }));
}

// Estensione raster → SVG: identità stabili, nessuna modifica ai salvataggi esistenti.
// Morbidi amici v2 (tools/draw_morbidi_v2.py) in coda ai rispettivi temi.
for (const page of [...EXTRA_PAGES, ...MORBIDI_V2_PAGES]) {
  const theme = THEMES.find((theme) => theme.id === page.theme);
  if (!theme) throw new Error(`Tema sconosciuto: ${page.theme}`);
  const { theme: _, ...entry } = page;
  theme.pages.push(entry);
}

/** Elenco piatto, con il tema di provenienza attaccato a ogni disegno. */
export const PAGES = THEMES.flatMap((t) => t.pages.map((p) => ({ ...p, theme: t.id })));

