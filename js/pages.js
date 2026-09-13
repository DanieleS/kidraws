/**
 * pages.js — i disegni, raggruppati per tema.
 *
 * Per aggiungerne uno: mettilo in art/, aggiungi una riga nel tema giusto e
 * aggiungi il file alla lista in sw.js (così è disponibile offline).
 * Funziona con SVG e con PNG/JPG (linee scure su fondo chiaro), purché le aree
 * siano chiuse. Proporzione 7:5, es. 1820x1300.
 *
 * I disegni nuovi si generano con `python3 tools/draw_pages.py`: così lo stile
 * resta coerente e gli attacchi cadono esatti sui contorni.
 */
export const THEMES = [
  {
    id: 'mare',
    name: 'Mare',
    icon: '🐠',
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
    pages: [
      { id: 'razzo',     name: 'Razzo',     file: 'art/razzo.svg' },
      { id: 'astronave', name: 'Astronave', file: 'art/astronave.svg' },
    ],
  },
  {
    id: 'festa',
    name: 'Festa',
    icon: '🎂',
    pages: [
      { id: 'torta',  name: 'Torta',  file: 'art/torta.svg' },
      { id: 'gelato', name: 'Gelato', file: 'art/gelato.svg' },
    ],
  },
  {
    id: 'strada',
    name: 'Per strada',
    icon: '🚗',
    pages: [
      { id: 'macchina', name: 'Macchina', file: 'art/macchina.svg' },
      { id: 'treno',    name: 'Treno',    file: 'art/treno.svg' },
    ],
  },
];

/** Elenco piatto, con il tema di provenienza attaccato a ogni disegno. */
export const PAGES = THEMES.flatMap((t) => t.pages.map((p) => ({ ...p, theme: t.id })));
