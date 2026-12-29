"""Környezeti árnyékolás az autók minden csúcspontjára. Használat: python autok.py MAPPA típus…  (az alakokat az autok.mjs írja ki)"""
import json
import math
import os
import sys
import bpy  # noqa: F401  (a mathutils miatt)
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

d = sys.argv[1]
SUGAR = 40
# koszinusz szerint sűrített irányok a félgömbön
k = np.arange(SUGAR) + 0.5
r, f = np.sqrt(k / SUGAR), k * 2.399963
HEMI = np.stack([r * np.cos(f), r * np.sin(f), np.sqrt(1 - r * r)], 1)

for nev in sys.argv[2:]:
    t = json.load(open(f'{d}/{nev}.json'))
    for lod in range(3):
        P = np.fromfile(f'{d}/{nev}{lod}.p', np.float32).reshape(-1, 3)
        N = np.fromfile(f'{d}/{nev}{lod}.n', np.float32).reshape(-1, 3)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        I = np.fromfile(f'{d}/{nev}{lod}.i', np.uint32) if os.path.exists(f'{d}/{nev}{lod}.i') else np.arange(len(P))
        V, F = [Vector(map(float, p)) for p in P], [tuple(map(int, q)) for q in I.reshape(-1, 3)]
        for x, z, R, w in t['wheels']:
            for s in (1, -1):
                b = len(V)
                for j in range(14):
                    a = j / 14 * 2 * math.pi
                    for u in (0, -w):
                        V.append(Vector((s * (x + u), R + math.sin(a) * R * 0.98, z + math.cos(a) * R * 0.98)))
                for j in range(14):
                    q, e = b + j * 2, b + (j + 1) % 14 * 2
                    F += [(q, e, e + 1), (q, e + 1, q + 1), (b, q, e)]
        fa = BVHTree.FromPolygons(V, F)
        kesz, ki = {}, np.zeros(len(P), np.uint8)
        for i, (p, n) in enumerate(zip(P, N)):
            kulcs = tuple(np.round(p, 3)) + tuple(np.round(n, 1))
            if kulcs in kesz:
                ki[i] = kesz[kulcs]
                continue
            a = np.array([0., 1, 0] if abs(n[1]) < 0.9 else [1., 0, 0])
            u = np.cross(a, n)
            u /= np.linalg.norm(u) + 1e-9
            D = HEMI @ np.stack([u, np.cross(n, u), n])
            o = Vector(map(float, p + n * 0.012))
            s = 0.0
            for q in D:
                h = fa.ray_cast(o, Vector(map(float, q)), 6.0)
                if h[0] is not None and h[3] > 0.004:
                    s += 0.06 + 0.3 * min(1, h[3] / 2.5)
                elif q[1] >= -0.01:
                    s += 1
                else:  # az úttestre esik: a kocsi alatt sötét, mellette visszaveri a fényt
                    l = p[1] / -q[1]
                    x, z = abs(p[0] + q[0] * l) - t['w'] / 2, abs(p[2] + q[2] * l) - t['l'] / 2
                    s += 0.08 + 0.47 * min(1, max(0, max(x, z) + 0.25) / 0.9)
            v = s / SUGAR / ((1 + n[1]) / 2 + 0.55 * (1 - n[1]) / 2)
            ki[i] = kesz[kulcs] = int(255 * min(1, max(0.04, v)))
        ki.tofile(f'{d}/{nev}{lod}.ao')
        print(nev, lod, len(P), len(kesz), ki.mean().round(1), flush=True)
