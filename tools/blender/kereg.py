"""Kéregmezők: a meglévő fényképes kérgek (ambientCG, CC0) és egy számított platánkéreg, normáltérképpel.
Használat: python kereg.py REGI_NOVENY.jpg KIMENET"""
import os
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

be, ki = sys.argv[1:3]
os.makedirs(ki, exist_ok=True)
A = np.asarray(Image.open(be).convert('RGB')).astype(np.float32) / 255
S = 512


def normal(h, ero):
    gx, gy = np.gradient(h, axis=1), np.gradient(h, axis=0)
    n = np.dstack([-gx * ero, gy * ero, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


for nev, k, er in (('tolgy', 4, 7), ('fenyok', 5, 8), ('nyirk', 6, 4)):
    x, y = k % 4 * S, k // 4 * S
    c = A[y:y + S, x:x + S]
    l = c.mean(2)
    h = gaussian_filter(l, 1.0) - gaussian_filter(l, 24)
    np.savez_compressed(f'{ki}/{nev}.npz', c=c, n=normal(h, er))
r = np.random.default_rng(4)


def zaj(sk):
    return sum(gaussian_filter(r.normal(size=(S, S)), sk / 2 ** i, mode='wrap') * sk / 2 ** i * 0.6 ** i for i in range(4))


Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
wx, wy = zaj(26) * 9, zaj(26) * 16
p = r.random((150, 2)) * S
p = np.concatenate([p + [a, b] for a in (-S, 0, S) for b in (-S, 0, S)])
t, i = cKDTree(p * [1, 0.55]).query(np.stack([(X + wx).ravel(), (Y + wy).ravel() * 0.55], 1), 2)
f = np.random.default_rng(2).random(150)[i[:, 0] % 150].reshape(S, S)
sz = (t[:, 1] - t[:, 0]).reshape(S, S)
P = np.array([[0.62, 0.60, 0.51], [0.55, 0.54, 0.45], [0.47, 0.465, 0.4], [0.43, 0.41, 0.36], [0.53, 0.50, 0.43]])
c = P[(f * 5).astype(int)] * (1 + 0.1 * zaj(3)[..., None] + 0.09 * zaj(22)[..., None])
c *= (0.88 + 0.12 * np.clip(sz / 9, 0, 1))[..., None]
h = gaussian_filter((f * 0.8 + 0.5 * np.clip(sz / 6, 0, 1) + 0.06 * zaj(4)), 1.2)
np.savez_compressed(f'{ki}/platan.npz', c=c.clip(0, 1).astype(np.float32), n=normal(h, 3).astype(np.float32))
Image.fromarray((np.hstack([np.load(f'{ki}/{n}.npz')['c'] for n in ('tolgy', 'fenyok', 'nyirk', 'platan')]) * 255).clip(0, 255).astype('uint8')).save(f'{ki}/kereg.jpg')
