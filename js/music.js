/**
 * music.js — la musica di sottofondo: due brani che si passano il turno.
 *
 * A differenza dei rumori degli strumenti (sintetizzati in `sounds.js`) qui i
 * file ci sono per forza: una ninnananna non si tira fuori da un anello di
 * rumore. Sono due mp3 mono a 96 kbps, ~1,6 MB l'uno, normalizzati tutti e due
 * a -20 LUFS perche' il passaggio da uno all'altro non si senta come uno
 * scalino di volume, e con la coda tagliata (la dissolvenza finale la facciamo
 * noi, meglio).
 *
 * Il passaggio e' un **cross fade a potenza costante**: quando al brano in
 * corso mancano `OVERLAP` secondi parte l'altro, uno scende e l'altro sale
 * seguendo cos/sin. Con una dissolvenza lineare, a meta' strada i due brani
 * sommati farebbero un buco di volume (0,5 + 0,5 di ampiezza = -6 dB); con
 * cos/sin la somma delle potenze resta 1 e non si sente nessun avvallamento.
 *
 * Ogni brano ha il suo `<audio>`, che passa da un GainNode della Web Audio:
 * su iPad `audio.volume` e' di sola lettura (iOS lo ignora: il volume lo
 * decidono i tasti fisici), quindi le dissolvenze si possono fare solo di la'.
 * Il contesto e' lo stesso dei rumori degli strumenti, ma la musica non passa
 * dal compressore: le botte del secchiello la farebbero "respirare".
 */

import { audioContext } from './sounds.js';

const KEY = 'musica';

const OVERLAP = 6;    // s di sovrapposizione fra un brano e l'altro
const FADE = 1.5;     // s di dissolvenza quando la musica parte o si zittisce
const GAIN = 0.5;     // volume di crociera: sotto le voci degli strumenti
const TICK = 250;     // ms fra due controlli di "quanto manca alla fine"

/** I brani, in ordine di rotazione. */
export const TRACKS = [
  { id: 'ninnananna', name: 'Ninnananna', file: 'audio/ninnananna.mp3' },
  { id: 'mattino', name: 'Mattino', file: 'audio/mattino.mp3' },
];

/**
 * La curva di una dissolvenza a potenza costante, campionata in `n` punti.
 * `rising` e' quella che sale (sin), l'altra scende (cos).
 */
export function fadeCurve(rising, n = 64) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (Math.PI / 2);
    a[i] = rising ? Math.sin(t) : Math.cos(t);
  }
  return a;
}

const UP = fadeCurve(true);
const DOWN = fadeCurve(false);

function stored() {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}

class Music {
  constructor() {
    this.enabled = stored();
    this.overlap = OVERLAP;
    this.ctx = null;
    this.master = null;
    this.players = [];   // { track, el, gain }, uno per brano
    this.current = -1;   // indice del brano che sta suonando
    this.fading = false; // cross fade in corso: non farne partire un altro
    this.timer = null;
  }

