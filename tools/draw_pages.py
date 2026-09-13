"""
draw_pages.py — i disegni, descritti come geometria.

Ogni funzione ritorna (forme, riempimenti_neri, punti_di_prova). I punti di
prova finiscono in tools/probes.json e li usa verify.mjs per controllare che
ogni pezzo sia davvero un'area colorabile a se' e non parte dello sfondo.

uso: python3 tools/draw_pages.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import (Ell, Circ, P, curve, cubic, taper, fin, leg, spike, neck, ground,
                 waves, write, mid, lerp, r, W, H,
                 poly, rrect, star, heart, sun, union_arc)


def occhio(cx, cy, rad, pupil=None):
    """Occhio: cerchio colorabile con la pupilla nera dentro."""
    pupil = pupil or rad * 0.44
    return Circ(cx, cy, rad).svg(), f'<circle cx="{r(cx)}" cy="{r(cy)}" r="{r(pupil)}"/>'


# ----------------------------------------------------------------- MARE ------

def polpo():
    body = Ell(910, 470, 285, 250)
    shapes = [body.svg()]
    probes = [('testa', (910, 300))]

    # sei tentacoli lungo l'arco inferiore, con lunghezze e curve alternate
    ang = 15
    for i in range(6):
        a1, a2 = ang, ang + 20
        base = body.at(a1 + 10)
        side = -1 if i % 2 == 0 else 1
        length = 300 + (i % 3) * 45
        # apertura a raggiera: i tentacoli esterni divaricano piu' dei centrali,
        # cosi' non si accavallano e restano aree ben distinte
        # l'arco parte da destra (15 gradi), quindi i primi tentacoli
        # divaricano verso destra: il verso e' (2.5 - i), non (i - 2.5)
        tip = (base[0] + (2.5 - i) * 62 + side * 30, base[1] + length)
        svg, pr = taper(body, a1, a2, tip, 30 * side, -30 * side, 0.3)
        shapes.append(svg)
        probes.append((f'tentacolo{i + 1}', pr))
        ang += 26

    black = []
    for cx in (818, 1002):
        e, p = occhio(cx, 420, 54)
        shapes.append(e)
        black.append(p)
    probes += [('occhio-sx', (818, 385)), ('occhio-dx', (1002, 385))]
    shapes.append(curve((860, 545), (910, 590), (960, 545)))
    for c in ((1480, 210, 62), (1610, 110, 40), (1400, 96, 28)):
        shapes.append(Circ(*c).svg())
    probes += [('bolla', (1480, 210))]
    shapes.append(waves(1235))
    return shapes, black, probes


def tartaruga():
    shell = Ell(880, 640, 340, 250)
    inner = Ell(880, 640, 185, 135)
    head = Circ(1315, 470, 108)
    shapes = [shell.svg(), inner.svg(), head.svg()]
    probes = [('guscio-centro', (880, 640))]

    # sei piastre: una linea radiale dal guscio interno a quello esterno
    for i, a in enumerate((25, 85, 145, 205, 265, 325)):
        shapes.append(P(inner.at(a), shell.at(a)))
    for i, a in enumerate((55, 115, 175, 235, 295, 355)):
        probes.append((f'piastra{i + 1}', lerp(inner.at(a), shell.at(a), 0.5)))

    nk, npr = neck(shell, head, -32, 6, 196, 146)
    shapes += nk
    probes.append(('collo', npr))

    pinne = (
        ('pinna-al', 206, 238, (-200, -90)),
        ('pinna-bl', 118, 150, (-170, 130)),
        ('pinna-ar', 282, 312, (150, -150)),
        ('pinna-br', 32, 62, (185, 120)),
    )
    for name, a1, a2, (dx, dy) in pinne:
        base = shell.at((a1 + a2) / 2)
        svg, pr = taper(shell, a1, a2, (base[0] + dx, base[1] + dy), 60, -60)
        shapes.append(svg)
        probes.append((name, pr))

    e, p = occhio(1350, 430, 44)
    shapes.append(e)
    shapes.append(curve((1400, 505), (1350, 535), (1300, 522)))
    shapes.append(waves(1240))
    probes.append(('occhio', (1350, 400)))
    return shapes, [p], probes


def granchio():
    body = Ell(880, 700, 330, 210)
    eyeL, eyeR = Circ(778, 372, 64), Circ(984, 372, 64)
    clawL, clawR = Ell(360, 470, 132, 98), Ell(1400, 470, 132, 98)
    shapes = [body.svg(), eyeL.svg(), eyeR.svg(), clawL.svg(), clawR.svg()]
    probes = [('corpo', (880, 700))]

    for name, b, e, ba1, ba2, ea1, ea2 in (
            ('stelo-sx', body, eyeL, 250, 262, 132, 58),
            ('stelo-dx', body, eyeR, 278, 290, 122, 48)):
        nk, pr = neck(b, e, ba1, ba2, ea1, ea2)
        shapes += nk
        probes.append((name, pr))
    probes += [('occhio-sx', (778, 326)), ('occhio-dx', (984, 326))]

    for name, claw, ba1, ba2, ca1, ca2 in (
            ('braccio-sx', clawL, 218, 190, 330, 30),
            ('braccio-dx', clawR, 322, 350, 210, 150)):
        nk, pr = neck(body, claw, ba1, ba2, ca1, ca2)
        shapes += nk
        probes.append((name, pr))

    # la tenaglia: un cuneo largo che si apre verso l'esterno
    for claw, a, b, dx in ((clawL, 152, 208, 62), (clawR, 332, 28, -62)):
        shapes.append(P(claw.at(a), (claw.cx + dx, claw.cy), claw.at(b)))
    probes += [('chela-sx', (300, 470)), ('chela-dx', (1460, 470))]

    # zampe radiali: la punta esce lungo il raggio, quindi si aprono a ventaglio
    for i, (a1, a2, ln, lean) in enumerate((
            (112, 136, 175, -40), (140, 164, 195, -20), (168, 190, 175, 0),
            (350, 12, 175, 0), (16, 40, 195, 20), (44, 68, 175, 40))):
        svg, pr = fin(body, a1, a2, ln, lean)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    black = []
    for e in (eyeL, eyeR):
        black.append(f'<circle cx="{r(e.cx)}" cy="{r(e.cy)}" r="26"/>')
    shapes.append(curve((790, 800), (880, 860), (970, 800)))
    shapes.append(ground(1215))
    probes.append(('sabbia', (900, 1265)))
    return shapes, black, probes


def balena():
    body = Ell(870, 660, 420, 265)
    shapes = [body.svg()]
    probes = [('corpo', (940, 560))]

    shapes.append(P(body.at(190), (250, 420), (335, 660), (250, 890), body.at(170)))
    probes.append(('coda', (400, 660)))

    # pancia: entrambi i capi sul contorno, quindi l'area si chiude
    shapes.append(curve(body.at(150), (870, 1010), body.at(30)))
    probes.append(('pancia', (870, 860)))

    base = body.at(115)
    svg, pr = taper(body, 105, 128, (base[0] - 130, base[1] + 170), 55, -55)
    shapes.append(svg)
    probes.append(('pinna', pr))

    svg, pr = taper(body, 286, 300, (1120, 170), 130, 130)
    shapes.append(svg)
    probes.append(('spruzzo', pr))
    for c in ((1235, 205, 46), (1330, 130, 32), (1105, 92, 26)):
        shapes.append(Circ(*c).svg())
    probes.append(('goccia', (1235, 205)))

    e, p = occhio(1160, 560, 50)
    shapes.append(e)
    shapes.append(curve((1265, 690), (1215, 740), (1140, 728)))
    shapes.append(waves(1245))
    probes.append(('occhio', (1160, 522)))
    return shapes, [p], probes


# ------------------------------------------------------------ DINOSAURI ------

def brontosauro():
    body = Ell(760, 790, 350, 195)
    head = Ell(1520, 300, 132, 96)
    shapes = [body.svg(), head.svg()]
    probes = [('corpo', (700, 780))]

    nk, pr = neck(body, head, 318, 350, 202, 142)
    shapes += nk
    probes.append(('collo', pr))

    svg, pr = taper(body, 172, 206, (115, 530), 70, -70, 0.35)
    shapes.append(svg)
    probes.append(('coda', pr))

    for i, (a1, a2) in enumerate(((18, 46), (56, 82), (100, 126), (136, 162))):
        svg, pr = leg(body, a1, a2, to_y=1197)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    e, p = occhio(1560, 268, 40)
    shapes.append(e)
    shapes.append(curve((1620, 340), (1570, 366), (1508, 356)))
    shapes.append(ground(1205))
    probes += [('occhio', (1560, 240)), ('prato', (900, 1260))]
    return shapes, [p], probes


def triceratopo():
    body = Ell(760, 780, 330, 200)
    head = Ell(1330, 620, 235, 180)
    shapes = [body.svg(), head.svg()]
    probes = [('corpo', (690, 760)), ('testa', (1390, 640))]

    nk, pr = neck(body, head, 332, 8, 192, 152)
    shapes += nk
    probes.append(('collo', pr))

    for i, (a1, a2, hgt) in enumerate(((232, 248, 95), (252, 268, 105), (272, 288, 95))):
        svg, pr = spike(head, a1, a2, hgt)
        shapes.append(svg)
        probes.append((f'cresta{i + 1}', pr))
    for i, (a1, a2, hgt, lean) in enumerate(((300, 314, 135, 20), (340, 352, 115, 30))):
        svg, pr = spike(head, a1, a2, hgt, lean)
        shapes.append(svg)
        probes.append((f'corno{i + 1}', pr))

    svg, pr = taper(body, 168, 202, (155, 615), 70, -70, 0.35)
    shapes.append(svg)
    probes.append(('coda', pr))

    for i, (a1, a2) in enumerate(((20, 48), (58, 84), (100, 126), (136, 162))):
        svg, pr = leg(body, a1, a2, to_y=1197)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    e, p = occhio(1400, 560, 44)
    shapes.append(e)
    shapes.append(ground(1205))
    probes += [('occhio', (1400, 524)), ('prato', (900, 1260))]
    return shapes, [p], probes


def trex():
    body = Ell(790, 720, 315, 230)
    head = Ell(1385, 410, 218, 152)
    shapes = [body.svg(), head.svg()]
    probes = [('corpo', (740, 690))]

    nk, pr = neck(body, head, 298, 332, 206, 146)
    shapes += nk
    probes.append(('collo', pr))

    # la bocca divide cranio e mandibola: entrambi i capi sul contorno
    shapes.append(P(head.at(14), head.at(170)))
    probes += [('cranio', (1385, 330)), ('mandibola', (1370, 500))]
    for x in (1245, 1330, 1415):
        shapes.append(P((x - 26, 449), (x, 505), (x + 26, 449)))
    probes.append(('dente', (1330, 470)))

    # braccetto: lati diritti (bulge 0), altrimenti la forma si incurva
    # e il punto di prova finisce fuori
    svg, pr = taper(body, 346, 10, (1195, 850), 0, 0, 0.35)
    shapes.append(svg)
    probes.append(('braccio', pr))

    for i, (a1, a2) in enumerate(((22, 58), (100, 136))):
        svg, pr = leg(body, a1, a2, foot=25, to_y=1207)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    svg, pr = taper(body, 168, 204, (135, 470), 70, -70, 0.35)
    shapes.append(svg)
    probes.append(('coda', pr))

    e, p = occhio(1450, 360, 46)
    shapes.append(e)
    shapes.append(ground(1215))
    probes += [('occhio', (1450, 322)), ('prato', (900, 1265))]
    return shapes, [p], probes


def ape():
    """
    Ape. Struttura classica del genere (testa tonda, addome a strisce, antenne
    con la pallina), forme disegnate col kit. Un solo paio d'ali, ampie: meglio
    poche aree grandi che tante sottili, per una mano di tre anni.
    """
    # testa appena appoggiata all'addome: sovrapponendola di piu' nascevano
    # scaglie sottili all'attacco delle ali
    testa = Circ(910, 385, 200)
    addome = Ell(910, 860, 195, 285)
    shapes = [testa.svg(), addome.svg()]
    probes = [('testa', (910, 250))]

    # antenne: due linee dalla testa alla pallina, cosi' il gambo si colora.
    # Gli angoli si prendono in faccia all'altra sagoma e si scostano di 8 gradi
    # nello stesso senso di rotazione, altrimenti le due linee si incrociano.
    for nome, pallina, ta, tb, pa, pb in (
            ('antenna-sx', Circ(660, 150, 46), 217, 233, 53, 37),
            ('antenna-dx', Circ(1160, 150, 46), 323, 307, 127, 143)):
        shapes.append(pallina.svg())
        nk, pr = neck(testa, pallina, ta, tb, pa, pb)
        shapes += nk
        probes.append((nome, pr))
        probes.append((nome.replace('antenna', 'pallina'), (pallina.cx, pallina.cy)))

    black = []
    for cx in (830, 990):
        e, p = occhio(cx, 375, 68)
        shapes.append(e)
        black.append(p)
    probes += [('iride-sx', (830, 327)), ('iride-dx', (990, 327))]
    shapes.append(curve((762, 285), (830, 247), (896, 281)))
    shapes.append(curve((924, 281), (990, 247), (1058, 285)))
    shapes.append(curve((836, 485), (910, 541), (984, 485)))

    # ali: due curve ampie con i capi sul contorno dell'addome, come le ali
    # della farfalla. Prese larghe alla base, non si accavallano con le zampe.
    sx = addome.x_at_y(650)
    sx2 = addome.x_at_y(790)
    dx = addome.x_at_y(650, False)
    dx2 = addome.x_at_y(790, False)
    shapes.append(f'<path d="M {r(sx)} 650 C 690 470 460 480 445 630 '
                  f'C 432 745 610 810 {r(sx2)} 790"/>')
    shapes.append(f'<path d="M {r(dx)} 650 C 1130 470 1360 480 1375 630 '
                  f'C 1388 745 1210 810 {r(dx2)} 790"/>')
    probes += [('ala-sx', (580, 650)), ('ala-dx', (1240, 650))]

    # strisce: i capi cadono esatti sul contorno, quindi ogni fascia si chiude
    for y in (700, 810, 920, 1030):
        shapes.append(P((addome.x_at_y(y), y), (addome.x_at_y(y, False), y)))
    for i, y in enumerate((755, 865, 975, 1085)):
        probes.append((f'fascia{i + 1}', (910, y)))

    # braccia e zampe: punta radiale e base larga, cosi' restano cicciotte e
    # non possono incrociarsi fra loro
    # due paia di zampe, tutte verso il basso: di lato sembravano spine
    for nome, a1, a2, ln, lean in (
            ('zampa-post-sx', 126, 148, 130, -15),
            ('zampa-ant-sx', 98, 120, 130, -5),
            ('zampa-ant-dx', 60, 82, 130, 5),
            ('zampa-post-dx', 32, 54, 130, 15)):
        svg, pr = fin(addome, a1, a2, ln, lean)
        shapes.append(svg)
        probes.append((nome, pr))

    # pungiglione: nero pieno, non e' un'area da colorare
    black.append('<path d="M 876 1132 L 910 1228 L 944 1132 Z"/>')

    # due fiorellini, per avere qualcosa anche fuori dall'ape
    for fx, fy in ((300, 1140), (1530, 1115)):
        shapes.append(Circ(fx, fy, 46).svg())
        for k in range(5):
            shapes.append(f'<ellipse cx="{fx}" cy="{fy - 74}" rx="32" ry="46" '
                          f'transform="rotate({k * 72} {fx} {fy})"/>')
        probes.append((f'fiore-{fx}', (fx, fy)))
    return shapes, black, probes


# ------------------------------------------------------------- FATTORIA ------

def maialino():
    """
    Maialino di profilo. La testa e' un cerchio intero, il corpo e' l'arco
    dell'ellisse che sta fuori dalla testa (`union_arc`): niente riga in mezzo,
    ma testa e corpo restano due aree.
    """
    body = Ell(820, 720, 400, 250)
    head = Circ(1330, 560, 205)
    shapes = [head.svg()] + union_arc(body, [head])
    probes = [('corpo', (700, 720)), ('testa', (1280, 620))]

    muso = Ell(1405, 625, 80, 60)
    shapes.append(muso.svg())
    black = [f'<circle cx="1380" cy="625" r="11"/>', f'<circle cx="1430" cy="625" r="11"/>']
    probes.append(('muso', (1405, 590)))

    # orecchie: due punte piegate in avanti
    for name, a1, a2, lean in (('orecchio-sx', 222, 248, -30), ('orecchio-dx', 268, 294, 35)):
        svg, pr = spike(head, a1, a2, 125, lean)
        shapes.append(svg)
        probes.append((name, pr))

    e, pupil = occhio(1300, 495, 40)
    shapes.append(e)
    black.append(pupil)
    probes.append(('occhio', (1300, 462)))
    shapes.append(curve((1340, 710), (1390, 745), (1445, 705)))

    for i, (a1, a2) in enumerate(((16, 42), (52, 78), (102, 128), (138, 164))):
        svg, pr = leg(body, a1, a2, to_y=1200)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    # codino a ricciolo: una riga aperta, non fa area
    t = body.at(182)
    shapes.append(cubic(t, (330, 560), (300, 700), (380, 640)))
    shapes.append(ground(1208))
    probes.append(('prato', (900, 1262)))
    return shapes, black, probes


def mucca():
    body = Ell(790, 700, 410, 255)
    head = Ell(1350, 560, 200, 175)
    shapes = [head.svg()] + union_arc(body, [head])
    probes = [('corpo', (620, 620)), ('testa', (1300, 500))]

    muso = Ell(1420, 650, 108, 66)
    shapes.append(muso.svg())
    black = ['<circle cx="1385" cy="650" r="10"/>', '<circle cx="1455" cy="650" r="10"/>']
    probes.append(('muso', (1420, 615)))

    for name, a1, a2, lean in (('corno-sx', 238, 254, -55), ('corno-dx', 286, 302, 55)):
        svg, pr = spike(head, a1, a2, 105, lean)
        shapes.append(svg)
        probes.append((name, pr))
    svg, pr = fin(head, 196, 216, 95, lean=-10, bulge=20)
    shapes.append(svg)
    probes.append(('orecchio', pr))

    # macchie: tutte dentro il corpo, lontane dal bordo e dalle zampe
    for name, m in (('macchia1', Ell(650, 620, 95, 70)), ('macchia2', Ell(900, 790, 85, 60)),
                    ('macchia3', Circ(540, 800, 52))):
        shapes.append(m.svg())
        probes.append((name, (m.cx, m.cy)))

    e, pupil = occhio(1320, 500, 38)
    shapes.append(e)
    black.append(pupil)
    probes.append(('occhio', (1320, 470)))

    for i, (a1, a2) in enumerate(((16, 42), (52, 78), (102, 128), (138, 164))):
        svg, pr = leg(body, a1, a2, to_y=1200)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    # coda con il fiocco in fondo
    t = body.at(176)
    shapes.append(cubic(t, (300, 760), (320, 900), (350, 960)))
    fiocco = Ell(350, 1000, 34, 48)
    shapes.append(fiocco.svg())
    probes.append(('fiocco', (350, 1000)))
    shapes.append(ground(1208))
    probes.append(('prato', (900, 1262)))
    return shapes, black, probes


def pulcino():
    body = Ell(910, 830, 300, 265)
    head = Circ(910, 450, 215)
    shapes = [head.svg()] + union_arc(body, [head])
    probes = [('testa', (910, 380)), ('corpo', (910, 900))]

    black = []
    for cx in (840, 980):
        e, pupil = occhio(cx, 410, 36)
        shapes.append(e)
        black.append(pupil)
    probes += [('occhio-sx', (840, 380)), ('occhio-dx', (980, 380))]
    shapes.append(poly((866, 490), (910, 465), (954, 490), (910, 528)))
    probes.append(('becco', (910, 493)))

    for i, (a1, a2, hgt) in enumerate(((252, 262, 60), (265, 275, 82), (278, 288, 60))):
        svg, pr = spike(head, a1, a2, hgt)
        shapes.append(svg)
        probes.append((f'ciuffo{i + 1}', pr))

    svg, pr = taper(body, 150, 195, (470, 900), 40, -40, 0.4)
    shapes.append(svg)
    probes.append(('ala-sx', pr))
    svg, pr = taper(body, 345, 30, (1350, 900), 40, -40, 0.4)
    shapes.append(svg)
    probes.append(('ala-dx', pr))

    for i, (a1, a2) in enumerate(((104, 124), (56, 76))):
        svg, pr = leg(body, a1, a2, foot=22, to_y=1200)
        shapes.append(svg)
        probes.append((f'zampa{i + 1}', pr))

    shapes += sun(1560, 210, 100)
    probes.append(('sole', (1560, 210)))
    shapes.append(ground(1208))
    probes.append(('prato', (400, 1262)))
    return shapes, black, probes


def coniglio():
    head = Circ(910, 540, 225)
    body = Ell(910, 960, 300, 255)
    shapes = [head.svg()] + union_arc(body, [head])
    probes = [('testa', (910, 560)), ('corpo', (910, 860))]

    for name, a1, a2, tip, b in (('orecchio-sx', 232, 256, (770, 70), 30),
                                 ('orecchio-dx', 284, 308, (1050, 70), -30)):
        svg, pr = taper(head, a1, a2, tip, b, -b, 0.4)
        shapes.append(svg)
        probes.append((name, pr))

    black = []
    for cx in (830, 990):
        e, pupil = occhio(cx, 500, 40)
        shapes.append(e)
        black.append(pupil)
    probes += [('occhio-sx', (830, 468)), ('occhio-dx', (990, 468))]
    shapes.append(poly((878, 585), (942, 585), (910, 625)))
    probes.append(('naso', (910, 598)))
    shapes.append(curve((910, 625), (870, 690), (830, 660)))
    shapes.append(curve((910, 625), (950, 690), (990, 660)))
    for a, b in (((690, 590), (520, 560)), ((700, 640), (520, 680)),
                 ((1130, 590), (1300, 560)), ((1120, 640), (1300, 680))):
        shapes.append(P(a, b))

    # pancia: un arco con i capi sul contorno del corpo
    shapes.append(curve(body.at(150), (910, 790), body.at(30)))
    probes.append(('pancia', (910, 1080)))
    for cx in (830, 990):
        shapes.append(Ell(cx, 1140, 66, 42).svg())
    probes += [('zampa-sx', (830, 1140)), ('zampa-dx', (990, 1140))]

    # una carota di fianco
    shapes.append(poly((1450, 900), (1510, 1200), (1570, 900)))
    for cx, rot in ((1480, -25), (1540, 25)):
        shapes.append(f'<ellipse cx="{cx}" cy="845" rx="26" ry="58" transform="rotate({rot} {cx} 845)"/>')
    probes += [('carota', (1510, 1000)), ('foglia', (1480, 845))]
    shapes.append(ground(1210))
    probes.append(('prato', (300, 1262)))
    return shapes, black, probes


# --------------------------------------------------------------- SPAZIO ------

def razzo():
    # corpo aperto in cima: fianchi e fondo tondo. La cupola parte dai fianchi
    # e una riga li unisce, cosi' punta e corpo sono due aree senza schegge.
    shapes = ['<path d="M 760 480 V 890 A 60 60 0 0 0 820 950 H 1000 A 60 60 0 0 0 1060 890 V 480"/>']
    probes = [('corpo', (910, 800))]
    shapes.append(cubic((760, 480), (760, 230), (1060, 230), (1060, 480)))
    shapes.append(P((760, 480), (1060, 480)))
    probes.append(('punta', (910, 330)))
    shapes.append(Circ(910, 610, 85).svg())
    probes.append(('oblo', (910, 610)))
    # alette: chiuse contro i fianchi
    shapes.append(P((760, 720), (610, 980), (760, 880)))
    shapes.append(P((1060, 720), (1210, 980), (1060, 880)))
    probes += [('aletta-sx', (720, 860)), ('aletta-dx', (1100, 860))]
    # fiamma, doppia
    shapes.append(curve((830, 950), (910, 1230), (990, 950)))
    shapes.append(curve((875, 950), (910, 1090), (945, 950)))
    probes += [('fiamma', (850, 1000)), ('fiamma-interna', (910, 1000))]

    # pianeta con l'anello: l'anello taglia il pianeta in fasce
    pianeta = Circ(1500, 320, 135)
    anello = Ell(1500, 320, 235, 62)
    shapes += [pianeta.svg(), anello.svg()]
    probes += [('pianeta-alto', (1500, 220)), ('fascia', (1500, 320)),
               ('anello-sx', (1300, 320)), ('anello-dx', (1700, 320))]

    for cx, cy, R in ((260, 260, 70), (420, 620, 50), (1350, 800, 58), (1650, 640, 45)):
        shapes.append(star(cx, cy, R))
        probes.append((f'stella-{cx}', (cx, cy - 4)))
    # la collina lunare in basso: un cerchio enorme, si vede solo la cima
    shapes.append(Circ(910, 2100, 900).svg())
    probes.append(('luna', (910, 1260)))
    return shapes, [], probes


def astronave():
    disco = Ell(910, 660, 470, 100)
    cupola = Ell(910, 580, 200, 200)
    shapes = [disco.svg()] + union_arc(cupola, [disco])
    probes = [('disco', (910, 640)), ('cupola', (910, 470))]
    for x, y in ((650, 665), (910, 690), (1170, 665)):
        shapes.append(Circ(x, y, 27).svg())
    probes.append(('luce', (910, 690)))

    # l'alieno dentro la cupola
    testa = Circ(910, 490, 56)
    shapes.append(testa.svg())
    shapes.append(P((910, 434), (910, 412)))
    black = ['<circle cx="890" cy="484" r="8"/>', '<circle cx="930" cy="484" r="8"/>',
             '<circle cx="910" cy="404" r="13"/>']
    probes += [('alieno', (910, 515)), ('cupola-alto', (910, 420))]

    # il raggio che scende fino a terra
    shapes.append(P(disco.at(107), (590, 1200), (1230, 1200), disco.at(73)))
    probes.append(('raggio', (910, 1000)))
    shapes.append(ground(1200))
    probes.append(('terra', (300, 1260)))

    pianeta = Circ(290, 260, 120)
    shapes += [pianeta.svg(), Circ(255, 235, 32).svg(), Circ(330, 300, 22).svg()]
    probes += [('pianeta', (310, 220)), ('cratere', (255, 235))]
    for cx, cy, R in ((1450, 200, 62), (1650, 420, 46), (600, 420, 42), (1550, 900, 50)):
        shapes.append(star(cx, cy, R))
        probes.append((f'stella-{cx}', (cx, cy - 4)))
    return shapes, black, probes


# ---------------------------------------------------------------- FESTA ------

def gelato():
    pallina1 = Circ(910, 620, 210)
    pallina2 = Circ(910, 350, 170)
    ciliegia = Circ(910, 160, 50)
    shapes = [pallina1.svg()]
    shapes += union_arc(pallina2, [pallina1])
    shapes += union_arc(ciliegia, [pallina2])
    shapes.append(curve((910, 110), (930, 60), (980, 40)))
    probes = [('pallina-sotto', (910, 660)), ('pallina-sopra', (910, 300)), ('ciliegia', (910, 140))]

    # il cono parte dal contorno della pallina e ci ritorna
    shapes.append(P(pallina1.at(148), (910, 1230), pallina1.at(32)))
    probes.append(('cono', (910, 950)))
    # una crema che scende dalla pallina, con i capi sul contorno
    shapes.append(curve(pallina1.at(122), (910, 910), pallina1.at(58)))
    probes.append(('goccia', (910, 840)))

    black = []
    for cx, cy, rot in ((840, 300, 30), (960, 270, -40), (900, 380, 70), (1000, 360, 15), (830, 400, -60)):
        black.append(f'<ellipse cx="{cx}" cy="{cy}" rx="16" ry="6" transform="rotate({rot} {cx} {cy})"/>')

    for cx, cy, s in ((330, 420, 110), (1500, 780, 95), (1520, 300, 70), (350, 900, 75)):
        shapes.append(heart(cx, cy, s))
        probes.append((f'cuore-{cx}', (cx, cy + 10)))
    return shapes, black, probes


def torta():
    shapes = [rrect(500, 760, 820, 260, 40), rrect(600, 520, 620, 240, 40)]
    probes = [('piano-sotto', (910, 940)), ('piano-sopra', (910, 700))]
    # la glassa: onde con i capi sui fianchi di ogni piano
    shapes.append(waves(600, 600, 1220, 40, 5))
    shapes.append(waves(840, 500, 1320, 42, 6))
    probes += [('glassa-sopra', (660, 560)), ('glassa-sotto', (560, 800))]

    # il piatto: un arco sotto la torta, con il bordo che spunta ai lati
    shapes.append(curve((330, 1020), (910, 1170), (1490, 1020)))
    # i due bordi passano SOTTO gli angoli tondi della torta, se no fra il
    # segmento e l'angolo resta un buchino e il piatto si svuota nello sfondo
    shapes.append(P((330, 1020), (580, 1020)))
    shapes.append(P((1240, 1020), (1490, 1020)))
    probes.append(('piatto', (910, 1070)))

    for x in (780, 910, 1040):
        shapes.append(P((x - 20, 520), (x - 20, 400), (x + 20, 400), (x + 20, 520)))
        shapes.append(Ell(x, 352, 22, 44).svg())
        probes += [(f'candela-{x}', (x, 460)), (f'fiamma-{x}', (x, 352))]

    for cx, cy in ((640, 930), (780, 950), (1040, 950), (1180, 930)):
        shapes.append(Circ(cx, cy, 26).svg())
    probes.append(('confetto', (640, 930)))

    for cx, cy in ((250, 300), (1580, 260)):
        shapes.append(Ell(cx, cy, 105, 125).svg())
        shapes.append(curve((cx, cy + 125), (cx - 40, cy + 260), (cx + 30, cy + 400)))
        probes.append((f'palloncino-{cx}', (cx, cy)))
    return shapes, [], probes


# ------------------------------------------------------------ PER STRADA -----

def treno():
    shapes = []
    probes = []
    # due vagoni e la motrice, con le ruote che spuntano di 2 px dentro le casse
    for i, x in enumerate((170, 610)):
        shapes.append(rrect(x, 760, 380, 240, 40))
        probes.append((f'vagone{i + 1}', (x + 190, 950)))
        for k, wx in enumerate((x + 50, x + 220)):
            shapes.append(rrect(wx, 810, 110, 100, 20))
            probes.append((f'finestrino{i + 1}-{k + 1}', (wx + 55, 860)))
    shapes.append(P((550, 900), (610, 900)))
    shapes.append(P((990, 900), (1050, 900)))

    shapes.append(rrect(1050, 700, 420, 300, 40))
    shapes.append(rrect(1300, 480, 180, 220, 30))
    shapes.append(rrect(1330, 520, 120, 100, 20))
    probes += [('motrice', (1150, 900)), ('cabina', (1390, 660)), ('finestrino-cabina', (1390, 570))]
    shapes.append(P((1110, 700), (1110, 560), (1190, 560), (1190, 700)))
    probes.append(('ciminiera', (1150, 630)))
    for i, (cx, cy, rad) in enumerate(((1120, 470, 55), (1220, 370, 75), (1380, 260, 95))):
        shapes.append(Circ(cx, cy, rad).svg())
        probes.append((f'fumo{i + 1}', (cx, cy)))

    for i, cx in enumerate((270, 450, 710, 890, 1150, 1330)):
        shapes.append(Circ(cx, 1062, 60).svg())
        shapes.append(Circ(cx, 1062, 20).svg())
        probes.append((f'ruota{i + 1}', (cx, 1022)))

    shapes += sun(300, 230, 100)
    probes.append(('sole', (300, 230)))
    shapes.append(ground(1120))
    probes.append(('prato', (900, 1240)))
    return shapes, [], probes


# ----------------------------------------------------------------- MARE ------

def barca():
    shapes = [poly((260, 820), (1560, 820), (1400, 1020), (420, 1020))]
    shapes.append(P((300, 870), (1520, 870)))
    probes = [('scafo', (910, 960)), ('striscia', (600, 845))]
    for cx in (600, 910, 1220):
        shapes.append(Circ(cx, 945, 34).svg())
    probes.append(('oblo', (600, 945)))

    # albero, vele e bandierina: chiusi contro i fianchi dell'albero
    shapes.append(P((880, 820), (880, 200), (940, 200), (940, 820)))
    shapes.append(P((880, 270), (430, 780), (880, 780)))
    shapes.append(P((940, 268), (1410, 760), (940, 760)))
    shapes.append(P((940, 200), (1080, 222), (940, 244)))
    probes += [('albero', (910, 500)), ('vela-sx', (760, 690)), ('vela-dx', (1060, 640)),
               ('bandiera', (980, 222))]

    shapes += sun(1580, 200, 100)
    probes.append(('sole', (1580, 200)))
    shapes.append(Ell(340, 250, 150, 75).svg())
    probes.append(('nuvola', (340, 250)))
    for x in (160, 300):
        shapes.append(curve((x, 440), (x + 40, 405), (x + 80, 440)))
    shapes.append(waves(1130))
    shapes.append(waves(1230, 250, 1570, 40, 3))
    return shapes, [], probes


DISEGNI = {
    'ape': ape,
    'polpo': polpo, 'tartaruga': tartaruga, 'granchio': granchio, 'balena': balena,
    'brontosauro': brontosauro, 'triceratopo': triceratopo, 'trex': trex,
    'maialino': maialino, 'mucca': mucca, 'pulcino': pulcino, 'coniglio': coniglio,
    'razzo': razzo, 'astronave': astronave,
    'gelato': gelato, 'torta': torta,
    'treno': treno, 'barca': barca,
}

# i sei disegni scritti a mano prima del kit: qui solo i punti di prova
PROBE_STORICI = {
    'pesce': [['corpo', 910, 650], ['coda', 300, 650], ['occhio', 1180, 500],
              ['bolla', 1560, 270], ['pinna', 900, 300]],
    'gatto': [['testa', 910, 400], ['corpo', 910, 1000], ['orecchio', 703, 243],
              ['naso', 910, 630], ['coda', 1390, 957]],
    'fiore': [['petalo', 910, 220], ['centro', 910, 560], ['stelo', 910, 1000],
              ['foglia', 740, 1055], ['sole', 1580, 190], ['prato', 900, 1250]],
    'farfalla': [['corpo', 910, 650], ['testa', 910, 300], ['ala-sx-alta', 700, 480],
                 ['ala-sx-bassa', 800, 900], ['pallino', 540, 410]],
    'macchina': [['carrozzeria', 700, 700], ['finestra', 830, 520], ['ruota', 520, 790],
                 ['prato', 900, 1150], ['nuvola', 330, 200]],
    'dinosauro': [['corpo', 845, 660], ['testa', 1380, 400], ['collo', 1120, 480],
                  ['zampa', 1070, 1050], ['macchia', 760, 700], ['prato', 900, 1250]],
}

if __name__ == '__main__':
    probes = dict(PROBE_STORICI)
    for name, fn in DISEGNI.items():
        shapes, black, prs = fn()
        probes[name] = write(name, shapes, black, prs)
        print(f'art/{name}.svg  ({len(shapes)} forme, {len(prs)} punti di prova)')
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'probes.json')
    with open(out, 'w') as f:
        json.dump(probes, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('tools/probes.json:', sum(len(v) for v in probes.values()), 'punti in totale')
