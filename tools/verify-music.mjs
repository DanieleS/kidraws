/**
 * Verifica la musica di sottofondo: che parta, che i due brani si passino il
 * turno **sovrapponendosi**, e che il pulsante la zittisca davvero.
 *
 * Il cross fade vero dura sei secondi e arriva dopo due minuti di musica: il
 * test lo accorcia (`music.overlap`) e sposta la testina a ridosso della fine,
 * cosi' il passaggio si osserva in pochi secondi invece che in due minuti.
 *
 * Controlla anche i file: che i due brani abbiano lo stesso volume medio (se
 * no, al cambio si sentirebbe uno scalino) e che non tocchino il fondoscala.
 *
 * uso: node tools/verify-music.mjs (con il server attivo su :8123)
 */
import { chromium } from 'playwright';

const PORT = process.env.PORT || '8123';

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));

let failures = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const fail = (m) => { console.log(`  ✗ ${m}`); failures++; };
const attendi = (ms) => page.waitForTimeout(ms);

/** Lo stato dei due lettori, visto da fuori. */
const stato = () => page.evaluate(() => {
  const m = window.__pastellandia.music;
  return {
    corrente: m.current,
    lettori: m.players.map((p) => ({
      id: p.track.id,
      suona: !p.el.paused,
      t: p.el.currentTime,
      durata: p.el.duration,
      g: p.gain.gain.value,
    })),
  };
});

try {
  await page.goto(`http://127.0.0.1:${PORT}/index.html`);
  await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());

  console.log('\n=== i file ===');
  const misure = await page.evaluate(async () => {
    const ctx = new OfflineAudioContext(1, 128, 44100);
    const out = [];
    for (const t of (await import('./js/music.js')).TRACKS) {
      const buf = await ctx.decodeAudioData(await (await fetch(t.file)).arrayBuffer());
      const d = buf.getChannelData(0);
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < d.length; i++) {
        sum += d[i] * d[i];
        if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
      }
      out.push({ id: t.id, durata: buf.duration, rms: Math.sqrt(sum / d.length), peak });
    }
    return out;
  });
  for (const m of misure) {
    const db = (v) => (20 * Math.log10(v)).toFixed(1);
    console.log(`  ${m.id}: ${m.durata.toFixed(1)}s  rms ${db(m.rms)} dB  picco ${db(m.peak)} dB`);
    if (m.durata > 30) ok(`${m.id}: dura abbastanza da non sembrare una sigla`);
    else fail(`${m.id}: dura solo ${m.durata.toFixed(1)}s`);
    if (m.peak < 0.95) ok(`${m.id}: non tocca il fondoscala (niente crepitii)`);
    else fail(`${m.id}: picco a ${db(m.peak)} dB, rischia di distorcere`);
  }
  const scarto = Math.abs(20 * Math.log10(misure[0].rms / misure[1].rms));
  if (scarto < 3) ok(`i due brani hanno lo stesso volume (scarto ${scarto.toFixed(1)} dB)`);
  else fail(`scalino di volume fra i brani: ${scarto.toFixed(1)} dB`);

  console.log('\n=== la partenza ===');
  await page.evaluate(() => window.__pastellandia.music.unlock());
  await attendi(1600);
  let s = await stato();
  const suonano = s.lettori.filter((p) => p.suona);
  if (suonano.length === 1) ok(`parte un brano solo (${suonano[0]?.id})`);
  else fail(`brani in riproduzione: ${suonano.length}, dovrebbe essere 1`);
  if (s.lettori[s.corrente].g > 0.9) ok('la dissolvenza in entrata e\' arrivata in fondo');
  else fail(`volume dopo l'entrata: ${s.lettori[s.corrente]?.g.toFixed(2)}`);

  console.log('\n=== il cambio di brano ===');
  const primo = s.corrente;
  await page.evaluate(() => {
    const m = window.__pastellandia.music;
    m.overlap = 3;
    const el = m.players[m.current].el;
    el.currentTime = el.duration - 3.4;
  });
  await attendi(1700); // siamo in mezzo alla sovrapposizione
  s = await stato();
  const insieme = s.lettori.filter((p) => p.suona && p.g > 0.05);
  if (insieme.length === 2) ok('i due brani si sovrappongono davvero');
  else fail(`durante il cambio suonano ${insieme.length} brani con volume udibile`);
  const potenza = s.lettori.reduce((acc, p) => acc + p.g * p.g, 0);
  if (potenza > 0.8 && potenza < 1.2) ok(`niente buco di volume a meta' (potenza ${potenza.toFixed(2)})`);
  else fail(`la somma delle potenze e' ${potenza.toFixed(2)}, dovrebbe restare ~1`);

  await attendi(2600); // il cross fade e' finito
  s = await stato();
  if (s.corrente !== primo) ok(`ora suona l'altro brano (${s.lettori[s.corrente].id})`);
  else fail('il brano non e\' cambiato');
  if (!s.lettori[primo].suona) ok('il brano finito e\' stato messo in pausa');
  else fail('il brano finito continua a girare');
  if (s.lettori[s.corrente].g > 0.9) ok('il nuovo brano e\' arrivato a volume pieno');
  else fail(`il nuovo brano e' a ${s.lettori[s.corrente].g.toFixed(2)}`);

  console.log('\n=== il pulsante ===');
  await page.click('button[aria-label="Musica di sottofondo"]');
  await attendi(2000);
  s = await stato();
  if (s.lettori.every((p) => !p.suona)) ok('🤫 ferma tutto');
  else fail('la musica va avanti anche da spenta');
  const ricordo = await page.evaluate(() => localStorage.getItem('musica'));
  if (ricordo === '0') ok('la scelta resta ricordata');
  else fail(`in localStorage c'e' "${ricordo}"`);

  await page.click('button[aria-label="Musica di sottofondo"]');
  await attendi(1600);
  s = await stato();
  if (s.lettori.some((p) => p.suona && p.g > 0.5)) ok('🎵 la fa ripartire');
  else fail('riaccesa non riparte');

  console.log('\n=== senza rete ===');
  // e' il caso vero: l'app sull'iPad, aggiunta alla Home, aperta in aereo.
  // Safari chiede i file audio a pezzi (Range) e il service worker glieli deve
  // dare lui, che di rete non ce n'e'.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 })
    .catch(() => {});
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());
  await page.evaluate(() => window.__pastellandia.music.unlock());
  await attendi(2500);
  s = await stato();
  const offline = s.lettori.find((p) => p.suona);
  if (offline && offline.t > 0.3) ok(`la musica suona anche offline (${offline.id}, ${offline.t.toFixed(1)}s)`);
  else fail('offline la musica non parte: il service worker non serve i pezzi audio');

  const pezzo = await page.evaluate(async () => {
    const res = await fetch('audio/mattino.mp3', { headers: { Range: 'bytes=100-199' } });
    return { stato: res.status, range: res.headers.get('Content-Range'), byte: (await res.arrayBuffer()).byteLength };
  });
  if (pezzo.stato === 206 && pezzo.byte === 100) ok(`il service worker taglia i pezzi (${pezzo.range})`);
  else fail(`richiesta a pezzi: stato ${pezzo.stato}, ${pezzo.byte} byte`);
  await context.setOffline(false);
} finally {
  await browser.close();
}

console.log(failures ? `\n${failures} problemi\n` : '\nTutto a posto\n');
process.exit(failures ? 1 : 0);
