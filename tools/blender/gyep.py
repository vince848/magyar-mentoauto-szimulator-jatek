"""Csempézhető gyep felülről: valódi fűszálak, lóhere, száraz szálak a földön. Használat: python gyep.py KIMENET
→ gyep.npz: c szín (lineáris), n normál, ao, z magasság; 1024×1024, 3 m × 3 m"""
import sys
import numpy as np
from kozos import tiszta, halo, Anyag, kep, felez
from levelek import Gyujto, fuanyag, norm

M = 3.0
tiszta()
g = Gyujto(7)
r = g.r


def ism(p):
    """Szélen túlra másolás, hogy a minta körbeérjen."""
    q = [np.arange(len(p))], [np.zeros((len(p), 3))]
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            if a or b:
                m = np.flatnonzero((np.abs(p[:, 0] + a * M) < M / 2 + 0.16) & (np.abs(p[:, 1] + b * M) < M / 2 + 0.16))
                q[0].append(m)
                q[1].append(np.tile([a * M, b * M, 0.0], (len(m), 1)))
    return np.concatenate(q[0]), np.concatenate(q[1])


def folt(p, k):
    t = 2 * np.pi / M
    return np.sin(p[:, 0] * t * k + 1) * np.cos(p[:, 1] * t * (k - 1) + 2) * 0.5 + np.sin(p[:, 0] * t * (k - 2) - p[:, 1] * t * k) * 0.5


n = 74000
p = np.stack([r.uniform(-M / 2, M / 2, n), r.uniform(-M / 2, M / 2, n), np.zeros(n)], 1)
f = folt(p, 3)
f2 = folt(p, 5)
irany = f * 2.5 + r.uniform(0, 6.28, n)
ir = np.stack([np.cos(irany) * 1.05, np.sin(irany) * 1.05, np.ones(n)], 1) + r.normal(0, 0.2, (n, 3))
h = (0.052 + 0.016 * f2) * r.uniform(0.6, 1.35, n)
sz = r.uniform(0.0026, 0.0044, n)
le = r.uniform(0.3, 1.4, n)
kor = np.clip(0.42 + 0.22 * f + r.normal(0, 0.2, n), 0, 1)
tip = np.where(r.random(n) < 0.07 + 0.06 * (f < -0.4), 0.28, 0.0)
i, o = ism(p)
rng = g.r
g.r = np.random.default_rng(3)
g.szal(p[i] + o, ir[i], h[i], sz[i], le[i], kor[i], seg=5)
g.A[-1][:, 1] = np.repeat(tip[i], 10)
k = 420  # elszórt lóhere
c = np.stack([r.uniform(-M / 2, M / 2, k), r.uniform(-M / 2, M / 2, k), np.zeros(k)], 1)
c[:, 2] = r.uniform(0.03, 0.06, k)
kr = r.uniform(0.3, 0.9, k)
a0 = r.uniform(0, 2, k)
nr = np.array([0, 0, 1.0]) + r.normal(0, 0.2, (k, 3))
i, o = ism(c)
for j in range(3):
    f = a0 + j * 2.094
    v = np.stack([np.cos(f), np.sin(f), np.zeros(k)], 1)
    g.levelek('bokor', c[i] + o, v[i], nr[i], np.full(len(i), 0.021), kr[i], 0.12)
g.kesz('gyep', fuanyag())
a = Anyag('fold')
zaj = a.n('TexNoise', None, None, 40.0, 4.0, 0.7)
halo('fold', [[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]], [[0, 1, 2], [0, 2, 3]], anyag=a.szin(a.kever(zaj, (0.035, 0.035, 0.014), (0.075, 0.075, 0.03))))
R = kep(f'{sys.argv[1]}/gyep', 2048, 2048, (0, 0, 0), M, 'Z', 12, 0.09, True)
np.savez_compressed(f'{sys.argv[1]}/gyep.npz', c=felez(R['c']), n=felez(R['n']), ao=felez(R['ao'][..., None]), z=felez(100 - R['z'][..., None]))
print('gyep kész', R['c'].mean((0, 1)), R['ao'].mean())
