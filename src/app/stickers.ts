/**
 * stickers.ts — adesivi.
 *
 * Sono emoji disegnate sul canvas: zero asset da gestire e su iPad vengono
 * renderizzate a colori dal font di sistema. Se un domani vuoi disegni tuoi,
 * basta sostituire `drawSticker` con un drawImage di un PNG/SVG.
 */

/** Un adesivo appoggiato sul foglio. */
export interface Sticker {
  emoji: string;
  x: number;
  y: number;
  size: number;
  /** rotazione in radianti; assente vale 0 */
  rot?: number;
}

export const STICKERS: readonly string[] = [
  '⭐', '🌈', '❤️', '🌸', '🦋', '🐞', '✨', '🍓',
  '🎈', '🦄', '🐠', '🌟', '🍀', '☀️', '🐢', '🍎',
  '👑', '🎀', '🧁', '🐻',
];

export function drawSticker(ctx: CanvasRenderingContext2D, s: Sticker): void {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot ?? 0);
  ctx.font = `${s.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.emoji, 0, 0);
  ctx.restore();
}

export function drawStickers(ctx: CanvasRenderingContext2D, list: readonly Sticker[]): void {
  for (const s of list) drawSticker(ctx, s);
}

/** L'adesivo piu' in alto che contiene il punto (per spostarlo), -1 se nessuno. */
export function stickerAt(list: readonly Sticker[], x: number, y: number): number {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (Math.hypot(x - s.x, y - s.y) <= s.size * 0.55) return i;
  }
  return -1;
}
