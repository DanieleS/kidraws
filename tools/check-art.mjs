/**
 * check-art.mjs — dice se un disegno e' usabile, senza sonde scritte a mano.
 *
 * Serve per la line art che arriva da fuori (raccolte, PNG scaricati): la apre
 * nell'app vera, fa girare il riconoscimento delle aree e dà un verdetto.
 * Funziona anche su PNG/JPG con linee scure su fondo chiaro.
 *
 * uso: PORT=8123 node tools/check-art.mjs art/*.svg
 *      PORT=8123 node tools/check-art.mjs art/scaricato.png
 */
import { chromium } from 'playwright';

const PORT = process.env.PORT || '8123';
const files = process.argv.slice(2);
if (!files.length) {
  console.log('uso: node tools/check-art.mjs <file dentro art/ o altra cartella servita>');
  process.exit(2);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.__pastellandia && window.__pastellandia.regions());

let bocciati = 0;

for (const file of files) {
  console.log(`\n${file}`);
  // dimensione e proporzione del file di partenza: un PNG piccolo ingrandito
  // a 1820px sfoca le linee finche' non sigillano piu'
  const src = await page.evaluate((f) => new Promise((res) => {
    const img = new Image();
    img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => res(null);
    img.src = f;
  }), file);

  let stat;
  try {
    stat = await page.evaluate(async (f) => {
      await window.__pastellandia.openPage({ id: `check-${Date.now()}`, name: 'check', file: f });
      const R = window.__pastellandia.regions();
      const totale = R.w * R.h;
      const pct = (a) => (100 * a) / totale;
      const sfondo = window.__pastellandia.labelAt(8, 8);
      const aree = R.regions.map((r) => ({ id: r.id, pct: pct(r.area) }));
      const fondo = aree.find((a) => a.id === sfondo);
      const altre = aree.filter((a) => a.id !== sfondo);
      return {
        totali: aree.length,
        sfondo: fondo ? fondo.pct : 100,
        utili: altre.filter((a) => a.pct >= 0.15).length,
        schegge: altre.filter((a) => a.pct < 0.15).length,
        maggiore: altre.length ? Math.max(...altre.map((a) => a.pct)) : 0,
      };
    }, file);
  } catch (err) {
    console.log(`  ✗ non si apre: ${err.message.split('\n')[0]}`);
    bocciati++;
    continue;
  }

  const problemi = [];
  const avvisi = [];
  if (src && src.w) {
    const rapporto = src.w / src.h;
    // Quello che conta non e' la larghezza ma di quanto il disegno viene
    // ingrandito una volta inserito nel foglio: un A4 verticale da 1000x1414
    // viene ridotto, non ingrandito, e le linee restano nitide.
    // Un SVG e' vettoriale: viene rasterizzato alla dimensione finale, quindi
    // non si sfoca mai.
    const ingrandimento = Math.min(1820 / src.w, 1300 / src.h);
    if (!/\.svgz?$/i.test(file) && ingrandimento > 1.6) {
      problemi.push(`sorgente ${src.w}x${src.h}px da ingrandire `
        + `${ingrandimento.toFixed(1)}x: le linee si sfocano e rischiano di non sigillare`);
    }
    // la proporzione non e' piu' un problema: l'app centra il disegno senza
    // deformarlo. Resta utile saperlo, perche' molto fuori da 7:5 lascia
    // grandi margini bianchi ai lati.
    if (Math.abs(rapporto - 1.4) > 0.25) {
      avvisi.push(`proporzione ${rapporto.toFixed(2)}:1 lontana da 1.40:1 (7:5): `
        + 'il disegno starà al centro con larghi margini bianchi');
    }
  }
  if (stat.sfondo > 90) {
    problemi.push(`lo sfondo occupa il ${stat.sfondo.toFixed(1)}% del foglio: `
      + 'le sagome sembrano aperte, il colore sborderebbe fuori');
  }
  if (stat.utili < 4) {
    problemi.push(`solo ${stat.utili} aree colorabili: disegno troppo semplice o contorni non chiusi`);
  }
  if (stat.schegge > 25) {
    problemi.push(`${stat.schegge} schegge sotto lo 0.15%: troppi dettagli fini, `
      + 'diventano impossibili da colorare');
  }
  if (stat.maggiore > 45) {
    problemi.push(`un'area copre il ${stat.maggiore.toFixed(1)}% del foglio: `
      + 'probabile fusione fra pezzi che dovrebbero essere separati');
  }

  if (src && src.w) console.log(`  sorgente: ${src.w}x${src.h}px`);
  console.log(`  aree colorabili: ${stat.utili}  (schegge scartabili: ${stat.schegge})`);
  console.log(`  sfondo: ${stat.sfondo.toFixed(1)}%   area piu' grande: ${stat.maggiore.toFixed(1)}%`);
  for (const a of avvisi) console.log(`  ! ${a}`);
  if (problemi.length) {
    bocciati++;
    for (const p of problemi) console.log(`  ✗ ${p}`);
  } else {
    console.log('  ✓ usabile');
  }
}

await browser.close();
console.log(bocciati === 0
  ? `\n${files.length} disegni, tutti usabili ✅`
  : `\n${bocciati} su ${files.length} da sistemare ❌`);
process.exit(bocciati === 0 ? 0 : 1);
