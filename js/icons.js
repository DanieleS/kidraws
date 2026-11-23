/**
 * icons.js — le icone dell'interfaccia, disegnate.
 *
 * Erano emoji: comode, ma ogni sistema le disegna a modo suo, non si possono
 * colorare e stonano con uno stile a contorni spessi. Queste sono tratti SVG
 * su griglia 24, con lo spessore e il colore che decide il CSS
 * (`currentColor`): lo strumento scelto cambia colore, le icone lo seguono.
 *
 * Gli adesivi restano emoji: li' sono contenuto, non interfaccia.
 */

const PATHS = {
  // strumenti
  pennarello: '<path d="M14 3l7 7-9 9H5v-7z"/><path d="M12 5l7 7"/><path d="M5 19l-2 2"/>',
  pastello: '<path d="M9 3h6v3l1 12H8L9 6z"/><path d="M8 18h8v3H8z"/><path d="M9 6h6"/>',
  pennello: '<path d="M20 3c-4 2-8 7-10 10l2 2c3-2 8-6 10-10z"/><path d="M10 13c-2 0-4 1-4 4 0 1-1 2-2 3 3 0 7 0 8-3 0-1 0-2-1-3"/>',
  matita: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/><path d="M5 16l3 3"/>',
  spruzzo: '<rect x="8" y="9" width="8" height="12" rx="2"/><path d="M11 9V6h2v3"/><path d="M10 6V4h4"/><path d="M18 5h.01M20 8h.01M18 11h.01M21 4h.01"/>',
  brillantini: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z"/>',
  arcobaleno: '<path d="M3 18a9 9 0 0 1 18 0"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M10.5 18a1.5 1.5 0 0 1 3 0"/>',
  riempi: '<path d="M5 9h14l-1.5 11h-11z"/><path d="M8 9a4 4 0 0 1 8 0"/><path d="M21 12c0 1.5-1 2.5-1 4a1 1 0 0 0 2 0c0-1.5-1-2.5-1-4z"/>',
  gomma: '<path d="M4 15l9-9 6 6-9 9H7z"/><path d="M8.5 10.5l6 6"/><path d="M4 21h16"/>',
  sticker: '<path d="M5 4h14v9l-5 5H5z"/><path d="M14 18v-5h5"/><path d="M9 9h.01M14 9h.01"/><path d="M9 12.5c1 1.2 3 1.2 4 0"/>',
  // servizio
  galleria: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 5"/><circle cx="16" cy="9" r="1.2"/>',
  schermo: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  schermoEsci: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  annulla: '<path d="M9 14L4 9l5-5"/><path d="M4 9h9a6 6 0 0 1 0 12h-3"/>',
  cestino: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  salva: '<path d="M12 3v11"/><path d="M8 10l4 4 4-4"/><path d="M4 15v4h16v-4"/>',
  suoni: '<path d="M4 10v4h3l4 4V6L7 10z"/><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 6a8 8 0 0 1 0 12"/>',
  suoniNo: '<path d="M4 10v4h3l4 4V6L7 10z"/><path d="M16 9l5 5M21 9l-5 5"/>',
  musica: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  musicaNo: '<path d="M9 18V5l10-2v6"/><circle cx="6.5" cy="18" r="2.5"/><path d="M15 15l5 5M20 15l-5 5"/>',
  mano: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 5a1.5 1.5 0 0 1 3 0v6M14 6a1.5 1.5 0 0 1 3 0v6M8 11a1.5 1.5 0 0 0-3 1v3c0 3.5 2.5 6 6 6h2c3.5 0 6-2.5 6-6v-3a1.5 1.5 0 0 0-3 0"/>',
  penna: '<path d="M12 21l-2-6 8-11 3 2-8 11z"/><path d="M10 15l3 2"/><path d="M4 21h5"/>',
  ingranaggio: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/><circle cx="12" cy="12" r="6.5"/>',
  // navigazione
  giu: '<path d="M6 9l6 6 6-6"/>',
  su: '<path d="M6 15l6-6 6 6"/>',
  indietro: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  sorriso: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M8.5 14c1.5 2 5.5 2 7 0"/>',
};

/**
 * @param {string} name una chiave di PATHS
 * @param {number} size lato in px
 * @param {number} sw spessore del tratto (in unita' della griglia 24)
 */
export function icon(name, size = 26, sw = 2.2) {
  const d = PATHS[name] || PATHS.sorriso;
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" `
    + `stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

export const ICONS = Object.keys(PATHS);
