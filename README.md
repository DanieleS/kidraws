# Coloriamo!

Album da colorare per iPad, pensato per una bimba piccola con la Apple Pencil.
Il colore **non esce dai bordi**: quando appoggi la penna dentro un'area, il
tratto resta dentro quell'area finché non solleci la penna.

![anteprima](docs/anteprima.png)

- 6 pennelli (pennarello, pastello, pennello, matita, spruzzo, brillantini)
- secchiello per riempire un'area con un tocco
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

## Provarla sul computer

Serve un server HTTP: aperta da `file://` Safari e Chrome bloccano
`getImageData`, che è quello che ci serve per riconoscere le aree.

```bash
npm start            # http://127.0.0.1:8123
```

o qualsiasi altra cosa: `python3 -m http.server 8123`, `npx serve`, ecc.

## Metterla sull'iPad

**Opzione veloce (stessa Wi-Fi).** Avvia il server sul computer e apri
`http://<ip-del-computer>:8123` in Safari sull'iPad. Funziona tutto tranne
l'uso offline (il service worker richiede HTTPS).

**Opzione buona: GitHub Pages.** Sono file statici, non c'è niente da compilare.
Nelle impostazioni del repo → Pages → Deploy from a branch → scegli il branch e
`/ (root)`. Dopo un minuto hai un indirizzo `https://…github.io/kidraws/`.
Poi sull'iPad: Safari → Condividi → **Aggiungi a Home**. Da lì parte a schermo
pieno, senza barre, e funziona anche senza rete.

Netlify e Vercel vanno bene uguale (trascini la cartella e sei online).

## Come funziona il vincolo dei bordi

Questa è la parte interessante, ed è tutta in `js/regions.js` + `js/main.js`.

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
art      linee nere del disegno
paint    il colore messo dalla bimba  ← è questo che si salva
stroke   il tratto in corso, grezzo
masked   il tratto in corso ritagliato
canvas   quello visibile: bianco + paint + masked + art + adesivi
```

## Aggiungere disegni

1. Metti il file in `art/`. Vanno bene SVG e anche PNG/JPG (linee scure su fondo
   chiaro), quindi puoi usare line art scaricata.
2. Aggiungi una riga in `js/pages.js`.
3. Aggiungi il file alla lista in `sw.js` e alza `CACHE_VERSION`.

Requisiti del disegno:

- proporzione **7:5** (es. 1820×1300), come gli altri
- **aree chiuse**: se un contorno ha un buco, il colore ci passa attraverso
- linee spesse (qui 14 px su 1820 di larghezza): sigillano bene e sono più
  facili da colorare per una mano piccola
- gli attacchi (orecchie, zampe, pinne…) devono finire **sul** contorno, non
  dentro la sagoma: se finiscono dentro si vedono dei trattini; se finiscono
  fuori il colore sborda nello sfondo
- le linee del terreno devono **uscire** dal foglio (es. da `x=-30` a `x=1850`),
  altrimenti prato e cielo restano la stessa area

Poi lancia i test: dicono subito se un disegno perde.

## Test

```bash
npm start &            # serve il server attivo
npm run verify         # aree dei disegni + vincolo dei bordi
npm run verify:input   # mouse, dito, Pencil, pressione, palm rejection
npm run screenshots    # come verify, e salva le immagini in screenshots/
```

`tools/verify.mjs` apre l'app in Chromium (Playwright), per ogni disegno conta le
aree colorabili e verifica che dei punti noti (occhio, coda, orecchio, prato…)
**non** finiscano nell'area di sfondo. Poi simula tratti che partono dentro una
zona e tirano fuori dal foglio, e controlla pixel per pixel che fuori sia rimasto
pulito. Copre anche riempimento, annulla e gomma.

`tools/verify-input.mjs` disegna lo stesso tratto col mouse, col dito (touch
emulato) e con la penna, e controlla che tutti e tre lascino il segno; poi che la
penna accenda il palm rejection da sola, che dopo il dito venga davvero ignorato,
che il pulsante ✋ lo riabiliti, e che una pressione leggera lasci un tratto piu'
sottile di una forte.

## Struttura

```
index.html              markup, tre righe di barra + il foglio
css/style.css           bottoni grandi, niente scroll, niente zoom
js/main.js              livelli, input della penna, barra, salvataggio
js/regions.js           flood fill delle aree + maschere
js/brushes.js           i sei pennelli
js/stickers.js          adesivi (emoji disegnate sul canvas)
js/storage.js           IndexedDB per i disegni in corso
js/pages.js             elenco dei disegni
art/*.svg               i disegni
sw.js                   service worker (offline)
tools/verify.mjs        test: aree dei disegni e vincolo dei bordi
tools/verify-input.mjs  test: mouse, dito, Pencil, palm rejection
tools/demo.mjs          genera docs/anteprima.png
tools/make_icons.py     genera le icone PNG (solo zlib, zero dipendenze)
```

## Idee per dopo

- più disegni (è la cosa che conta di più per lei)
- riempimento con sfumatura, o texture tipo glitter per il secchiello
- adesivi ruotabili/ridimensionabili a due dita
- galleria dei disegni finiti, con la possibilità di rifarne uno
- un suono allegro quando riempie un'area
- se vuoi il nativo: la logica delle maschere si ritraduce quasi uguale con
  `CGImage` + un flood fill in Swift, e PencilKit ti dà tratti più fluidi
