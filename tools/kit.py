"""
kit.py — lo "stile di casa" di Pastellandia.

Perche' esiste: i disegni devono avere tutti lo stesso tratto e, soprattutto,
gli attacchi (zampe, pinne, tentacoli) devono finire ESATTAMENTE sul contorno
della sagoma. Se finiscono dentro si vedono dei trattini; se finiscono fuori il
colore sborda nello sfondo. Farlo a mano vuol dire trigonometria a ogni pezzo,
ed e' li' che nascono gli errori.

Qui la geometria e' calcolata: si dice "attaccati al corpo a 40 gradi" e il
punto viene fuori giusto. Lo stile (spessore, colore, proporzioni) e' in un
posto solo, quindi tutti i disegni sono coerenti per costruzione.

uso: python3 tools/kit.py     (riscrive gli SVG generati e tools/probes.json)
"""

import json
import math
import os

# ---- stile di casa ----------------------------------------------------------

W, H = 1820, 1300          # proporzione 7:5, come il canvas dell'app
STROKE = 14                # abbastanza spesso da sigillare e da colorare
INK = '#141018'

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def r(v):
    return int(round(v))


# ---- geometria --------------------------------------------------------------

class Ell:
    """Ellisse. Gli angoli sono in gradi: 0 = destra, 90 = basso, 270 = alto."""

    def __init__(self, cx, cy, rx, ry):
        self.cx, self.cy, self.rx, self.ry = cx, cy, rx, ry

    def at(self, deg):
        a = math.radians(deg)
        return (self.cx + self.rx * math.cos(a), self.cy + self.ry * math.sin(a))

    def y_at_x(self, x, top=True):
        t = max(0.0, 1 - ((x - self.cx) / self.rx) ** 2)
        d = self.ry * math.sqrt(t)
        return self.cy - d if top else self.cy + d

    def x_at_y(self, y, left=True):
        t = max(0.0, 1 - ((y - self.cy) / self.ry) ** 2)
        d = self.rx * math.sqrt(t)
        return self.cx - d if left else self.cx + d

    def inside(self, p, margin=0.0):
        return (((p[0] - self.cx) / (self.rx - margin)) ** 2
                + ((p[1] - self.cy) / (self.ry - margin)) ** 2) < 1

    def svg(self):
        if self.rx == self.ry:
            return f'<circle cx="{r(self.cx)}" cy="{r(self.cy)}" r="{r(self.rx)}"/>'
        return (f'<ellipse cx="{r(self.cx)}" cy="{r(self.cy)}" '
                f'rx="{r(self.rx)}" ry="{r(self.ry)}"/>')


def Circ(cx, cy, rad):
    return Ell(cx, cy, rad, rad)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def mid(a, b):
    return lerp(a, b, 0.5)


