"""Genera le icone PNG dell'app senza dipendenze esterne (solo zlib)."""
import struct, zlib, math, os

def png(path, w, h, pixels):
    raw = b''.join(b'\x00' + bytes(pixels[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    def chunk(tag, data):
        c = tag + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    out = b'\x89PNG\r\n\x1a\n'
    out += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    out += chunk(b'IDAT', zlib.compress(raw, 9))
    out += chunk(b'IEND', b'')
    open(path, 'wb').write(out)

def build(size):
    S = 3  # supersampling per bordi morbidi
    n = size * S
    buf = [0] * (n * n * 4)
    r = n * 0.22          # raggio angoli
    dots = [
        (0.30, 0.32, 0.13, (255, 77, 109)),
        (0.70, 0.30, 0.13, (255, 190, 45)),
        (0.30, 0.70, 0.13, (74, 200, 120)),
        (0.70, 0.70, 0.13, (90, 150, 255)),
        (0.50, 0.51, 0.10, (255, 255, 255)),
    ]
    for y in range(n):
        for x in range(n):
            # rounded square
            dx = max(r - x, 0, x - (n - r))
            dy = max(r - y, 0, y - (n - r))
            if math.hypot(dx, dy) > r:
                continue
            t = y / n
            col = [int(255 - 10 * t), int(223 + 20 * t), int(240 - 30 * t)]
            for cx, cy, cr, c in dots:
                if math.hypot(x - cx * n, y - cy * n) <= cr * n:
                    col = list(c)
            o = (y * n + x) * 4
            buf[o:o + 4] = col + [255]
    # downsample SxS
    out = [0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            acc = [0, 0, 0, 0]
            for j in range(S):
                for i in range(S):
                    o = ((y * S + j) * n + x * S + i) * 4
                    for k in range(4):
                        acc[k] += buf[o + k]
            o = (y * size + x) * 4
            out[o:o + 4] = [a // (S * S) for a in acc]
    return out

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for s in (192, 512):
    png(os.path.join(here, 'icons', f'icon-{s}.png'), s, s, build(s))
    print('icons/icon-%d.png' % s)
