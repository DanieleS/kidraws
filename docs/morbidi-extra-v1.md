# Venti nuove tavole: raster → SVG

Il catalogo passa da 24 a 44 disegni. Le nuove tavole usano soggetti generati prima come illustrazioni raster, nello stile dei tre piloti approvati, e poi ricalcati con Potrace. Sagome, pose ed espressioni derivano dalle immagini, senza essere ricostruite con primitive geometriche.

## Soggetti

- Mare: cavalluccio marino, medusa, stella marina, squaletto.
- Fattoria: cagnolino, pecorella, cavallino, anatroccolo.
- Dinosauri: pterodattilo, anchilosauro.
- Giardino: coccinella, chiocciola, riccio, ranocchio.
- Spazio: astronauta, rover lunare.
- Festa: cupcake, palloncini.
- Per strada: camioncino, elicottero.

## Fonti e riproducibilità

`art-sources/morbidi-extra-v1/` contiene i 20 raster originali ritagliati, in PNG a scala di grigi, e `manifest.json` con nome del foglio generato, riquadro di estrazione, checksum SHA-256 e parametri del ricalco. I raster restano fuori dal deploy; l’app carica solo gli SVG in `art/morbidi-extra-v1/`.

`npm run disegni:extra` rigenera i vettori dai PNG versionati. Richiede Python con Pillow, NumPy e SciPy, oltre alla libreria di sistema libpotrace (su Debian/Ubuntu: libpotrace0). Il codice usa l’API nativa con ctypes e non richiede installazioni JavaScript aggiuntive.

La preparazione binarizza l’inchiostro, rimuove minuscoli puntini isolati e riempie le microaree bianche sotto la soglia indicata nel manifest. Questo elimina piccoli riflessi e sottili intersezioni difficili da colorare. Potrace produce curve Bézier chiuse con fill-rule evenodd: nessuna immagine incorporata negli SVG. Il disegno resta centrato nel foglio 1820×1300.

## Verifica

`npm run verify:extra` rasterizza gli SVG con Inkscape a 1820×1300 e 910×650 e usa il vero `buildRegions` dell’app. I punti di prova vengono scelti all’interno di ogni regione bianca del raster sorgente, prima del ricalco: ogni regione deve sopravvivere come area distinta, senza comunicare con lo sfondo o altre regioni. Il numero delle aree deve restare identico a quello della sorgente pulita. Nessuna area finale deve essere inferiore allo 0,15% del foglio.

La chiocciola è volutamente più semplice, con due grandi regioni: corpo e guscio. Le altre tavole hanno almeno quattro aree. Il rapporto viene scritto in `_checks/morbidi-extra/validation.json`. Resta utile la verifica interattiva su Safari/iPad.

I 24 ID precedenti restano invariati. Le 20 aggiunte hanno suffisso `-extra-v1` e sono incluse nel precache offline insieme al nuovo modulo del catalogo.

## Correzione dei visi (v2)

Recuperata la sagoma della prima chiocciola con un solo occhio sul viso e antenne senza pupille; conservata la forma originale dell’elicottero con occhio chiuso sorridente. Le due nuove tavole hanno URL e ID v2, per non applicare vecchie colorazioni alle nuove geometrie.
