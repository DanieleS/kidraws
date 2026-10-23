# Morbidi amici

L’album comprende 24 SVG originali in 7 temi, nello stile dei tre piloti approvati: gattino, balena e razzo. Sagome morbide, contorni arrotondati, occhi pieni e aree grandi da colorare.

## Rigenerare e verificare

- `npm run disegni`: rigenera `art/morbidi-v1/` da `tools/draw_morbidi.py` e dai tre master SVG in `tools/morbidi-source/`.
- `npm run verify:morbidi`: rasterizza con Inkscape e verifica con il vero `buildRegions` dell’app a 1820×1300 e 910×650. Richiede Inkscape e Python con Pillow. Scrive il rapporto in `_checks/morbidi/validation.json`.
- I controlli verificano punti semantici interni alle parti principali, separazione dallo sfondo, regioni distinte e assenza di microaree sotto lo 0,15% del foglio. Restano utili i test interattivi su iPad/Safari.
- I test storici e `tools/probes.json` riguardano ancora i disegni originali in `art/`.

## Salvataggi e pubblicazione

Il catalogo usa nuovi ID con suffisso `-morbidi-v1`: i colori persistiti con le vecchie sagome non vengono applicati alle nuove. I vecchi record restano in IndexedDB; non sono cancellati, ma non compaiono nel nuovo catalogo. Le tavole storiche restano nel repository.

Il service worker precachea tutte le tavole nuove e usa la cache `pastellandia-v3-morbidi`. Il deploy include anche `fonts/`, richiesto dal precache per l’avvio offline. La pubblicazione continua tramite il workflow Cloudflare Pages su push a main.
