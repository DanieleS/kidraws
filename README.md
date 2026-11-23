# Pastellandia

Album da colorare per iPad, pensato per una bimba piccola con la Apple Pencil.
Il colore **non esce dai bordi**: quando appoggi la penna dentro un'area, il
tratto resta dentro quell'area finché non sollevi la penna.

![anteprima](docs/anteprima.png)

- 53 disegni in 7 temi: Mare, Fattoria, Dinosauri, Giardino, Spazio, Festa,
  Per strada
- 7 pennelli (pennarello, pastello, pennello, matita, spruzzo, brillantini,
  arcobaleno)
- secchiello per riempire un'area con un tocco, con un'onda del colore scelto
  che parte da dove ha toccato il dito
- ogni strumento fa il suo rumore sulla carta (🔊 per zittire tutto)
- due musiche di sottofondo che si passano il turno in dissolvenza (🎵)
- adesivi (emoji), gomma (toglie anche gli adesivi), annulla, salva nelle
  Foto con una pioggia di coriandoli
- il cestino chiede prima, con due bottoni grandi con l'icona
- disegno in corso salvato da solo: riapri e ritrovi tutto
- tre schermate: i **temi** (con la carta "Continua" e le copertine che l'app
  colora da sola), i **disegni del tema** (quelli gia' colorati si vedono
  colorati) e il **foglio**
- barra a destra, lilla, in due colonne: gli strumenti **disegnati**
  (un pastello, un pennello, una bomboletta... con la punta del colore scelto)
  all'estrema destra, tutti in vista senza scorrere, con annulla / torna ai
  disegni in fondo; subito accanto i colori grandi (o gli adesivi)
  che scorrono col dito, le misure del tratto e un ingranaggio con le cose da
  grandi
