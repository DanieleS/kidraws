# Pastellandia

Album da colorare per iPad, pensato per una bimba piccola con la Apple Pencil.
Il colore **non esce dai bordi**: quando appoggi la penna dentro un'area, il
tratto resta dentro quell'area finché non sollevi la penna.

![anteprima](docs/anteprima.png)

- 13 disegni raggruppati per tema: Mare, Dinosauri, Giardino, Per strada
- 6 pennelli (pennarello, pastello, pennello, matita, spruzzo, brillantini)
- secchiello per riempire un'area con un tocco
- ogni strumento fa il suo rumore sulla carta (🔊 per zittire tutto)
- adesivi (emoji), gomma, annulla, salva nelle Foto
- disegno in corso salvato da solo: riapri e ritrovi tutto
- funziona offline, si installa sulla Home dell'iPad come un'app

## Perché web e non un'app nativa

Le API del browser bastano, e la differenza per una bimba di 3 anni non si vede:

| | Web (questo progetto) | Nativo (SwiftUI + PencilKit) |
|---|---|---|
| Input Pencil | Pointer Events: `pointerType: 'pen'`, `pressure`, `tiltX/tiltY`, `getCoalescedEvents()` | PencilKit, tocchi predetti |
| Latenza | buona | migliore (~1 frame in meno) |
| 120 Hz ProMotion | non garantiti | sì |
| Doppio tap / squeeze della Pencil | non esposti al web | sì |
| Palm rejection | da fare a mano (fatto: vedi sotto) | di serie |
| Pubblicare | copi dei file su un hosting | Xcode + 99 $/anno + review |
| Installare sull'iPad | "Aggiungi a Home" | App Store o TestFlight |

Quindi: parti da qui. Se un giorno la cosa cresce (tante pagine, sincronizzazione,
vendita sullo Store) il porting nativo si fa, ma è un'altra settimana di lavoro
per vantaggi che lei non noterà.

## Mouse, dito, Pencil

Si disegna con tutti e tre, quindi puoi provarla sul computer col mouse prima di
metterla sull'iPad.

C'e' pero' una regola voluta, il **palm rejection**: appena l'app vede un evento
della Pencil passa in "solo Pencil" e da quel momento ignora dita e palmo, cosi'
la mano appoggiata sullo schermo non lascia segni. Il pulsante ✋/✏️ in alto a
destra lo spegne e riaccende; la modalita' non viene ricordata tra una sessione e
l'altra, quindi ogni volta che riapre l'app il dito funziona di nuovo finche' non
tocca la Pencil.

Sullo spessore del tratto: la Pencil da' la pressione vera, dito e mouse usano un
valore fisso a metà scala. Le tre dimensioni S/M/L nella barra valgono per tutti.

`npm run verify:input` verifica tutto questo in Chromium (mouse, touch emulato,
penna con pressione via CDP), palm rejection compreso.

## Il rumore degli strumenti

Il pastello raspa, la matita graffia sottile, il pennello frusica, la bomboletta
sibila, i brillantini tintinnano, la gomma brontola. Sono suoni **sintetizzati**
in `src/app/sounds.ts` con la Web Audio API: nessun file audio da scaricare, niente
megabyte in piu' nella cache, e funzionano offline come tutto il resto.

