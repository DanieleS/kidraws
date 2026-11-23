"""Pastellandia / Morbidi amici, seconda infornata: stesse regole dell'album v1
(contorno unico #141018 spesso 6.5, forme tonde, occhi ovali neri, sorrisino,
stelline e bolle intorno), tela 980x700 in proporzione 7:5.

python3 tools/draw_morbidi_v2.py  → art/morbidi-v2/*.svg + js/morbidi-v2-pages.js
"""
import json
from math import cos, sin, radians
from html import escape
from draw_morbidi import ROOT, path, oval, line, eye, smile, face, star

INK = '#141018'
ART = {}  # id -> (tema, titolo, corpo)


def add(name, theme, title, *parts):
    ART[name] = (theme, title, ''.join(parts))


def rrect(x, y, w, h, r, fill='white'):
    return path(f'M{x+r} {y} L{x+w-r} {y} Q{x+w} {y} {x+w} {y+r} L{x+w} {y+h-r} '
                f'Q{x+w} {y+h} {x+w-r} {y+h} L{x+r} {y+h} Q{x} {y+h} {x} {y+h-r} '
                f'L{x} {y+r} Q{x} {y} {x+r} {y} Z', fill)


def cloud(x, y, s=1):
    return (f'<g transform="translate({x} {y}) scale({s})">'
            + path('M-80 30 C-120 30 -125 -15 -88 -22 C-90 -65 -35 -78 -15 -45 '
                   'C0 -85 70 -80 72 -35 C115 -38 125 25 82 30 Z') + '</g>')


# MARE
add('pinguino', 'mare', 'Pinguino',
    path('M380 560 C350 548 345 578 372 586 L452 586 C470 576 462 556 440 552 Z'),
    path('M580 560 C610 548 615 578 588 586 L508 586 C490 576 498 556 520 552 Z'),
    path('M335 330 C282 368 268 452 292 498 C326 484 352 432 360 372 Z'),
    path('M625 330 C678 368 692 452 668 498 C634 484 608 432 600 372 Z'),
    path('M480 150 C590 150 640 260 640 390 C640 500 578 570 480 570 '
         'C382 570 320 500 320 390 C320 260 370 150 480 150 Z'),
    path('M480 252 C445 208 378 218 380 292 C378 362 380 440 402 490 '
         'C432 544 528 544 558 490 C580 440 582 362 580 292 C582 218 515 208 480 252 Z'),
    eye(438, 302), eye(522, 302),
    path('M440 332 Q480 308 520 332 Q480 400 440 332 Z'),
    star(745, 225, .75), star(220, 300, .55), oval(770, 420, 30), oval(205, 470, 26))

add('sottomarino', 'mare', 'Sottomarino',
    path('M538 220 L538 150 Q538 132 556 132 L612 132 Q626 132 626 146 L626 168 '
         'Q626 180 612 180 L572 180 L572 220 Z'),
    path('M420 285 C420 238 442 218 478 218 L568 218 C604 218 618 240 618 285 Z'),
    '<g transform="translate(34 0)">' + path('M262 358 C238 296 196 292 200 332 C202 348 214 356 222 360 '
         'C214 364 202 372 200 388 C196 428 238 424 262 362 Z') + '</g>',
    path('M290 360 C290 292 360 268 480 268 L600 268 C692 268 742 312 742 362 '
         'C742 424 692 452 600 452 L380 452 C318 452 290 422 290 360 Z'),
    oval(385, 352, 34), oval(490, 352, 34), oval(595, 352, 34),
    eye(668, 334), smile(682, 376),
    line('M330 412 Q480 432 640 420'),
    oval(790, 250, 26), oval(828, 178, 34), oval(160, 220, 28),
    '<g transform="translate(0 10)">' + path(
        'M177 571 C207 543 250 541 280 570 C315 540 353 542 380 571 C414 542 451 542 481 572 '
        'C514 542 553 542 582 572 C617 543 657 542 686 572 C723 540 762 543 794 573 '
        'L794 613 L177 613 Z') + '</g>')

# FATTORIA
add('topolino', 'fattoria', 'Topolino',
    line('M590 520 C670 545 720 500 705 455 C698 432 676 436 680 456'),
    oval(340, 212, 78), oval(620, 212, 78), oval(340, 212, 46), oval(620, 212, 46),
    path('M385 370 C338 430 338 520 398 552 L562 552 C622 520 622 430 575 370 Z'),
    path('M480 198 C572 198 622 258 617 320 C612 382 552 412 480 412 '
         'C408 412 348 382 343 320 C338 258 388 198 480 198 Z'),
    eye(434, 292), eye(526, 292),
    oval(480, 334, 17, 13, INK), smile(480, 354),
    line('M430 344 L366 332 M430 360 L370 372 M530 344 L594 332 M530 360 L590 372'),
    path('M392 500 L568 398 Q580 446 568 500 Z'),
    oval(500, 470, 11, 11, INK), oval(540, 440, 9, 9, INK), oval(452, 482, 8, 8, INK),
    oval(408, 560, 50, 26), oval(552, 560, 50, 26))

# GIARDINO
add('gufo', 'giardino', 'Gufetto',
    path('M375 232 L338 150 L430 200 Z'), path('M585 232 L622 150 L530 200 Z'),
    path('M480 180 C592 180 642 262 642 370 C642 468 582 528 480 528 '
         'C378 528 318 468 318 370 C318 262 368 180 480 180 Z'),
    path('M332 332 C288 382 290 440 330 470 C356 430 364 384 352 342 Z'),
    path('M628 332 C672 382 670 440 630 470 C604 430 596 384 608 342 Z'),
    oval(480, 438, 84, 60),
    path('M210 520 C400 504 600 504 770 520 Q788 538 770 556 '
         'C600 540 400 540 210 556 Q192 538 210 520 Z'),
    oval(422, 298, 52), oval(538, 298, 52),
    oval(428, 304, 19, 23, INK), oval(532, 304, 19, 23, INK),
    path('M448 326 L512 326 L480 390 Z'),
    oval(432, 516, 38, 15), oval(528, 516, 38, 15),
    path('M790 120 C735 128 712 190 735 234 C756 270 810 276 840 252 '
         'C795 248 772 208 778 168 C782 146 790 130 790 120 Z'),
    star(215, 250, .7))


