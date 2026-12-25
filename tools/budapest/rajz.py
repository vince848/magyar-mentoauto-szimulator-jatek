"""Ellenőrző kép: python rajz.py ADATMAPPA ki.png x z méret [képpont]   (szürke: nyers adat, színes: a játék gráfja)"""
import sys, pickle, numpy as np
from PIL import Image, ImageDraw
from halozat import HALF
class O: 
    def __init__(s, d): s.__dict__.update(d)
D = pickle.load(open(sys.argv[1] + '/halo.pkl', 'rb')); X, Z, S = map(float, sys.argv[3:6]); N = int(sys.argv[6]) if len(sys.argv) > 6 else 1400
im = Image.new('RGB', (N, N), (250, 250, 246)); d = ImageDraw.Draw(im); k = N / S; f = lambda p: [((a - X + S / 2) * k, (b - Z + S / 2) * k) for a, b in p]
hit = lambda p: p[:, 0].max() > X - S / 2 and p[:, 0].min() < X + S / 2 and p[:, 1].max() > Z - S / 2 and p[:, 1].min() < Z + S / 2
C = {0: (190, 200, 190), 1: (165, 175, 190), 2: (140, 160, 190), 3: (240, 190, 90), 4: (235, 140, 40), 5: (215, 60, 50), 6: (150, 40, 130), 7: (60, 50, 160)}
L = [O(e) for e in D['E'] if hit(e['p'])]; L.sort(key=lambda e: (e.lvl, e.cls))
for e in L: d.line(f(e.p), fill=C[e.cls], width=max(2, int(2 * HALF(e) * k)), joint='curve')
for p, c, l, ow, u, v, nm, lv in D['raw']:
    if hit(p): d.line(f(p), fill=(40, 40, 40) if not l else (0, 120, 60), width=1)
for e in L:
    if e.ow: m = len(e.p) // 2 or 1; a, b = f(e.p[m - 1:m + 1]); q = np.array(b) - a; q = q / (np.hypot(*q) or 1) * 5; c = (np.array(a) + b) / 2; d.polygon([tuple(c + q), tuple(c - q + [-q[1], q[0]]), tuple(c - q - [-q[1], q[0]])], fill=(255, 255, 255), outline=(0, 0, 0))
    if e.lvl: m = f(e.p)[len(e.p) // 2]; d.text(m, str(e.lvl), fill=(0, 0, 255))
for n in {n for e in L for n in (e.u, e.v)}: x, y = f([D['pos'][n]])[0]; r = 3 if n not in D['rnd'] else 8; d.ellipse((x - r, y - r, x + r, y + r), fill=(0, 90, 220) if r == 3 else (0, 200, 90))
im.save(sys.argv[2])
