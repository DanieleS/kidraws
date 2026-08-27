/**
 * canvas.ts — due aiuti che servono a tutti i moduli che disegnano.
 *
 * `getContext` puo' restituire null (contesto gia' chiesto con un altro tipo,
 * memoria finita): senza l'app non puo' funzionare, quindi tanto vale fermarsi
 * subito con un messaggio chiaro invece di trascinarsi dietro un null.
 */
/** Un canvas fuori schermo della dimensione data. */
export function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}
/** Il contesto 2d di un canvas. */
export function ctx2d(canvas, options) {
    const ctx = canvas.getContext('2d', options);
    if (!ctx)
        throw new Error('contesto 2d non disponibile');
    return ctx;
}
