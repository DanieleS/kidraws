/**
 * pages.ts — i disegni, raggruppati per tema.
 *
 * Per aggiungerne uno: mettilo in art/, aggiungi una riga nel tema giusto e
 * aggiungi il file alla lista in src/sw/sw.ts (così è disponibile offline).
 * Funziona con SVG e con PNG/JPG (linee scure su fondo chiaro), purché le aree
 * siano chiuse. Proporzione 7:5, es. 1820x1300.
 *
 * I disegni nuovi si generano con `python3 tools/draw_pages.py`: così lo stile
 * resta coerente e gli attacchi cadono esatti sui contorni.
 */

/** Un disegno da colorare. */
export interface Page {
  id: string;
  name: string;
  /** percorso del file, relativo alla radice del sito */
  file: string;
}

/** Un tema della galleria. */
export interface Theme {
  id: string;
  name: string;
  icon: string;
  pages: Page[];
}

/** Un disegno con il tema di provenienza attaccato. */
export interface PageInTheme extends Page {
  theme: string;
}

export const THEMES: Theme[] = [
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
    id: 'strada',
    name: 'Per strada',
    icon: '🚗',
    pages: [
      { id: 'macchina', name: 'Macchina', file: 'art/macchina.svg' },
    ],
  },
];

/** Elenco piatto, con il tema di provenienza attaccato a ogni disegno. */
export const PAGES: PageInTheme[] = THEMES.flatMap(
  (t) => t.pages.map((p) => ({ ...p, theme: t.id })),
);