- stile "blob pop": contorni spessi blu notte, ombre dure, sfondo sabbia con
  macchie pastello, icone disegnate (niente emoji nell'interfaccia), carattere
  Fredoka servito in locale
- va a schermo intero da sola, appena tocchi qualcosa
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
la mano appoggiata sullo schermo non lascia segni. Il pulsante ✋/✏️ dietro
l'ingranaggio della barra lo spegne e riaccende; la modalita' non viene ricordata tra una
sessione e l'altra, quindi ogni volta che riapre l'app il dito funziona di
nuovo finche' non
tocca la Pencil.

Sullo spessore del tratto: la Pencil da' la pressione vera, dito e mouse usano un
valore fisso a metà scala. Le tre dimensioni S/M/L nella barra valgono per tutti.

**Un tratto non si butta mai via.** Su Safari, con tratti rapidi, capita che il
`pointerup` di un tratto non arrivi: il tratto restava "in corso" e il
successivo veniva scartato dal guardiano, cosi' con la Pencil ne atterrava
uno su due. Adesso al `pointerdown`, se c'e' un tratto appeso, lo si chiude e
si parte col nuovo; si scarta solo un secondo dito appoggiato mentre il primo
disegna davvero (`isPrimary` falso). In piu' `lostpointercapture` chiude il
tratto se il browser ci toglie il puntatore senza un `pointerup` pulito, e la
cattura del puntatore e' dentro un `try`: un tocco velocissimo puo' essere
gia' finito quando arriviamo a chiederla, e il puntino va messo lo stesso.
`npm run verify:input` simula il `pointerup` perso e controlla che il tratto
dopo atterri.

`npm run verify:input` verifica tutto questo in Chromium (mouse, touch emulato,
penna con pressione via CDP), palm rejection compreso.

## Il rumore degli strumenti

Il pastello raspa, la matita graffia sottile, il pennello frusica, la bomboletta
sibila, i brillantini tintinnano, l'arcobaleno canta chiaro, la gomma brontola. Sono suoni **sintetizzati**
in `js/sounds.js` con la Web Audio API: nessun file audio da scaricare, niente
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
pennello: un pennello nuovo con un `kind` nuovo vuole una riga in piu' li'.
Fuori dai tratti ci sono tre suoni secchi: il secchiello (un "bloop" che sale),
l'adesivo (un plop) e il tinnio dei brillantini.

Il contesto audio nasce al **primo tocco**, non al caricamento: i browser non lo
lasciano partire prima di un gesto, e su iPad va riattivato quando l'app torna
in primo piano (lo fa da se' a ogni `pointerdown`).

Il pulsante 🔊/🔇 dietro l'ingranaggio della barra spegne tutto, e la scelta viene ricordata
(a differenza del palm rejection: se la mamma zittisce l'app, resta zitta anche
riaprendola).

## La musica di sottofondo

Due brani strumentali che si passano il turno all'infinito: **Ninnananna**
(carillon e piano, per la sera) e **Mattino** (piu' chiaro e sveglio). Sono
generati con Suno e stanno in `audio/`. Qui i file ci sono per forza: una
ninnananna non si tira fuori da un anello di rumore filtrato come i rumori
degli strumenti.

Il passaggio da un brano all'altro e' un **cross fade a potenza costante**:
quando al brano in corso mancano 6 secondi parte l'altro, uno scende seguendo
il coseno e l'altro sale seguendo il seno. Con una dissolvenza lineare a meta'
strada si sentirebbe un avvallamento (due mezze ampiezze fanno -6 dB, non 0);
con cos/sin la somma delle potenze resta 1 e il passaggio non si nota.

Ogni brano ha il suo `<audio>` che passa da un `GainNode`: su iPad
`audio.volume` e' di sola lettura — il volume lo decidono i tasti fisici — e le
dissolvenze si possono fare solo dalla Web Audio API. Il contesto e' lo stesso
dei rumori degli strumenti (`audioContext()` in `js/sounds.js`), ma la musica
**non** passa dal compressore, se no le botte del secchiello la farebbero
respirare.

Due dettagli che sembrano cavilli e invece sono la differenza fra "funziona" e
"funziona sull'iPad":

- iOS vuole un gesto dell'utente per **ogni** elemento `<audio>`. Il secondo
  brano parte da solo due minuti dopo, quando di gesti non ce ne sono: il
  permesso lo prendiamo al primo tocco facendo partire e fermare subito tutti e
  due i lettori (a volume zero, non si sente niente).
- Safari, per riprodurre un audio, non si accontenta di un 200 con tutto il
  file: chiede dei pezzi (header `Range`) e vuole un 206. Offline la domanda non
  puo' andare in rete, quindi il **service worker** taglia lui il pezzo dalla
  copia in cache (`partial()` in `sw.js`).

Il pulsante 🎵/🤫 dietro l'ingranaggio della barra la accende e la spegne, ed e' separato
dal 🔊 degli strumenti: sono due voglie diverse ("basta musica" non vuol dire
"basta pastelli"). Come per i suoni, la scelta viene ricordata. Quando l'app
va in secondo piano la musica si mette in pausa dov'e' e riprende da li'.

### Cambiare o aggiungere un brano

I file sono preparati cosi', e conviene rifare gli stessi passaggi per ogni
brano nuovo (serve `ffmpeg`):

```bash
# 1. quanto e' forte, dove sono i silenzi, dov'e' la dissolvenza finale
ffmpeg -i nuovo.mp3 -af "silencedetect=n=-45dB:d=0.4,ebur128=peak=true" -f null -

# 2. taglia testa e coda, porta il volume a -20 LUFS, mono 96 kbps
ffmpeg -i nuovo.mp3 -map 0:a -ss <inizio> -to <fine> \
  -af "volume=<x>dB,alimiter=limit=0.7:level=disabled,afade=t=in:st=0:d=0.2,afade=t=out:st=<fine-0.2>:d=0.2" \
  -ac 1 -ar 44100 -c:a libmp3lame -b:a 96k -map_metadata -1 audio/nuovo.mp3
```

Le tre regole, in ordine di importanza:

1. **Stesso volume di tutti gli altri** (-20 LUFS integrati). Se un brano e'
   piu' forte, al cambio si sente uno scalino: e' la cosa che si nota di piu'.
2. **Coda tagliata.** Suno chiude quasi sempre con una dissolvenza o un accordo
   finale: dentro un cross fade diventa una dissolvenza doppia, cioe' un buco.
   Meglio tagliare gli ultimi secondi e lasciare il lavoro al cross fade.
3. **Mono, 96 kbps.** Un minuto e mezzo di stereo a 128 kbps pesa il doppio e
   su un altoparlante di iPad non si distingue. Cosi' i due brani stanno in
   3,2 MB in tutto: nella cache offline ci vanno, e si sente.

Poi la riga in `TRACKS` (`js/music.js`) e il file in `ASSETS` (`sw.js`), come
per i disegni. La rotazione e' automatica: i brani girano in ordine, e il primo
di ogni sessione viene tirato a sorte.

## Come e' fatta: le tre schermate

Si apre sui **temi**: una carta per tema, con la copertina gia' colorata. La
prima carta e' **"Continua"**, l'ultimo disegno com'e' stato lasciato: un tocco
e ci torna sopra. Compare solo se sul foglio c'e' davvero del colore. Un tema
porta ai **suoi disegni**, in griglia grande: quelli gia' toccati si vedono
colorati, con l'etichetta "Colorato"; un disegno porta al **foglio**. Dal
foglio il bottone galleria torna ai disegni dello stesso tema (un passo
indietro, non due), e da li' la freccia ai temi.

L'ultimo disegno viene preparato all'avvio sotto la schermata dei temi, senza
mostrarlo (`openPage(pagina, { show: false })`): cosi' "Continua" e'
istantaneo, e i test automatici trovano il foglio pronto come prima.

### Le copertine se le colora l'app

Nessuno dipinge le copertine a mano. `js/covers.js` rasterizza il disegno di
copertina del tema a meta' risoluzione, riconosce le aree con lo stesso flood
fill del foglio e le riempie dalla piu' grande alla piu' piccola con la
`palette` del tema (lo sfondo prende la `tint`, che colora anche le carte).
Costa qualche centinaio di millisecondi a copertina, quindi il PNG finisce in
IndexedDB (store `copertine`) e la volta dopo si legge da li'. La chiave
include i colori: cambi la tavolozza di un tema in `js/pages.js` e la
copertina si rifa' da sola. Finche' non e' pronta la carta mostra il disegno in
bianco e nero.

### Lo stile

"Blob pop": colori pieni, **contorni spessi blu notte** (`--navy`), **ombre
dure** che non sfumano (un `box-shadow` senza blur, spostato in basso a
destra), sfondo sabbia con quattro macchie pastello uguali per tutte le
schermate. Le carte e i bottoni si abbassano quando li premi (l'ombra si
accorcia): e' il feedback tattile.

Le icone dell'interfaccia sono **disegnate** (`js/icons.js`, tratti SVG su
griglia 24 in `currentColor`), non emoji: ogni sistema disegna le emoji a
modo suo, non si possono colorare e stonano con i contorni spessi. Gli
adesivi restano emoji perche' li' sono contenuto. Il carattere e' **Fredoka**
(OFL), servito da `fonts/` e in cache offline: un font da rete non
funzionerebbe senza rete.

**La selezione non sborda mai.** Lo strumento scelto sta su una mattonella
bianca e scivola un po' verso il foglio (dentro il margine della colonna), e
la pastiglia del colore scelto si gonfia con un anello che sta dentro la
striscia dei colori. Per il bianco, che sul fondo chiaro non si vedrebbe, la
punta degli strumenti diventa gialla.

## Il pennello arcobaleno

Il 🌈 non ha un colore suo: lo decide il **punto del foglio**. La tonalita'
cresce lungo la diagonale (`rainbowHue` in `js/brushes.js`), quindi un'area
riempita a tratti viene a strisce, come un arcobaleno vero, e ripassando nello
stesso punto il colore e' lo stesso. Se dipendesse dal tempo o dalla lunghezza
del tratto, due passate vicine farebbero un pasticcio. Scegliere un colore
mentre e' in mano l'arcobaleno riporta al pennarello: se lei tocca un colore
vuole colorare con quello.

## La barra a destra: strumenti disegnati e colori grandi

La barra sta **in verticale sulla destra**. Sul foglio, che e' largo 7:5, una
barra orizzontale rubava altezza proprio dove serve: in verticale il disegno
viene fuori piu' grande. (E' stata anche a sinistra, per tenerla lontana dal
palmo della mano destra; e' tornata a destra per scelta. Il palm rejection
della Pencil, vedi sopra, copre comunque i tocchi del palmo.)

E' un pannello lilla con **due colonne**:

- all'**estrema destra gli strumenti**, disegnati sdraiati con la punta
  verso il foglio (`js/tool-art.js` li disegna a punta a destra, il CSS li
  specchia): pennarello, pastello, pennello, matita,
  bomboletta, bacchetta dei brillantini, arcobaleno, secchiello, gomma e
  adesivi. Non sono icone a fil di ferro ma oggetti riconoscibili: una bimba
  che non legge sceglie quello che *vede*. Si dividono l'altezza della
  colonna (fino a 84 px l'uno), cosi' **su ogni iPad si vedono tutti e
  dieci**: una cosa che non si vede, per lei, non esiste. Scorrono solo sui
  telefoni di traverso. In fondo **annulla** (giallo) e **torna ai disegni**
  (verde), grandi;
- **subito accanto, verso il foglio, la striscia dei colori** (o degli adesivi, quando si
  sceglie la faccina): pastiglie tonde e grandi (64 px) in fila singola, che
  **scorrono col dito**; sotto, fissi, il bottone dello **spessore** (un
  pallino del colore scelto che a ogni tocco cresce: piccolo, medio, grande e
  di nuovo piccolo) e un **ingranaggio** piccolo e smorto.

**Poca roba, ma grande.** Gli strumenti sono larghi quanto la colonna
(~150 px), i colori 64 px con parecchia aria fra uno e l'altro, niente
separatori e niente linguetta per scorrere. Il foglio viene un po' piu' piccolo: e' il prezzo di
bottoni che un dito di tre anni prende al primo colpo.

**Le cose da grandi stanno dietro l'ingranaggio**: salva nelle Foto,
ricomincia, suoni, musica, solo Pencil e schermo intero. Salva c'e' finito
anche lui: su iPad apre il foglio di condivisione di iOS (AirDrop,
Messaggi...), che non e' un posto per una bimba di tre anni. Prima erano otto bottoncini sempre in
vista, tutti uguali, proprio dove la mano cerca i colori. Il pannello si apre
a sinistra della barra, con l'icona e il nome, e si chiude toccando fuori.

**La punta degli strumenti e' del colore scelto.** La parte che colora (la
punta del pennarello, il corpo del pastello, la vernice nel secchiello) segue
il colore scelto, cosi' a colpo d'occhio si vede "con cosa" e "di che colore"
si sta colorando, senza cercare il pallino nella tavolozza.

**Gli adesivi prendono il posto dei colori.** Quando scegli 😀 la fila dei
colori sparisce e al suo posto arrivano le emoji: con un adesivo il colore non
si potrebbe usare comunque, quindi tenere due file separate era solo spazio
buttato. Il titolino della tavolozza (solo per chi legge lo schermo) dice
quale delle due stai guardando, e la tavolozza si porta da sola sotto gli occhi quando cambia.

**Si scorre, e si vede che si scorre.** Colori e strumenti sono le uniche
cose scorrevoli dell'app, e lo dichiarano con le sfumature in cima e in fondo,
che compaiono solo dal lato dove c'e' ancora roba. All'avvio la striscia dei
colori fa un mezzo scatto verso il basso e torna su: e' il modo piu' corto per
dire "qui sotto c'e' dell'altro". (C'era anche una linguetta ▾ da toccare per
scorrere: con i colori cosi' grandi rubava posto, e' rimasta nel markup ma
spenta dal CSS.)

Due dettagli tecnici che sembrano scemi ma non lo sono:

- `touch-action` si puo' solo **stringere** scendendo nell'albero. Il `none`
  che stava su `body` (per bloccare zoom e rimbalzi) avrebbe reso la barra
  impossibile da scorrere col dito: adesso `body` dice `manipulation`, il
  foglio dice `none` e la barra dice `pan-y`.
- lo scorrimento morbido e' animato a mano, non con `behavior: 'smooth'`: il
  browser annulla le animazioni di scorrimento quando arriva un gesto
  dell'utente, e qui il gesto c'e' sempre (il dito che tocca la barra),
  quindi con `smooth` non si muoveva niente.

## Il cestino chiede prima

Un dito di tre anni finisce sul 🗑️ per sbaglio, e vedersi sparire il disegno
e' un dramma (annulla c'e', ma lei non lo sa). Quindi il cestino apre una
finestra con la domanda e **due bottoni grandi con l'icona** — un sorriso per
"No, continuo", un cestino per "Si', cancella" — che si capiscono anche senza
saper leggere.
Su un foglio ancora bianco non chiede niente. La **gomma**, invece, toglie
anche gli adesivi: un tocco sopra e via (con annulla), che e' quello che una
gomma dovrebbe fare.

## Schermo intero

Due strade, a seconda di come e' stata aperta:

- **aggiunta alla Home dell'iPad**: ci pensa il manifest
  (`"display": "fullscreen"`), non c'e' niente da toccare;
- **dentro il browser**: serve la Fullscreen API, che pero' vuole per forza un
  gesto. Quindi l'app ci prova da sola al **primo dito alzato** (al rilascio,
  non al tocco, cosi' il primo tratto lo finisce in pace) e mette un pulsante
  ⛶ dietro l'ingranaggio per entrare e uscire a mano. Se esci col pulsante la
  scelta viene ricordata e l'app non insiste piu'.

Sull'iPad c'e' un tranello: tutti i browser sono WebKit (anche Chrome), e
WebKit fa uscire dallo schermo intero con un colpo di dito verso il basso. E'
un gesto di sistema, la pagina non lo puo' bloccare, e in un'app di disegno
capita di continuo. Quindi se si esce senza il pulsante ⛶, l'app rientra da
sola al primo dito alzato. Per non vedere proprio mai le barre del browser la
strada giusta resta **Aggiungi a Home** (c'e' anche in Chrome, dal menu
Condividi): da li' il gesto non esiste.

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

**Opzione buona: Cloudflare Pages.** Sono file statici, non c'è niente da
compilare. Collegato il repo, la configurazione è:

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
  `package.json` (che serve solo ai test, non all'app). Lascia il build command
  vuoto; se insiste, in Settings → Environment variables aggiungi
  `CI = false`, oppure sposta i test in un repo a parte.

**Alternativa piu' rapida: GitHub Pages.** Zero servizi esterni da autorizzare:
Settings -> Pages -> Source "Deploy from a branch" -> `main` + `/ (root)`.
Dopo un minuto hai `https://danieles.github.io/kidraws/` e ogni push su `main`
ridistribuisce da solo. Unica differenza: `_headers` non viene letto (e' un file
specifico di Cloudflare e Netlify), quindi un aggiornamento arriva sull'iPad
entro qualche minuto invece che subito. Il file `.nojekyll` nella radice serve a
questo: senza, GitHub proverebbe a passare il sito da Jekyll, che ignora i file
che iniziano con `_`.

Netlify e Vercel vanno bene uguale: sempre nessun build, output la radice.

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
art      linee nere del disegno (il fondo viene reso trasparente)
paint    il colore messo dalla bimba  ← è questo che si salva
stroke   il tratto in corso, grezzo
masked   il tratto in corso ritagliato
canvas   quello visibile: bianco + paint + masked + art + adesivi
```

## Aggiungere disegni

**Morbidi amici v2** (pinguino, sottomarino, topolino, gufetto, sole, cucciolo
nell'uovo, pianeta, regalo, autobus) sono scritti come curve nello stesso stile
dell'album v1 e si rigenerano con

```bash
npm run disegni:v2         # python3 tools/draw_morbidi_v2.py → art/morbidi-v2/ + js/morbidi-v2-pages.js
npm run verify:morbidi-v2  # aree vere in Chromium a 1820 e 910 px, niente schegge < 0,15%
```

Per aggiungerne uno: una riga `add(...)` nel tema giusto, rigenera, verifica, e
aggiungi il file a `sw.js` (alzando `CACHE_VERSION`).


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
(linea di terra che esce dal foglio), `waves`, `poly` (poligono chiuso),
`rrect` (rettangolo arrotondato: vagoni, torte), `star`, `heart`, `sun`.

Il piu' utile dei nuovi e' **`union_arc(shape, others)`**: il contorno di una
sagoma solo dove sta *fuori* dalle altre, con i capi calcolati esattamente sul
contorno dell'altra. E' il modo per appoggiare il corpo alla testa (maialino,
mucca, pulcino, coniglio, le palline del gelato, la cupola dell'astronave)
senza la riga in mezzo, tenendo pero' testa e corpo come due aree distinte:
la testa si disegna intera, del corpo esce solo l'arco esterno.

Due regole imparate facendo i disegni della fattoria e della festa:

- **niente sagome tangenti o sovrapposte di poco**: dove due contorni si
  sfiorano nasce una scheggia, che o diventa linea nera (sotto i 60 px) o
  resta un'areola da niente. O si sovrappongono bene, o stanno staccate, o si
  usa `union_arc`;
- **i capi delle righe vanno *sotto* le altre linee**, non a filo: il bordo
  del piatto della torta finiva a 500 px, a filo con l'angolo arrotondato
  della torta, e fra i due restava un buchino da cui il piatto si svuotava
  nello sfondo. `npm run verify` lo ha detto subito ("piatto: fa parte dello
  sfondo").

Poi: aggiungi una riga in `js/pages.js` nel tema giusto, e il file alla lista in
`sw.js` perche' sia disponibile offline.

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

`tools/import-art.mjs` binarizza, ispessisce le linee se chiesto, **chiude le
areole bianche sotto `--minarea` pixel** e poi vettorizza con potrace. Il terzo
passo e' la semplificazione vera: la "pulizia" di potrace scarta le macchie
NERE, mentre le schegge che danno noia a noi sono piccole aree BIANCHE (riflessi
negli occhi, buchi delle lettere, nervature). Chiudendole diventano linea, e
restano solo le aree che una mano di tre anni riesce a colorare.

Su una pagina d'esempio di 1447x2048: 26 schegge col PNG originale, 10 dopo
l'importazione con `--minarea=3500`, mantenendo tutte le 14 aree buone.
Alzando troppo `--minarea` si perde: a 6000 zampe e braccia si riempiono di nero.

`tools/map-art.mjs` riempie ogni area con un colore diverso e salva un PNG:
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

Da lì in poi ogni push va online da solo. Il workflow pubblica solo i file che
servono all'app: test, README e strumenti restano fuori.

## Test

```bash
npm start &            # serve il server attivo
npm run verify         # aree dei disegni + vincolo dei bordi
npm run verify:input   # mouse, dito, Pencil, pressione, palm rejection
npm run verify:offline # service worker: avvio senza rete e auto-aggiornamento
npm run verify:sounds  # i suoni: ci sono, sono diversi, seguono la mano
npm run verify:music   # la musica: parte, i brani si sovrappongono, si zittisce
npm run check-art art/*.svg   # verdetto su un disegno qualsiasi
npm run map-art art/*.svg     # mappa visiva delle aree colorabili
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

`tools/verify-sounds.mjs` non "ascolta" niente: rende ogni voce in un
`OfflineAudioContext` e la misura. Due numeri bastano a dire com'e' fatto un
rumore — il volume (rms) e quante volte al secondo il segnale passa da zero, che
e' la brillantezza. Con quelli controlla che ogni strumento si senta, che gli otto
rumori siano **distinguibili a due a due** (se due ricette finiscono a suonare
uguali, il test lo dice), che l'ordine dei timbri sia quello giusto (matita piu'
acuta del pastello, gomma la piu' cupa) e che a mano ferma il volume crolli,
tranne per lo spruzzo. Poi disegna nell'app e verifica che la voce si accenda col
tratto, si spenga alzando la penna, e che il pulsante 🔇 zittisca davvero.

`tools/verify-music.mjs` guarda il cross fade da vicino senza aspettare due
minuti: accorcia la sovrapposizione e sposta la testina a ridosso della fine,
poi controlla che i due brani suonino **insieme** e che la somma delle loro
potenze resti 1 (cioe' che non ci sia il buco di volume a meta' passaggio).
Misura anche i file — stesso volume medio a meno di 3 dB, nessun picco a
fondoscala — e finisce staccando la rete: la musica deve partire lo stesso, coi
pezzi serviti dal service worker.

`tools/verify-offline.mjs` installa il service worker, **stacca la rete** e
verifica che l'app parta comunque con tutti i disegni; poi modifica un file,
ricarica una prima volta (deve servire la copia in cache) e una seconda (deve
aver preso la versione nuova). È il test che dimostra che un tuo deploy arriva
davvero sull'iPad. Con `ROOT=<cartella>` si puo' puntare alla cartella che il
server sta servendo, per collaudare il pacchetto di deploy invece del repo:

```bash
mkdir -p /tmp/site && cp -r index.html manifest.webmanifest sw.js _headers \
  .nojekyll css js art icons audio /tmp/site/
npx http-server -p 8125 -c-1 /tmp/site &
PORT=8125 node tools/verify.mjs
PORT=8125 ROOT=/tmp/site node tools/verify-offline.mjs
```

`http-server` pero' non fa quello che fa Cloudflare Pages: li' `/index.html`
risponde con un **308 verso `/`**. Se il service worker mette in cache quella
risposta cosi' com'e', il browser si rifiuta di aprirci la pagina ("Response
served by service worker has redirections") e l'app installata offline non
parte. Per questo `sw.js` salva sempre copie ripulite dal redirect e tiene la
pagina sotto `./`. Per provarlo c'e' un server che imita Cloudflare:

```bash
npm run start:pages &              # http://127.0.0.1:8124, con i redirect
PORT=8124 npm run verify:offline
```

## Struttura

```
index.html              markup: le tre schermate (temi, disegni, foglio)
css/style.css           lo stile "blob pop": contorni, ombre dure, la barra
js/icons.js             le icone dell'interfaccia, disegnate (SVG)
js/tool-art.js          gli strumenti della barra, illustrati a colori (SVG)
js/art.js               caricare un disegno e tenerne solo l'inchiostro
js/covers.js            le copertine dei temi, colorate dall'app e in cache
fonts/fredoka.woff2     il carattere, servito in locale
js/main.js              livelli, input della penna, barra, salvataggio
js/regions.js           flood fill delle aree + maschere
js/brushes.js           i sette pennelli (l'arcobaleno prende il colore dal punto)
js/sounds.js            il rumore di ogni strumento (Web Audio, zero file)
js/music.js             la musica di sottofondo e il cross fade fra i brani
js/stickers.js          adesivi (emoji disegnate sul canvas)
js/storage.js           IndexedDB per i disegni in corso e le copertine
js/pages.js             i 24 disegni, raggruppati in 7 temi
art/*.svg               i disegni
audio/*.mp3             i due brani di sottofondo
sw.js                   service worker (offline)
tools/verify.mjs        test: aree dei disegni e vincolo dei bordi
tools/verify-input.mjs  test: mouse, dito, Pencil, palm rejection
tools/verify-offline.mjs test: offline e aggiornamento dopo un deploy
tools/serve-pages.mjs   server di prova che imita i redirect di Cloudflare
tools/verify-sounds.mjs test: i suoni degli strumenti, misurati
tools/verify-music.mjs  test: la musica, il cross fade e i file
.github/workflows/     deploy automatico su Cloudflare Pages
_headers                header di cache per Cloudflare Pages
tools/demo.mjs          genera docs/anteprima.png
tools/kit.py            stile di casa + geometria degli attacchi
tools/draw_pages.py     i disegni generati, e tools/probes.json
tools/check-art.mjs     verdetto su line art qualsiasi, anche di altri
tools/map-art.mjs       mappa a colori delle aree, per guardarla
tools/import-art.mjs    raster -> SVG vettorizzato e semplificato
tools/make_icons.py     genera le icone PNG (solo zlib, zero dipendenze)
```

## Idee per dopo

- più disegni: Spazio e Festa hanno due pezzi a testa, ne vogliono altri
- riempimento con sfumatura, o texture tipo glitter per il secchiello
- adesivi ruotabili/ridimensionabili a due dita
- in verticale (iPad in piedi) la barra a destra stringe molto il foglio: una
  barra orizzontale in basso, solo in quel caso, lo farebbe respirare
- se vuoi il nativo: la logica delle maschere si ritraduce quasi uguale con
  `CGImage` + un flood fill in Swift, e PencilKit ti dà tratti più fluidi