def norm(a, b):
    """Versore perpendicolare al segmento a->b (ruotato di 90 gradi)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    return (-dy / L, dx / L)


def off(p, n, d):
    return (p[0] + n[0] * d, p[1] + n[1] * d)


def P(*pts):
    """Path 'M ... L ...' con coordinate arrotondate."""
    out = f'M {r(pts[0][0])} {r(pts[0][1])}'
    for p in pts[1:]:
        out += f' L {r(p[0])} {r(p[1])}'
    return f'<path d="{out}"/>'


def curve(p0, c1, p1, c2=None, p2=None):
    d = f'M {r(p0[0])} {r(p0[1])} Q {r(c1[0])} {r(c1[1])} {r(p1[0])} {r(p1[1])}'
    if c2 is not None:
        d += f' Q {r(c2[0])} {r(c2[1])} {r(p2[0])} {r(p2[1])}'
    return f'<path d="{d}"/>'


def cubic(p0, c1, c2, p1):
    return (f'<path d="M {r(p0[0])} {r(p0[1])} C {r(c1[0])} {r(c1[1])} '
            f'{r(c2[0])} {r(c2[1])} {r(p1[0])} {r(p1[1])}"/>')


def taper(shape, a1, a2, tip, bulge1=0.0, bulge2=0.0, probe_t=0.45):
    """
    Appendice affusolata: parte dal contorno di `shape` all'angolo a1, arriva a
    `tip` e torna sul contorno ad a2. Chiusa contro la sagoma, quindi il colore
    non esce. I due `bulge` curvano i lati (positivo = gonfia in un senso).
    Ritorna (svg, punto_interno_per_i_test).
    """
    p1, p2 = shape.at(a1), shape.at(a2)
    c1 = off(mid(p1, tip), norm(p1, tip), bulge1)
    c2 = off(mid(tip, p2), norm(tip, p2), bulge2)
    svg = (f'<path d="M {r(p1[0])} {r(p1[1])} Q {r(c1[0])} {r(c1[1])} '
           f'{r(tip[0])} {r(tip[1])} Q {r(c2[0])} {r(c2[1])} {r(p2[0])} {r(p2[1])}"/>')
    # su forme sottili e curve il punto va tenuto vicino alla base, dove
    # l'appendice e' piu' larga, altrimenti cade fuori
    probe = lerp(mid(p1, p2), tip, probe_t)
    return svg, probe


def fin(shape, a1, a2, length, lean=0.0, bulge=25.0, probe_t=0.34):
    """
    Appendice con la punta calcolata in direzione radiale: pinne, zampe di
    granchio, tentacoli. Essendo radiale non puo' incrociarsi con le vicine.
    """
    m = mid(shape.at(a1), shape.at(a2))
    d = math.hypot(m[0] - shape.cx, m[1] - shape.cy) or 1
    ux, uy = (m[0] - shape.cx) / d, (m[1] - shape.cy) / d
    tip = (m[0] + ux * length + lean, m[1] + uy * length)
    return taper(shape, a1, a2, tip, bulge, -bulge, probe_t)


def leg(shape, a1, a2, length=0.0, foot=0.0, lean=0.0, to_y=None):
    """
    Zampa: due lati che scendono dal contorno e un piede arrotondato in fondo.
    `lean` sposta il piede in orizzontale, `foot` lo allarga.
    Con `to_y` il piede finisce a quella quota: usando la stessa per tutte le
    zampe l'animale poggia sul terreno invece di bucarlo.
    """
    p1, p2 = shape.at(a1), shape.at(a2)
    # gli angoli crescenti possono andare verso sinistra o verso destra a
    # seconda del quadrante: senza riordinare, il lato destro finisce attaccato
    # al piede sinistro e la zampa esce con i fianchi incrociati
    if p1[0] > p2[0]:
        p1, p2 = p2, p1
    half = abs(p2[0] - p1[0]) / 2 + foot
    cx = (p1[0] + p2[0]) / 2 + lean
    y = to_y if to_y is not None else max(p1[1], p2[1]) + length
    l, rr = cx - half, cx + half
    d = (f'M {r(p1[0])} {r(p1[1])} L {r(l)} {r(y - 45)} '
         f'Q {r(l)} {r(y)} {r(l + 55)} {r(y)} L {r(rr - 55)} {r(y)} '
         f'Q {r(rr)} {r(y)} {r(rr)} {r(y - 45)} L {r(p2[0])} {r(p2[1])}')
    return f'<path d="{d}"/>', (cx, y - 70)


def spike(shape, a1, a2, height, lean=0.0):
    """Punta triangolare attaccata al contorno (creste, corna, pinne)."""
    p1, p2 = shape.at(a1), shape.at(a2)
    m = mid(p1, p2)
    d = math.hypot(m[0] - shape.cx, m[1] - shape.cy) or 1
    ux, uy = (m[0] - shape.cx) / d, (m[1] - shape.cy) / d
    tip = (m[0] + ux * height + lean, m[1] + uy * height)
    return P(p1, tip, p2), lerp(m, tip, 0.45)


def neck(a, b, aa1, aa2, ba1, ba2):
    """
    Collo fra due sagome: due linee, ciascuna da un punto sul contorno di `a` a
    un punto sul contorno di `b`. Chiude la regione del collo.
    """
    p1, q1 = a.at(aa1), b.at(ba1)
    p2, q2 = a.at(aa2), b.at(ba2)
    svg = [P(p1, q1), P(p2, q2)]
    probe = mid(mid(p1, q1), mid(p2, q2))
    return svg, probe


def ground(y):
    """Linea di terra: deve uscire dal foglio, altrimenti prato e cielo si uniscono."""
    return f'<path d="M -30 {y} L {W + 30} {y}"/>'


def waves(y, x0=150, x1=1670, amp=45, n=4):
    d = f'M {r(x0)} {r(y)}'
    step = (x1 - x0) / n
    for i in range(n):
        d += f' Q {r(x0 + step * i + step / 2)} {r(y - amp)} {r(x0 + step * (i + 1))} {r(y)}'
    return f'<path d="{d}"/>'


def write(name, shapes, black=(), probes=()):
    body = '\n    '.join(shapes)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    out.append(f'  <g fill="none" stroke="{INK}" stroke-width="{STROKE}" '
               f'stroke-linecap="round" stroke-linejoin="round">')
    out.append(f'    {body}')
    out.append('  </g>')
    if black:
        out.append(f'  <g fill="{INK}" stroke="none">')
        out.append('    ' + '\n    '.join(black))
        out.append('  </g>')
    out.append('</svg>\n')
    path = os.path.join(ROOT, 'art', f'{name}.svg')
    with open(path, 'w') as f:
        f.write('\n'.join(out))
    return [[n, r(p[0]), r(p[1])] for n, p in probes]