Come sono fatti: un anello di rumore che gira in continuo, filtrato in modo
diverso per ogni strumento, con il volume che segue la mano. Il "graffio" viene
dagli scatti di volume — `grainHz` scatti al secondo, profondi `grain`: il
pastello ne ha 120 e profondi, il pennello 14 e appena accennati. La velocita'
della mano alza il volume e apre i filtri (piu' corri, piu' e' brillante), la
pressione della Pencil lo modula ancora un po', e a mano ferma il rumore si
spegne. Unica eccezione voluta: lo **spruzzo** continua a sibilare finche' tieni
premuto, come una bomboletta vera.

Ogni strumento ha la sua ricetta in `SOUND_RECIPES`, indicizzata sul `kind` del
pennello: un pennello nuovo con un `kind` nuovo vuole una riga in piu' li' — e
non c'e' modo di dimenticarsene, perche' la tabella e' un
`Record<SoundKind, SoundRecipe>` e senza quella riga non compila.
Fuori dai tratti ci sono tre suoni secchi: il secchiello (un "bloop" che sale),
l'adesivo (un plop) e il tinnio dei brillantini.

Il contesto audio nasce al **primo tocco**, non al caricamento: i browser non lo
lasciano partire prima di un gesto, e su iPad va riattivato quando l'app torna
in primo piano (lo fa da se' a ogni `pointerdown`).

Il pulsante 🔊/🔇 in alto a destra spegne tutto, e la scelta viene ricordata
(a differenza del palm rejection: se la mamma zittisce l'app, resta zitta anche
riaprendola).

## Provarla sul computer

Il codice e' TypeScript in `src/`, e i `js/` che il browser carica sono il
compilato (vedi [TypeScript](#typescript)). Quindi: una volta `npm install`, poi

```bash
npm start            # compila e serve su http://127.0.0.1:8123
```

Serve un server HTTP: aperta da `file://` Safari e Chrome bloccano
`getImageData`, che è quello che ci serve per riconoscere le aree. Va bene
qualsiasi server (`python3 -m http.server 8123`, `npx serve`, ecc.), basta
lanciare `npm run build` prima, o tenere `npm run watch` a fianco mentre si
lavora.

## Metterla sull'iPad

**Opzione veloce (stessa Wi-Fi).** Avvia il server sul computer e apri
`http://<ip-del-computer>:8123` in Safari sull'iPad. Funziona tutto tranne
l'uso offline (il service worker richiede HTTPS).

**Opzione buona: Cloudflare Pages.** Quello che si pubblica sono file statici:
i `js/` compilati stanno nel repo, quindi l'hosting non deve compilare niente.
Collegato il repo, la configurazione è:

| campo | valore |
|---|---|
| Framework preset | **None** |
| Build command | **vuoto** |
| Build output directory | **/** (la radice del repo) |
| Production branch | **main** |

Da lì in poi **ogni push su `main` fa un deploy da solo**: non c'è un comando da
lanciare. Il deploy dura una decina di secondi e nel dashboard vedi la lista con
il commit di ognuno; "Retry deployment" rifà l'ultimo senza bisogno di un commit
nuovo.

Ottieni un indirizzo `https://pastellandia.pages.dev`. Poi sull'iPad: Safari →
Condividi → **Aggiungi a Home**. Da lì parte a schermo pieno, senza barre, e
funziona anche senza rete.

Due cose da controllare la prima volta:

- Il **production branch** deve essere `main`. Cloudflare propone il branch di
  default del repo, che all'inizio qui non era `main`: se il deploy non parte
  quando fai push, è quasi sempre questo.
- Se il log del deploy prova a installare le dipendenze e si lamenta, è per il
  `package.json` (che serve al compilatore e ai test, non all'app: i js
  pubblicati sono già nel repo). Lascia il build command vuoto; se insiste, in
  Settings → Environment variables aggiungi `CI = false`. Se invece preferisci
  che sia Cloudflare a compilare, build command `npm run build` e output `/`
  funzionano uguale.

**Alternativa piu' rapida: GitHub Pages.** Zero servizi esterni da autorizzare:
Settings -> Pages -> Source "Deploy from a branch" -> `main` + `/ (root)`.
Dopo un minuto hai `https://danieles.github.io/kidraws/` e ogni push su `main`
ridistribuisce da solo. Unica differenza: `_headers` non viene letto (e' un file
specifico di Cloudflare e Netlify), quindi un aggiornamento arriva sull'iPad
entro qualche minuto invece che subito. Il file `.nojekyll` nella radice serve a
questo: senza, GitHub proverebbe a passare il sito da Jekyll, che ignora i file
che iniziano con `_`.

Netlify e Vercel vanno bene uguale: nessun build necessario, output la radice.

## Come funziona il vincolo dei bordi

Questa è la parte interessante, ed è tutta in `src/app/regions.ts` +
`src/app/main.ts`.

1. **Al caricamento** il disegno viene rasterizzato su un canvas. Un pixel è
   "inchiostro" se è abbastanza opaco *e* abbastanza scuro.
2. Su tutto il resto gira un **flood fill** a scanline: ogni zona chiusa prende
   un id. Il risultato è una `Int32Array` che per ogni pixel dice a quale area
   appartiene (`buildRegions`). Le schegge sotto i 60 pixel vengono buttate: sono
   artefatti dell'antialiasing, non aree da colorare.
3. **Al `pointerdown`** si legge l'id sotto la penna e si costruisce una
   **maschera** bianca di quell'area (`regionMask`), ritagliata al suo bounding
   box per non tenere in RAM un canvas grande per ogni area. La maschera viene
   allargata di 4 px *sotto* la linea nera, altrimenti resta un alone bianco
   lungo i bordi.
4. **Durante il tratto** si disegna su un livello `stroke` e si ricava
   `masked = stroke ∩ maschera` con `globalCompositeOperation = 'destination-in'`,
   dentro un `clip()` limitato al rettangolo appena toccato (senza il clip,
   `destination-in` cancellerebbe tutto il resto del canvas).
5. **Al `pointerup`** `masked` viene riversato sul livello `paint` e la maschera
   resta lì per il tratto dopo.

La maschera si sceglie una volta sola, all'appoggio della penna: è esattamente il
comportamento richiesto — dentro un'area ci si può muovere liberamente, fuori no,
e per cambiare area bisogna sollevare la penna.

I livelli (tutti 1820×1300):

```
art      linee nere del disegno (il fondo viene reso trasparente)
paint    il colore messo dalla bimba  ← è questo che si salva
stroke   il tratto in corso, grezzo
masked   il tratto in corso ritagliato
canvas   quello visibile: bianco + paint + masked + art + adesivi
```

## Aggiungere disegni

I disegni nuovi si **generano**, non si scrivono a mano:

```bash
npm run disegni      # python3 tools/draw_pages.py
```

`tools/kit.py` e' lo stile di casa (una sola definizione di spessore, colore e
proporzione) piu' la geometria: si dice "attacca questa zampa al corpo fra 20 e
48 gradi" e il punto sul contorno viene calcolato. `tools/draw_pages.py` sono i
disegni descritti in quei termini.

Perche' non a mano: gli attacchi (zampe, pinne, tentacoli) devono finire
**esattamente** sul contorno. Dentro la sagoma si vedono dei trattini, fuori il
colore sborda nello sfondo. A mano vuol dire trigonometria a ogni pezzo, ed e'
esattamente li' che nascono gli errori — i primi sei disegni sono scritti a mano
e ognuno ha richiesto un giro di correzioni.

Lo stesso script scrive `tools/probes.json`, i punti che `npm run verify` usa per
controllare che ogni pezzo sia un'area a se'. Nascono dalla geometria, quindi non
restano indietro quando un disegno cambia.

Aiuti disponibili in `kit.py`: `taper` (appendice affusolata), `fin` (come taper
ma con la punta radiale, non si incrocia mai con le vicine), `leg` (zampa con
piede), `spike` (punta triangolare), `neck` (collo fra due sagome), `ground`
(linea di terra che esce dal foglio), `waves`.

Poi: aggiungi una riga in `src/app/pages.ts` nel tema giusto, e il file alla
lista in `src/sw/sw.ts` perche' sia disponibile offline.

### Usare line art di altri

Si puo', e le raccolte adatte esistono: la line art da colorare ha contorni
chiusi e linee spesse da sempre, perche' e' il requisito per stamparla e darla in
mano a un bambino con i pastelli. Il collaudo dice in pochi secondi se un file e'
usabile, senza scrivere sonde:

```bash
npm run check-art art/scaricato.png
```

Controlla e boccia: contorni aperti (lo sfondo si mangia il foglio), raster da
ingrandire troppo (le linee si sfocano e non sigillano piu'), troppe schegge di
dettaglio, aree fuse fra loro. Funziona con SVG e con PNG/JPG a linee scure su
fondo chiaro.

**La proporzione non conta**: l'app inserisce il disegno centrato senza
deformarlo, quindi un A4 verticale o un quadrato vanno bene — restano solo dei
margini bianchi ai lati, che diventano sfondo colorabile. Il collaudo lo segnala
con `!` invece di bocciarlo.

### Convertire e semplificare un raster

Un PNG funziona cosi' com'e', ma vettorizzarlo conviene: le linee restano
nitide a qualunque dimensione e si possono buttare i dettagli troppo fini.

```bash
npm run import-art -- scaricato.png art/nuovo.svg --minarea=3500
npm run map-art -- art/nuovo.svg      # mappa a colori di tutte le aree
```

`tools/import-art.ts` binarizza, ispessisce le linee se chiesto, **chiude le
areole bianche sotto `--minarea` pixel** e poi vettorizza con potrace. Il terzo
passo e' la semplificazione vera: la "pulizia" di potrace scarta le macchie
NERE, mentre le schegge che danno noia a noi sono piccole aree BIANCHE (riflessi
negli occhi, buchi delle lettere, nervature). Chiudendole diventano linea, e
restano solo le aree che una mano di tre anni riesce a colorare.

Su una pagina d'esempio di 1447x2048: 26 schegge col PNG originale, 10 dopo
l'importazione con `--minarea=3500`, mantenendo tutte le 14 aree buone.
Alzando troppo `--minarea` si perde: a 6000 zampe e braccia si riempiono di nero.

`tools/map-art.ts` riempie ogni area con un colore diverso e salva un PNG:
serve a **vedere** se un disegno si colora bene, cosa che i numeri di check-art
non dicono. Quello che resta bianco non e' colorabile.

Un avvertimento sul diritto d'autore: le pagine dei siti per bambini sono
protette e quasi sempre consentono l'uso personale ma non la redistribuzione.
Tienile in `_prove/` (ignorata da git) per l'iPad di casa; non metterle in
`art/`, perche' da lì finiscono committate e pubblicate sull'indirizzo pubblico.

Cosa guardare quando scegli una raccolta:

- **licenza**: le raccolte belle e coerenti su Freepik o Vecteezy chiedono
  attribuzione o un abbonamento, e i siti di pagine da colorare quasi sempre
  vietano la redistribuzione (uso personale sì, pubblicarle no); il pubblico
  dominio e' libero ma di gusto antiquato
- **coerenza**: prendere tutto da *un* set, non pescare qua e la', altrimenti
  l'album sembra un collage
- **vettoriale se possibile**: un SVG resta nitido a qualunque dimensione; un
  raster vuole almeno ~1150px sul lato lungo, sotto quella soglia ingrandirlo
  sfoca le linee fino a farle perdere la tenuta
- **poco dettaglio**: le linee interne fini diventano aree troppo piccole per una
  mano di tre anni

## Aggiornamenti e uso offline

Il service worker usa una strategia **stale-while-revalidate**: risponde subito
con la copia in cache — quindi l'avvio è istantaneo e senza rete funziona tutto —
e in parallelo scarica la versione nuova per l'avvio successivo. In pratica: fai
push, Cloudflare deploya, e **al secondo avvio** l'iPad ha la versione nuova.

Non ricarica la pagina da sé: farlo mentre la bimba colora le cancellerebbe il
disegno sotto le mani.

Il file `_headers` dice a Cloudflare di far rivalidare `index.html`, `sw.js`, i
js e i css (con l'ETag costa un 304), mentre disegni e icone possono stare in
cache più a lungo. Senza quello, la CDN potrebbe servire file vecchi al service
worker e l'aggiornamento non arriverebbe mai.

Offline funziona solo in **contesto sicuro**: https, `localhost` o `127.0.0.1`.
Su `http://<ip-del-computer>:8123` l'app va, ma senza service worker e senza
offline.


### Deploy senza dashboard (GitHub Actions)

Se il collegamento Git di Cloudflare fa le bizze (il picker dei repo su mobile e'
inaffidabile, e le installazioni della GitHub App sono legate a un singolo
account Cloudflare), c'e' una strada che non passa dalla dashboard:
`.github/workflows/deploy.yml`. Parte a ogni push su `main` e si puo' lanciare a
mano dal tab **Actions** di GitHub — pulsante "Run workflow", comodo dal telefono.

Da fare una volta sola, e sulla dashboard Cloudflare non c'e' niente da
preparare: il progetto Pages lo crea il workflow al primo giro.

1. API token: **My Profile -> API Tokens -> Create Token -> Create Custom
   Token**, e come permesso **Account -> Cloudflare Pages -> Edit**. Il token si
   vede una volta sola: copialo subito.
2. **Account ID**: la stringa nell'URL della dashboard subito dopo
   `dash.cloudflare.com/`.
3. Su GitHub: **Settings -> Secrets and variables -> Actions -> New repository
   secret**, due volte:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. **Actions -> Deploy -> Run workflow**.

Da lì in poi ogni push va online da solo. Il workflow installa, controlla i tipi
e ricompila, poi pubblica solo i file che servono all'app: sorgenti, test, README
e strumenti restano fuori.

## Test

```bash
npm run typecheck      # i tipi, app + service worker + strumenti
npm start &            # serve il server attivo
npm run verify         # aree dei disegni + vincolo dei bordi
npm run verify:input   # mouse, dito, Pencil, pressione, palm rejection
npm run verify:offline # service worker: avvio senza rete e auto-aggiornamento
npm run verify:sounds  # i suoni: ci sono, sono diversi, seguono la mano
npm run check-art art/*.svg   # verdetto su un disegno qualsiasi
npm run map-art art/*.svg     # mappa visiva delle aree colorabili
npm run screenshots    # come verify, e salva le immagini in screenshots/
```

`tools/verify.ts` apre l'app in Chromium (Playwright), per ogni disegno conta le
aree colorabili e verifica che dei punti noti (occhio, coda, orecchio, prato…)
**non** finiscano nell'area di sfondo. Poi simula tratti che partono dentro una
zona e tirano fuori dal foglio, e controlla pixel per pixel che fuori sia rimasto
pulito. Copre anche riempimento, annulla e gomma.

`tools/verify-input.ts` disegna lo stesso tratto col mouse, col dito (touch
emulato) e con la penna, e controlla che tutti e tre lascino il segno; poi che la
penna accenda il palm rejection da sola, che dopo il dito venga davvero ignorato,
che il pulsante ✋ lo riabiliti, e che una pressione leggera lasci un tratto piu'
sottile di una forte.

`tools/verify-sounds.ts` non "ascolta" niente: rende ogni voce in un
`OfflineAudioContext` e la misura. Due numeri bastano a dire com'e' fatto un
rumore — il volume (rms) e quante volte al secondo il segnale passa da zero, che
e' la brillantezza. Con quelli controlla che ogni strumento si senta, che i sette
rumori siano **distinguibili a due a due** (se due ricette finiscono a suonare
uguali, il test lo dice), che l'ordine dei timbri sia quello giusto (matita piu'
acuta del pastello, gomma la piu' cupa) e che a mano ferma il volume crolli,
tranne per lo spruzzo. Poi disegna nell'app e verifica che la voce si accenda col
tratto, si spenga alzando la penna, e che il pulsante 🔇 zittisca davvero.

`tools/verify-offline.ts` installa il service worker, **stacca la rete** e
verifica che l'app parta comunque con tutti i disegni; poi modifica un file,
ricarica una prima volta (deve servire la copia in cache) e una seconda (deve
aver preso la versione nuova). È il test che dimostra che un tuo deploy arriva
davvero sull'iPad. Con `ROOT=<cartella>` si puo' puntare alla cartella che il
server sta servendo, per collaudare il pacchetto di deploy invece del repo:

```bash
npm run build
mkdir -p /tmp/site && cp -r index.html manifest.webmanifest sw.js _headers \
  .nojekyll css js art icons /tmp/site/
npx http-server -p 8125 -c-1 /tmp/site &
PORT=8125 node tools/verify.ts
PORT=8125 ROOT=/tmp/site node tools/verify-offline.ts
```

## TypeScript

Tutto il codice e' TypeScript, in `strict`. Non c'e' un bundler: `tsc` traduce
un file per file, quindi `src/app/main.ts` diventa `js/main.js` e gli `import`
restano quelli che sono. Il browser carica moduli ES nativi, come prima.

```bash
npm run build        # src/ -> js/ + sw.js
npm run typecheck    # solo i controlli, anche sugli strumenti in tools/
```

Tre progetti separati, perche' i tre mondi hanno global diversi:

| file | cosa compila | perche' a parte |
|---|---|---|
| `tsconfig.json` | `src/app/*.ts` → `js/` | l'app: lib `DOM` |
| `src/sw/tsconfig.json` | `src/sw/sw.ts` → `sw.js` | il service worker: lib `WebWorker`, niente `window` (e `sw.js` deve stare nella radice, e' la sua posizione a decidere lo scope) |
| `tools/tsconfig.json` | `tools/*.ts` | solo controllo dei tipi: gli strumenti girano con `node tools/x.ts`, i tipi li cancella Node da se' (serve Node ≥ 22.18) |

`src/app/bridge.d.ts` e' il contratto di `window.__pastellandia`, il ponte che
l'app appende a `window` per i test: lo assegna `main.ts` e lo leggono gli script
in `tools/`, quindi se cambia non compila piu' nessuno dei due. Prima era un
oggetto di cui i test si fidavano.

**I `js/` compilati sono committati.** Non e' bello, ma e' il prezzo per non
perdere il pezzo migliore di questo progetto: si pubblica copiando dei file, e
Cloudflare Pages, GitHub Pages, Netlify e un `python3 -m http.server` vanno tutti
senza sapere niente di npm. Il workflow di deploy ricompila comunque prima di
pubblicare, e `npm run check:build` verifica che il compilato nel repo sia in
pari coi sorgenti (`npm start` e i `verify` compilano da soli, quindi in pratica
resta in pari senza pensarci).

## Struttura

```
index.html              markup, tre righe di barra + il foglio
css/style.css           bottoni grandi, niente scroll, niente zoom
src/app/main.ts         livelli, input della penna, barra, salvataggio
src/app/regions.ts      flood fill delle aree + maschere
src/app/brushes.ts      i sei pennelli (e i tipi di punto e strumento)
src/app/sounds.ts       il rumore di ogni strumento (Web Audio, zero file)
src/app/stickers.ts     adesivi (emoji disegnate sul canvas)
src/app/storage.ts      IndexedDB per i disegni in corso
src/app/pages.ts        i disegni, raggruppati per tema
src/app/canvas.ts       creare un canvas e prendere il contesto 2d
src/app/bridge.d.ts     il ponte window.__pastellandia, condiviso coi test
src/sw/sw.ts            service worker (offline)
js/*.js                 il compilato: e' questo che carica il browser
sw.js                   il compilato del service worker
art/*.svg               i disegni
tsconfig*.json          i tre progetti TypeScript (vedi sopra)
types/potrace.d.ts      i tipi che potrace non ha
tools/verify.ts         test: aree dei disegni e vincolo dei bordi
tools/verify-input.ts   test: mouse, dito, Pencil, palm rejection
tools/verify-offline.ts test: offline e aggiornamento dopo un deploy
tools/verify-sounds.ts  test: i suoni degli strumenti, misurati
.github/workflows/      deploy automatico su Cloudflare Pages
_headers                header di cache per Cloudflare Pages
tools/demo.ts           genera docs/anteprima.png
tools/kit.py            stile di casa + geometria degli attacchi
tools/draw_pages.py     i disegni generati, e tools/probes.json
tools/check-art.ts      verdetto su line art qualsiasi, anche di altri
tools/map-art.ts        mappa a colori delle aree, per guardarla
tools/import-art.ts     raster -> SVG vettorizzato e semplificato
tools/make_icons.py     genera le icone PNG (solo zlib, zero dipendenze)
```

## Idee per dopo

- più disegni: nuovi temi (fattoria, spazio, veicoli), o più pezzi nei temi che
  ci sono
- riempimento con sfumatura, o texture tipo glitter per il secchiello
- adesivi ruotabili/ridimensionabili a due dita
- galleria dei disegni finiti, con la possibilità di rifarne uno
- se vuoi il nativo: la logica delle maschere si ritraduce quasi uguale con
  `CGImage` + un flood fill in Swift, e PencilKit ti dà tratti più fluidi