def sun():
    rays = []
    for i in range(10):
        a = radians(i * 36 + 18)
        tip = (480 + 225 * cos(a), 350 + 225 * sin(a))
        l = (480 + 150 * cos(a - radians(11)), 350 + 150 * sin(a - radians(11)))
        r = (480 + 150 * cos(a + radians(11)), 350 + 150 * sin(a + radians(11)))
        rays.append(path(f'M{l[0]:.0f} {l[1]:.0f} L{tip[0]:.0f} {tip[1]:.0f} '
                        f'L{r[0]:.0f} {r[1]:.0f} Z'))
    return ''.join(rays)


add('sole', 'giardino', 'Sole',
    sun(), oval(480, 350, 150),
    eye(430, 322), eye(530, 322),
    path('M428 366 Q480 436 532 366 Z'),
    oval(398, 380, 26, 18), oval(562, 380, 26, 18),
    cloud(760, 570, 1.05), cloud(195, 150, .85))

# DINOSAURI
add('cucciolo', 'dinosauri', 'Cucciolo nell\'uovo',
    '<g transform="translate(0 -28)">',
    path('M392 450 C372 320 384 232 462 206 C552 180 644 222 646 292 '
         'C648 342 600 364 552 362 L570 450 Z'),
    path('M402 252 C404 150 560 128 594 230 L558 216 L524 244 L490 216 L456 244 L426 220 Z'),
    eye(506, 280), oval(616, 268, 7, 9, INK),
    line('M556 318 Q598 332 628 308'),
    '</g>',
    path('M320 380 L360 348 L400 386 L440 344 L480 386 L520 344 L560 386 L600 348 L640 380 '
         'C652 482 590 566 480 566 C370 566 308 482 320 380 Z'),
    oval(395, 474, 32, 28), oval(566, 496, 36, 30), oval(480, 528, 30, 22),
    star(742, 240, .75), oval(220, 300, 30), oval(760, 470, 26))

# SPAZIO
add('pianeta', 'spazio', 'Pianeta',
    oval(480, 372, 280, 78), oval(480, 372, 214, 44),
    oval(480, 340, 150),
    line('M345 280 Q480 262 615 280 M335 410 Q480 428 625 410'),
    face(480, 330, 44),
    path('M200 372 A280 78 0 0 0 760 372 L694 372 A214 44 0 0 1 266 372 Z'),
    oval(790, 168, 36), star(190, 175, .8), star(820, 560, .6), oval(170, 560, 28))

# FESTA
add('regalo', 'festa', 'Regalo',
    path('M480 236 C412 152 330 172 348 228 C362 268 440 256 480 236 Z'),
    path('M480 236 C548 152 630 172 612 228 C598 268 520 256 480 236 Z'),
    path('M335 300 L625 300 L625 540 Q625 558 607 558 L353 558 Q335 558 335 540 Z'),
    rrect(305, 240, 350, 64, 16),
    path('M456 240 L504 240 L504 558 L456 558 Z'),
    oval(480, 238, 32, 26),
    face(396, 410, 30),
    oval(566, 392, 30), oval(572, 488, 26),
    star(220, 260, .65), star(752, 300, .7), oval(770, 470, 26), oval(195, 460, 30))

# PER STRADA
add('autobus', 'strada', 'Autobus',
    rrect(400, 160, 160, 48, 14),
    path('M232 258 Q232 210 280 210 L690 210 Q742 210 748 262 L756 476 L230 476 Z'),
    rrect(262, 238, 88, 86, 14), rrect(370, 238, 88, 86, 14), rrect(478, 238, 88, 86, 14),
    path('M592 238 L690 238 Q718 238 722 268 L728 324 L592 324 Z'),
    line('M230 378 L754 378'),
    oval(726, 420, 22), rrect(240, 404, 46, 34, 8),
    oval(340, 478, 58), oval(340, 478, 26), oval(640, 478, 58), oval(640, 478, 26),
    rrect(470, 340, 56, 132, 10))


def main():
    dest = ROOT / 'art' / 'morbidi-v2'
    dest.mkdir(parents=True, exist_ok=True)
    pages = []
    for name, (theme, title, body) in ART.items():
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="1820" height="1300" '
               f'viewBox="0 0 980 700" role="img" aria-labelledby="title">'
               f'<title id="title">{escape(title)} — Morbidi amici</title>'
               f'<g fill="white" stroke="{INK}" stroke-width="6.5" stroke-linecap="round" '
               f'stroke-linejoin="round">{body}</g></svg>\n')
        (dest / f'{name}.svg').write_text(svg)
        pages.append({'id': f'{name}-morbidi-v2', 'name': title, 'theme': theme,
                      'file': f'art/morbidi-v2/{name}.svg'})
    js = ('/** Morbidi amici v2: generato da tools/draw_morbidi_v2.py, non modificare a mano. */\n'
          'export const MORBIDI_V2_PAGES = ' + json.dumps(pages, indent=2, ensure_ascii=False) + ';\n')
    (ROOT / 'js' / 'morbidi-v2-pages.js').write_text(js)
    print(f'Generati {len(pages)} disegni in {dest}')


if __name__ == '__main__':
    main()