  /**
   * Accende o spegne la musica. La scelta viene ricordata: se la mamma la
   * zittisce, resta zitta anche riaprendo l'app.
   */
  setEnabled(on) {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* pazienza */ }
    if (on) this.unlock();
    else this.silence();
  }

  /**
   * Da chiamare dentro un gesto dell'utente: prima i browser non lasciano
   * partire ne' il contesto audio ne' un `<audio>`. Se la musica sta gia'
   * suonando non fa niente, quindi si puo' chiamare a ogni tocco.
   */
  unlock() {
    if (!this.enabled) return;
    const ctx = audioContext();
    if (!ctx) return;
    if (!this.ctx) this.build(ctx);
    if (this.current < 0) this.begin(Math.floor(Math.random() * this.players.length));
    else this.players[this.current].el.play().catch(() => {});
  }

  /** Un `<audio>` per brano, ognuno col suo rubinetto. */
  build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = GAIN;
    this.master.connect(ctx.destination);

    for (const track of TRACKS) {
      const el = new Audio(track.file);
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      // niente loop: alla fine ci pensa il cross fade a passare all'altro
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain);
      gain.connect(this.master);
      this.players.push({ track, el, gain });
    }

    // iOS vuole un gesto per **ogni** elemento: il secondo brano parte da solo
    // due minuti dopo, quindi il permesso ce lo prendiamo adesso che il dito e'
    // sullo schermo, con una riproduzione lunga zero (i volumi sono a 0, non si
    // sente niente). Chi nel frattempo e' diventato il brano in corso resta in
    // riproduzione: la pausa arriverebbe dopo, e lo fermerebbe appena partito.
    for (const p of this.players) {
      p.el.play()
        .then(() => { if (this.players[this.current] !== p) p.el.pause(); })
        .catch(() => {});
    }
  }

  /** Fa partire un brano da capo, con la dissolvenza in entrata. */
  begin(i) {
    const p = this.players[i];
    if (!p) return;
    this.current = i;
    p.el.currentTime = 0;
    p.el.play().catch(() => {});
    const now = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setValueAtTime(0, now);
    p.gain.gain.setValueCurveAtTime(UP, now, FADE);
    this.watch();
  }

  /** Controlla ogni TICK quanto manca alla fine del brano in corso. */
  watch() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      const p = this.players[this.current];
      if (!p || this.fading || !this.enabled) return;
      if (p.el.paused) {
        // non e' partito, o l'ha fermato il sistema (una telefonata, l'iPad
        // bloccato): riprova, se non e' l'app a essere in secondo piano
        if (!document.hidden) p.el.play().catch(() => {});
        return;
      }
      const dur = p.el.duration;
      if (!Number.isFinite(dur)) return;
      if (dur - p.el.currentTime <= this.overlap) this.crossfade();
    }, TICK);
  }

  /** Il passaggio: l'altro brano parte mentre questo sta ancora finendo. */
  crossfade() {
    const from = this.players[this.current];
    const next = (this.current + 1) % this.players.length;
    const to = this.players[next];
    const d = this.overlap;
    const now = this.ctx.currentTime;

    // un solo brano (o un solo elemento): non c'e' niente da sovrapporre
    if (to === from) {
      from.el.currentTime = 0;
      return;
    }

    this.fading = true;
    to.el.currentTime = 0;
    to.el.play().catch(() => {});

    from.gain.gain.cancelScheduledValues(now);
    from.gain.gain.setValueAtTime(from.gain.gain.value, now);
    from.gain.gain.setValueCurveAtTime(DOWN, now, d);

    to.gain.gain.cancelScheduledValues(now);
    to.gain.gain.setValueAtTime(0, now);
    to.gain.gain.setValueCurveAtTime(UP, now, d);

    this.current = next;
    setTimeout(() => {
      from.el.pause();
      from.el.currentTime = 0;
      this.fading = false;
    }, d * 1000 + 120);
  }

  /** Zittisce e ferma tutto, sfumando (uno stacco secco si sentirebbe). */
  silence() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const p of this.players) {
      p.gain.gain.cancelScheduledValues(now);
      p.gain.gain.setValueAtTime(p.gain.gain.value, now);
      p.gain.gain.linearRampToValueAtTime(0, now + FADE);
    }
    setTimeout(() => {
      if (this.enabled) return; // nel frattempo l'hanno riaccesa
      for (const p of this.players) {
        p.el.pause();
        p.el.currentTime = 0;
      }
      this.current = -1;
      this.fading = false;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    }, FADE * 1000 + 120);
  }

  /**
   * L'app va in secondo piano (o l'iPad si blocca): la musica si mette in
   * pausa dov'e'. Al ritorno riprende da li'.
   */
  pauseAll() {
    for (const p of this.players) p.el.pause();
  }

  resumeAll() {
    if (!this.enabled || this.current < 0) return;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.players[this.current].el.play().catch(() => {});
    if (this.fading) {
      const other = this.players[(this.current + this.players.length - 1) % this.players.length];
      other.el.play().catch(() => {});
    }
  }
}

export const music = new Music();
