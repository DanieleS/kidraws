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
                 waves, write, mid, lerp, r, W, H)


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
    shapes.append(waves(1230, 120, 700, 55, 2))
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
    shapes.append(waves(1235, 140, 780, 55, 2))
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
    shapes.append(waves(1240, 150, 800, 55, 2))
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

    for i, (a1, a2, ln) in enumerate(((18, 46, 240), (56, 82, 255),
                                      (100, 126, 255), (136, 162, 240))):
        svg, pr = leg(body, a1, a2, ln)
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

    for i, (a1, a2, ln) in enumerate(((20, 48, 235), (58, 84, 250),
                                      (100, 126, 250), (136, 162, 235))):
        svg, pr = leg(body, a1, a2, ln)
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

    for i, (a1, a2, ln) in enumerate(((22, 58, 290), (100, 136, 290))):
        svg, pr = leg(body, a1, a2, ln, foot=25)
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


DISEGNI = {
    'polpo': polpo, 'tartaruga': tartaruga, 'granchio': granchio, 'balena': balena,
    'brontosauro': brontosauro, 'triceratopo': triceratopo, 'trex': trex,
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
