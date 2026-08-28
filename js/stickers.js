/**
 * stickers.js — adesivi.
 *
 * Sono emoji disegnate sul canvas: zero asset da gestire e su iPad vengono
 * renderizzate a colori dal font di sistema. Se un domani vuoi disegni tuoi,
 * basta sostituire `drawSticker` con un drawImage di un PNG/SVG.
 */

export const STICKERS = [
  '⭐', '🌈', '❤️', '🌸', '🦋', '🐞', '✨', '🍓',
  '🎈', '🦄', '🐠', '🌟', '🍀', '☀️', '🐢', '🍎',
  '👑', '🎀', '🧁', '🐻',
];

export function drawSticker(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot || 0);
  ctx.font = `${s.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.emoji, 0, 0);
  ctx.restore();
}

/**
 * @param {?{x:number,y:number,w:number,h:number}} rect se dato, salta gli
 *        adesivi che stanno tutti fuori: durante un tratto si ridisegna solo
 *        un fazzoletto di pagina e gli altri sono lavoro buttato.
 */
export function drawStickers(ctx, list, rect) {
  for (const s of list) {
    if (rect) {
      const r = s.size * 0.75; // l'emoji sta abbondantemente dentro questo raggio
      if (s.x + r < rect.x || s.x - r > rect.x + rect.w) continue;
      if (s.y + r < rect.y || s.y - r > rect.y + rect.h) continue;
    }
    drawSticker(ctx, s);
  }
}

/** L'adesivo piu' in alto che contiene il punto (per spostarlo). */
export function stickerAt(list, x, y) {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (Math.hypot(x - s.x, y - s.y) <= s.size * 0.55) return i;
  }
  return -1;
}
