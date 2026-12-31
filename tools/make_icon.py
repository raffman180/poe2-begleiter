"""Zeichnet das Programmsymbol (drei verbundene Skilltree-Knoten) ohne Zusatzpakete."""
import math, struct, sys, zlib

def png(n):
    ss, px = 3, bytearray()
    S = n * ss
    nodes = [(0.27, 0.70, 0.13, (220, 184, 105)), (0.44, 0.32, 0.13, (220, 184, 105)), (0.72, 0.58, 0.19, (134, 205, 236))]
    def seg(x, y, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
        return math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
    def at(x, y):
        r = 0.2
        qx, qy = max(abs(x - .5) - (.5 - r), 0), max(abs(y - .5) - (.5 - r), 0)
        if math.hypot(qx, qy) > r: return (0, 0, 0, 0)
        c = (24, 28, 35)
        if seg(x, y, nodes[0], nodes[1]) < .035: c = (220, 184, 105)
        if seg(x, y, nodes[1], nodes[2]) < .035: c = (134, 205, 236)
        for nx, ny, nr, col in nodes:
            d = math.hypot(x - nx, y - ny)
            if d < nr: c = col if d > nr * .62 or nr < .15 and d < nr * .3 else (24, 28, 35) if nr < .15 else ((236, 232, 223) if d < nr * .34 else (24, 28, 35))
        return (*c, 255)
    for y in range(n):
        px.append(0)
        for x in range(n):
            a = [at((x * ss + i + .5) / S, (y * ss + j + .5) / S) for i in range(ss) for j in range(ss)]
            al = sum(p[3] for p in a)
            px += bytes([round(sum(p[k] * p[3] for p in a) / al) if al else 0 for k in range(3)] + [round(al / len(a))])
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(bytes(px), 9)) + ch(b'IEND', b'')

out = sys.argv[1]
sizes = {n: png(n) for n in (16, 32, 48, 128, 256)}
open(out + '/icon.png', 'wb').write(sizes[256])
off, head, body = 6 + 16 * len(sizes), b'', b''
for n, d in sizes.items():
    head += struct.pack('<BBBBHHII', n % 256, n % 256, 0, 0, 1, 32, len(d), off); off += len(d); body += d
open(out + '/icon.ico', 'wb').write(struct.pack('<HHH', 0, 1, len(sizes)) + head + body)
