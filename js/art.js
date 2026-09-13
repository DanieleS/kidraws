/**
 * art.js — caricare un disegno e tenerne solo l'inchiostro.
 *
 * Serve al foglio (main.js) e alle copertine dei temi (covers.js), che
 * rasterizzano gli stessi disegni a meta' risoluzione.
 */

/** Carica un'immagine passando da un blob same-origin, cosi' getImageData non viene bloccato. */
export function loadArtImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        return r.blob();
      })
      .then((blob) => {
        const objUrl = URL.createObjectURL(blob);
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          reject(new Error(`immagine non caricata: ${url}`));
        };
        img.src = objUrl;
      })
      .catch(reject);
  });
}

/**
 * Disegna `img` centrata e senza deformarla dentro un canvas w x h: cosi' va
 * bene qualunque proporzione (un A4 verticale scaricato, un quadrato...) e i
 * margini diventano parte dello sfondo colorabile.
 */
export function drawArtCentered(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scala = Math.min(w / iw, h / ih);
  const dw = iw * scala;
  const dh = ih * scala;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/**
 * Tiene solo l'inchiostro del disegno, buttando il fondo.
 *
 * Serve per la line art raster: un PNG scaricato ha il fondo bianco OPACO, e
 * siccome le linee stanno sopra il livello del colore, quel bianco coprirebbe
 * tutto quello che viene colorato. Qui ogni pixel diventa nero con
 * trasparenza pari a quanto e' scuro: il fondo sparisce, le linee restano e
 * l'antialiasing si conserva.
 *
 * La formula tiene conto dell'alpha di partenza (colore visto su bianco),
 * quindi va bene anche per i nostri SVG, che il fondo trasparente lo hanno
 * gia': per loro e' quasi un'operazione a vuoto.
 */
export function soloInchiostro(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const suBianco = lum * a + 255 * (1 - a);
    d[i] = 0;
    d[i + 1] = 0;
    d[i + 2] = 0;
    d[i + 3] = 255 - Math.round(suBianco);
  }
  ctx.putImageData(img, 0, 0);
}
