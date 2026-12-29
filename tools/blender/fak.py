"""Fák növesztése (térgyarmatosító elágazás) és a távoli képek elkészítése Blenderben.
Használat: python fak.py LEVELMAPPA KEREGMAPPA KIMENET  → KIMENET/noveny-szin.png, noveny-normal.png, fakep-szin.png, fakep-normal.png, fak.npz"""
import os
import sys
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image

RACS, MEZO = 4, 512
LEVEL = ['hars', 'juhar', 'koris', 'nyir', 'bokor', 'fenyo', 'tuja']
KEREG = {'tolgy': 7, 'fenyok': 8, 'nyirk': 9, 'platan': 10}
FUVEK = {'fugyep': 12, 'fumagas': 13, 'fulohere': 14, 'fuvirag': 15}
# a sorrend a játék SPECIES tömbjéé (treegen.js). c: a korona közepe, r: sugarai, tr: törzs, vill: első elágazás, db: vonzópontok, lap: lombágak száma, m: egy lombág hossza
FAJOK = [
    dict(n='hárs', size=10.6, lev=0, ker=7, c=6.1, r=(3.35, 3.45), tr=0.27, vill=2.3, db=900, lap=560, m=(1.35, 1.9), le=0.35, mag=11),
    dict(n='lucfenyő', size=11.4, lev=5, ker=8, fenyo=True, h=10.9, w=2.7, tr=0.2, mag=5),
    dict(n='jegenyenyár', size=17.4, lev=3, ker=7, c=8.8, r=(1.4, 7.4), tr=0.32, vill=1.2, db=1000, lap=620, m=(1.3, 1.8), le=-0.5, allo=1, mag=23),
    dict(n='kőris', size=10.4, lev=2, ker=7, c=6.1, r=(2.55, 3.35), tr=0.19, vill=2.6, db=700, lap=420, m=(1.35, 1.85), le=0.15, mag=37),
    dict(n='nyír', size=11, lev=3, ker=9, c=6.5, r=(2.0, 3.6), tr=0.13, vill=2.1, db=700, lap=460, m=(1.2, 1.75), le=0.95, mag=41),
    dict(n='bokor', size=3.7, lev=4, ker=7, c=0.85, r=(1.1, 0.75), tr=0.035, vill=0.05, db=300, lap=210, m=(0.75, 1.05), le=0.1, tovek=6, lep=0.14, mag=53),
    dict(n='platán', size=15, lev=1, ker=10, c=7.7, r=(5.6, 5.1), tr=0.46, vill=2.4, db=1500, lap=900, m=(1.7, 2.35), le=0.35, mag=77),
    dict(n='tuja', size=4.2, lev=6, ker=8, tuja=True, h=4.0, w=0.62, tr=0.05, mag=91),
]


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Fa:
    def __init__(self, f):
        self.f, self.r = f, np.random.default_rng(f['mag'])
        self.P, self.N, self.U, self.K, self.C, self.F, self.k = [], [], [], [], [], [], 0
        self.L = []  # lombágak: tő, irány, szín felé néző normál, méret

    def tesz(self, P, N, U, K, C, F):
        self.P.append(P), self.N.append(N), self.U.append(U), self.K.append(np.full(len(P), K)), self.C.append(C), self.F.append(np.asarray(F) + self.k)
        self.k += len(P)

    def cso(self, p, R, old, ker, arny, borda=0.0):
        p, R = np.asarray(p, float), np.asarray(R, float)
        R = np.broadcast_to(R, len(p))
        # a kéregminta tükrözési pontjain is legyen gyűrű, különben ott összenyomódna
        h = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        el = self.r.random()
        h2 = np.concatenate([h, [q for q in (np.arange(1, h[-1] / 2.4 + 2) - el) * 2.4 if 0.02 < q < h[-1] - 0.02]])
        h2 = np.unique(np.round(h2, 4)) if R[0] > 0.05 else h
        borda, arny = (np.interp(h2, h, np.broadcast_to(q, len(p))) for q in (borda, arny))
        p, R = np.stack([np.interp(h2, h, p[:, k]) for k in range(3)], 1), np.interp(h2, h, R)
        n = len(p)
        t = norm(np.gradient(p, axis=0))
        u = np.array([1.0, 0, 0]) - t * t[:, :1]
        u = norm(u)
        w = np.cross(t, u)
        f = np.arange(old + 1) / old * 2 * np.pi
        C, S = np.cos(f)[None, :, None], np.sin(f)[None, :, None]
        d = u[:, None] * C + w[:, None] * S
        b = np.asarray(borda)
        q = 1 + (b[:, None] if b.ndim else b) * np.cos(f * 5 + 0.7)[None]
        P = p[:, None] + d * (R[:, None] * q)[..., None]
        hossz = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        v = hossz / 2.4 + el
        v = np.abs((v + 1) % 2 - 1)  # tükrözve ismétlődik, mert az atlaszmező nem csempézhető
        U = np.stack([np.broadcast_to(np.abs(np.arange(old + 1) / old * 2 - 1), (n, old + 1)), np.broadcast_to(v[:, None], (n, old + 1))], -1)
        a = np.broadcast_to(np.asarray(arny)[..., None] if np.ndim(arny) else arny, (n, old + 1))
        i, j = np.meshgrid(np.arange(n - 1), np.arange(old), indexing='ij')
        A = (i * (old + 1) + j).ravel()
        F = np.concatenate([np.stack([A, A + old + 1, A + old + 2], 1), np.stack([A, A + old + 2, A + 1], 1)])
        F = F[:, ::-1]
        self.tesz(P.reshape(-1, 3), d.reshape(-1, 3), U.reshape(-1, 2), ker, np.repeat(a.reshape(-1, 1), 3, 1), F)

    def lombagak(self, takaras=1.0):
        """Kétszer hajló lapok; az árnyalás a korona sűrűségéből számított takarás."""
        T, D, N, M = (np.array([q[i] for q in self.L]) for i in range(4))
        f, r = self.f, self.r
        n = len(T)
        D = norm(D)
        N = norm(N - D * (N * D).sum(1, keepdims=True))
        O = np.cross(D, N)
        lel = f.get('le', 0.2) * 0.35 + r.uniform(-0.05, 0.14, n)
        koz = T + D * (M * 0.5)[:, None]
        # takarás: hány másik lombág esik az egyes irányokba
        i = np.arange(40) + 0.5
        z = 1 - i / 20
        a = i * 2.39996
        ir = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
        suly = 0.35 + 0.65 * (z * 0.5 + 0.5)
        fel = np.zeros(n)
        sg = M.mean() * 0.42
        for q, s in zip(ir, suly):
            d = koz[None] - koz[:, None]
            h = d @ q
            t2 = (d * d).sum(2) - h * h
            db = ((h > 0.25) & (t2 < sg * sg)).sum(1)
            fel += s * np.exp(-db * 0.5 * takaras)
        fel /= suly.sum()
        fel = fel / np.percentile(fel, 92)
        ar = np.clip(0.34 + 0.72 * fel ** 0.8, 0.3, 1.1) * r.uniform(0.9, 1.1, n)
        mel = np.clip(fel, 0, 1)
        kozep = np.array([0, 0, f.get('c', f.get('h', 1) * 0.4)])
        sug = np.array([f['r'][0], f['r'][0], f['r'][1]]) if 'r' in f else np.array([f['w'], f['w'], f['h'] * 0.6])
        y = np.array([0.0, 0.52, 1.0])
        P, V, U, C = [], [], [], []
        for k, t in enumerate(y):
            b = T + D * ((t * 0.97 - 0.03) * M)[:, None] - N * (lel * t * t * M)[:, None] * 0.6 - np.array([0, 0, 1.0]) * (np.maximum(lel, 0) * t * t * M * 0.5)[:, None]
            nn = norm(N + D * (lel * t * 1.3)[:, None])
            for o in (-0.5, 0.5):
                p = b + O * (o * M)[:, None] - N * (0.1 * M)[:, None]
                P.append(p)
                ki = norm((p - kozep) / sug)
                V.append(norm(ki * 0.75 + nn * np.where((nn * ki).sum(1, keepdims=True) < 0, -0.45, 0.45) + np.array([0, 0, 0.28])))
                U.append(np.broadcast_to([o + 0.5, t], (n, 2)))
                m = (ar * (0.86 + 0.22 * t))[:, None]
                C.append(m * np.stack([0.93 + 0.15 * mel, np.ones(n), 1.02 - 0.12 * mel], 1) * r.uniform(0.95, 1.05, (n, 1)))
        P, V, U, C = (np.stack(q, 1).reshape(n * 6, -1) for q in (P, V, U, C))
        e = (np.arange(n) * 6)[:, None, None]
        F = (np.array([[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]])[None] + e).reshape(-1, 3)
        self.tesz(P, V, U, f['lev'], C, F)


def lombos(fa):
    f, r = fa.f, fa.r
    rh, rv, cz = f['r'][0], f['r'][1], f['c']
    # vonzópontok a koronában: kívül sűrűbben, hullámos felszínnel, néhány réssel
    n = f['db'] * 3
    d = norm(r.normal(size=(n, 3)))
    q = r.random(n) ** (1 / 2.6)
    hul = 1 + 0.13 * np.sin(d[:, 0] * 5 + f['mag']) * np.cos(d[:, 1] * 4 + 1.7) + 0.1 * np.sin(d[:, 2] * 6 + d[:, 0] * 3)
    A = d * q[:, None] * hul[:, None] * [rh, rh, rv]
    if f.get('allo'):
        t = A[:, 2] / rv
        A[:, :2] *= np.where(t > 0, 1 - 0.7 * t ** 2, 1 - 0.35 * t ** 2)[:, None]
    else:
        A[:, 2] = np.where(A[:, 2] < 0, A[:, 2] * 0.82, A[:, 2])
    A[:, 2] += cz
    res = norm(r.normal(size=(7, 3))) * [rh, rh, rv] * 0.95 + [0, 0, cz]
    A = A[(np.linalg.norm(A[:, None] - res[None], axis=2) > rh * 0.2).all(1) & (A[:, 2] > 0.12)][:f['db']]
    lep = f.get('lep', 0.3)
    P, SZ = [], []
    for k in range(f.get('tovek', 1)):
        t = f.get('tovek', 1) > 1
        a = k * 2.4 + r.uniform(0, 0.5)
        P.append(np.array([np.cos(a), np.sin(a), 0]) * (0.16 if t else 0) + [0, 0, 0])
        SZ.append(-1)
        z = 0.0
        haj = r.uniform(-0.04, 0.04, 2)
        while z < f['vill']:
            z += lep
            P.append(P[-1] + np.array([haj[0] + 0.02 * np.sin(z * 2), haj[1] + 0.02 * np.cos(z * 1.7), 1]) * lep)
            SZ.append(len(P) - 2)
    if f.get('tovek', 1) == 1:  # a vezérhajtás végigmegy a koronán
        while P[-1][2] < cz + rv * (0.75 if f.get('allo') else 0.12):
            P.append(P[-1] + norm(np.array([r.normal(0, 0.1), r.normal(0, 0.1), 1.0])) * lep)
            SZ.append(len(P) - 2)
    P = list(map(np.asarray, P))
    el = np.ones(len(A), bool)
    be, ki = lep * 12, lep * 1.75
    for _ in range(140):
        if not el.any():
            break
        X = np.array(P)
        t, j = cKDTree(X).query(A[el])
        if (t > be).all():
            be *= 1.5
            continue
        ok = t < be
        v = norm(A[el][ok] - X[j[ok]])
        G = np.zeros_like(X)
        np.add.at(G, j[ok], v)
        cs = np.unique(j[ok])
        uj = X[cs] + norm(norm(G[cs]) + np.array([0, 0, 0.45 if f.get('allo') else 0.12]) + r.normal(0, 0.13, (len(cs), 3))) * lep
        tav, _ = cKDTree(X).query(uj)
        jo = tav > lep * 0.35
        w = np.flatnonzero(el)[ok]
        for q in np.flatnonzero(~jo):  # ha az átlagos irány foglalt, a legközelebbi ponthoz indul
            m = np.flatnonzero(j[ok] == cs[q])
            m = m[np.argmin(t[ok][m])]
            uj[q] = X[cs[q]] + v[m] * lep
            jo[q] = cKDTree(X).query(uj[q])[0] > lep * 0.35
            if not jo[q]:
                el[w[m]] = False
        for c, u in zip(cs[jo], uj[jo]):
            P.append(u)
            SZ.append(c)
        t2, _ = cKDTree(np.array(P)).query(A)
        el &= t2 > ki
    X, SZ = np.array(P), np.array(SZ)
    n = len(X)
    gy = [[] for _ in range(n)]
    for i in range(n):
        if SZ[i] >= 0:
            gy[SZ[i]].append(i)
    R = np.zeros(n)
    for i in range(n - 1, -1, -1):
        R[i] = 0.011 ** 2.25 if not gy[i] else R[gy[i]].sum()
    # a szülő sorszáma mindig kisebb, ezért egy menet elég
    R = R ** (1 / 2.25)
    R = 0.009 + (R - R.min()) * (f['tr'] - 0.009) / np.ptp(R)
    # ágak láncokban: mindig a vastagabb folytatás
    hat = 0.03 if f['size'] > 5 else 0.008
    tov = [max(q, key=lambda i: R[i]) if q else -1 for q in gy]
    arny = lambda x: np.clip(0.95 - 0.5 * np.exp(-(((x - [0, 0, cz]) / [rh, rh, rv]) ** 2).sum(-1) * 1.5), 0.42, 1)
    for i in range(n):
        if SZ[i] >= 0 and tov[SZ[i]] == i:
            continue
        l = [i] if SZ[i] < 0 else [SZ[i], i]
        while tov[l[-1]] >= 0:
            l.append(tov[l[-1]])
        l = [q for q in l if R[q] > hat or q == l[0]]
        if len(l) < 2:
            continue
        p, rr = X[l].copy(), R[l].copy()
        if SZ[i] >= 0:
            rr[0] = min(rr[0], rr[1] * 1.25)
        if len(l) > 4:  # simítás és ritkítás
            p[1:-1] = (p[:-2] + p[1:-1] * 2 + p[2:]) / 4
            m = [0] + [k for k in range(1, len(l) - 1) if k % (3 if rr[k] < 0.06 else 2) == 0] + [len(l) - 1]
            p, rr = p[m], rr[m]
        old = 12 if rr[0] > 0.1 else 6 if rr[0] > 0.06 else 4 if rr[0] > 0.04 else 3
        bor = 0.0
        if SZ[i] < 0 and f.get('tovek', 1) == 1:  # gyökérnyak
            rr = np.concatenate([[rr[0] * 1.75], [rr[0] * 1.5], [rr[0] * 1.27], [rr[0] * 1.13], [rr[0] * 1.04], rr[1:][p[1:, 2] > 0.8]])
            p = np.concatenate([[p[0] - [0, 0, 0.7]], [p[0]], [p[0] + [0, 0, 0.12]], [p[0] + [0, 0, 0.3]], [p[0] + [0, 0, 0.62]], p[1:][p[1:, 2] > 0.8]])
            z = p[:, 2]
            bor = np.clip(0.15 - z * 0.1, 0.012, 0.15)
        fa.cso(p, rr, old, f['ker'], arny(p), bor)
    # lombágak a vékony ágakon és a végükön
    d = norm(X - X[np.maximum(SZ, 0)])
    vek = np.array([i for i in range(n) if R[i] < (0.028 if f['size'] > 5 else 0.016) and SZ[i] >= 0 and X[i][2] > (f['vill'] * 0.85 if f['size'] > 5 else 0.15)])
    veg = np.array([len(gy[i]) == 0 for i in vek])
    s = np.where(veg, 3.2, 1.0)
    db = min(f['lap'], len(vek) * 3)
    v = r.choice(vek, db, p=s / s.sum(), replace=db > len(vek))
    ki = norm((X[v] - [0, 0, cz]) / [rh, rh, rv])
    D = norm(d[v] * 0.7 + ki * (0.3 if f.get('allo') else 0.75) + r.normal(0, 0.42, (db, 3)) + np.array([0, 0, -f['le'] * 0.75 + 0.1]))
    N = norm(ki * 0.75 + np.array([0, 0, 0.75]) + r.normal(0, 0.5, (db, 3)))
    M = r.uniform(*f['m'], db) * np.where(X[v][:, 2] > cz + rv * 0.75, 0.82, 1)
    fa.L = list(zip(X[v] - D * M[:, None] * 0.12, D, N, M))
    fa.lombagak(0.8)
    return n


def fenyo(fa):
    f, r = fa.f, fa.r
    h, w = f['h'], f['w']
    z = np.array([-0.6, 0, 0.3, h * 0.25, h * 0.5, h * 0.75, h - 0.3])
    fa.cso(np.stack([0.03 * np.sin(z), 0.03 * np.cos(z * 0.8), z], 1), f['tr'] * np.array([1.7, 1.4, 1.1, 0.85, 0.6, 0.35, 0.08]), 9, f['ker'], 0.6, np.array([0.1, 0.08, 0.03, 0, 0, 0, 0]))
    y, k = 0.95, 0
    while y < h - 0.35:
        t = (y - 0.95) / (h - 0.95)
        su = (w * (1 - t) ** 0.85 + 0.16) * (0.75 + 0.25 * min(1, t * 9))
        n = int(round(9 * (1 - t) + 4))
        o = r.uniform(0, 6.28)
        for i in range(n):
            a = o + i / n * 2 * np.pi + r.normal(0, 0.12)
            l = su * r.uniform(0.82, 1.12)
            em = -0.32 * (1 - t) + 0.75 * t ** 2 + r.normal(0, 0.05)
            d = np.array([np.cos(a), np.sin(a), em])
            e = np.array([-np.sin(a), np.cos(a), 0])
            b = np.array([0, 0, y + r.uniform(-0.1, 0.1)])
            if l > 1.0:
                q = np.linspace(0, 1, 3)[:, None]
                fa.cso(b + d * q * l * 0.75 - np.array([0, 0, 0.12]) * l * q * q, 0.03 * (1.1 - t) * (1 - 0.75 * q[:, 0]) + 0.004, 3, f['ker'], 0.42)
            m = min(1.5, max(0.42 + 0.35 * (1 - t), l * 0.78))
            for u in np.arange(max(0.06, l - m * 0.98), -0.01, -m * 0.6) if l > m else [0.0]:
                for tw in (0.8, -0.8):
                    fa.L.append((b + d * u + [0, 0, -0.12 * l * (u / l) ** 2], d + e * tw * 0.35 + [0, 0, -0.1], np.array([0, 0, 1.0]) + e * tw * 1.15 + r.normal(0, 0.15, 3), m * r.uniform(0.9, 1.12) * (1.12 if t < 0.8 else 1)))
        y += 0.46 * (1 - 0.4 * t)
        k += 1
    for a in range(3):
        fa.L.append((np.array([0, 0, h - 0.95]), np.array([0, 0, 1.0]), np.array([np.cos(a * 1.05), np.sin(a * 1.05), 0]), 0.85))
    fa.lombagak(0.55)


def tuja(fa):
    f, r = fa.f, fa.r
    h, w = f['h'], f['w']
    fa.cso(np.array([[0, 0, -0.4], [0, 0, 0.4], [0, 0, h * 0.7]]), np.array([0.07, 0.06, 0.02]), 6, f['ker'], 0.5)
    for i in range(190):
        t = (i + 0.5) / 190
        z = 0.03 + (h - 0.75) * t
        a = i * 2.39996 + r.normal(0, 0.2)
        su = w * (1 - (z / (h - 0.55)) ** 2.6) * min(1, 0.72 + z * 0.8) * r.uniform(0.62, 0.86)
        d = np.array([np.cos(a), np.sin(a), 0])
        e = np.array([-np.sin(a), np.cos(a), 0])
        fa.L.append((d * su * 0.62 + [0, 0, z - 0.1], d * 0.3 + [0, 0, 1.0], d * r.uniform(0.3, 1) + e * r.normal(0, 0.8), r.uniform(0.62, 0.85) * (1 - 0.3 * t ** 4)))
    fa.lombagak(0.35)


def atlasz(lev, ker, ki):
    from kozos import srgb, terit
    C, N = np.zeros((RACS * MEZO, RACS * MEZO, 4), np.float32), np.zeros((RACS * MEZO, RACS * MEZO, 3), np.float32)
    N[:] = (0.5, 0.5, 1)
    for nev, k in [*((q, i) for i, q in enumerate(LEVEL)), *FUVEK.items(), *KEREG.items()]:
        x, y = k % RACS * MEZO, k // RACS * MEZO
        if nev in KEREG:
            q = np.load(f'{ker}/{nev}.npz')
            c, a, n = q['c'], np.ones((MEZO, MEZO)), q['n']
        else:
            q = np.load(f'{lev}/{nev}.npz')
            a = q['a']
            c, n = srgb(terit(q['c'], a)), terit(q['n'], a)
        C[y:y + MEZO, x:x + MEZO] = np.dstack([c, a])
        N[y:y + MEZO, x:x + MEZO] = np.clip(n * 0.5 + 0.5, 0, 1)
    Image.fromarray((C * 255 + 0.5).clip(0, 255).astype('uint8')).save(f'{ki}/noveny-szin.png')
    Image.fromarray((N * 255 + 0.5).clip(0, 255).astype('uint8')).save(f'{ki}/noveny-normal.png')


def kepek(fak, ki, melyik=()):
    """Távoli képek: ugyanaz a fa, ugyanazzal a mintával, két oldalról; szín és normál."""
    import bpy
    from kozos import tiszta, halo, srgb, terit, felez
    for fi, (f, P, V, U, K, S, F) in enumerate(fak):
        if melyik and fi not in melyik:
            continue
        for nz in range(2):
            er = []
            for mod in ('szin', 'normal'):
                s = tiszta()
                a = nz * np.pi / 2
                f2 = np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]])
                P2, V2 = P @ f2.T, V @ f2.T
                ad = np.concatenate([S / 1.5, np.ones((len(S), 1))], 1) if mod == 'szin' else np.concatenate([V2 * 0.5 + 0.5, np.ones((len(S), 1))], 1)
                uv = np.stack([(K % RACS + U[:, 0].clip(0.012, 0.988)) / RACS, 1 - (K // RACS + 1 - U[:, 1].clip(0.012, 0.988)) / RACS], 1)
                m = bpy.data.materials.new('m')
                m.use_nodes = True
                t = m.node_tree
                t.nodes.clear()
                n = lambda q: t.nodes.new('ShaderNode' + q)
                o, e, tr, mx, im, at, uvn = n('OutputMaterial'), n('Emission'), n('BsdfTransparent'), n('MixShader'), n('TexImage'), n('Attribute'), n('Attribute')
                im.image = bpy.data.images.load(f'{ki}/noveny-szin.png')
                im.image.colorspace_settings.name = 'sRGB'
                at.attribute_name, uvn.attribute_name = 'adat', 'uvk'
                t.links.new(uvn.outputs[1], im.inputs[0])
                gt = n('Math')
                gt.operation = 'GREATER_THAN'
                gt.inputs[1].default_value = 0.42
                t.links.new(im.outputs[1], gt.inputs[0])
                t.links.new(gt.outputs[0], mx.inputs[0]), t.links.new(tr.outputs[0], mx.inputs[1]), t.links.new(e.outputs[0], mx.inputs[2]), t.links.new(mx.outputs[0], o.inputs[0])
                if mod == 'szin':
                    q = n('Mix')
                    q.data_type, q.blend_type = 'RGBA', 'MULTIPLY'
                    q.inputs[0].default_value = 1
                    t.links.new(im.outputs[0], q.inputs[6]), t.links.new(at.outputs[0], q.inputs[7]), t.links.new(q.outputs[2], e.inputs[0])
                    e.inputs[1].default_value = 1.5
                else:
                    t.links.new(at.outputs[0], e.inputs[0])
                halo('fa', P2, F, uv, ad, True, m)
                cd = bpy.data.cameras.new('k')
                cd.type, cd.ortho_scale, cd.clip_end = 'ORTHO', f['size'], 500
                co = bpy.data.objects.new('k', cd)
                s.collection.objects.link(co)
                s.camera = co
                co.location, co.rotation_euler = (0, -100, f['size'] / 2 - 0.3), (np.pi / 2, 0, 0)
                s.render.resolution_x = s.render.resolution_y = MEZO * 2
                s.cycles.samples, s.cycles.use_denoising, s.cycles.transparent_max_bounces, s.cycles.max_bounces = 12, False, 64, 0
                s.render.image_settings.file_format, s.render.image_settings.color_depth = 'OPEN_EXR', '16'
                s.render.image_settings.color_mode = 'RGBA'
                s.render.filepath = f'{ki}/t{fi}.exr'
                bpy.ops.render.render(write_still=True)
                import OpenEXR
                with OpenEXR.File(f'{ki}/t{fi}.exr', separate_channels=True) as fl:
                    ch = fl.parts[0].channels
                    er.append(np.dstack([ch[q].pixels.astype(np.float32) for q in 'RGBA']))
            A = felez(er[0][..., 3])
            W = np.maximum(A, 1e-3)[..., None]
            c = felez(er[0][..., :3]) / W
            nn = felez(er[1][..., :3]) / W * 2 - 1
            nn = np.dstack([nn[..., 0], nn[..., 2], -nn[..., 1]])  # x jobbra, y fel, z a néző felé
            k = fi + nz * 8
            np.savez_compressed(f'{ki}/kep{k}.npz', c=np.dstack([srgb(terit(c, A)), A]), n=np.clip(terit(nn, A) * 0.5 + 0.5, 0, 1))
        print(f['n'], 'távoli kép kész', flush=True)


def osszerak(ki):
    C, N = np.zeros((RACS * MEZO, RACS * MEZO, 4), np.float32), np.zeros((RACS * MEZO, RACS * MEZO, 3), np.float32)
    for k in range(16):
        q = np.load(f'{ki}/kep{k}.npz')
        x, y = k % RACS * MEZO, k // RACS * MEZO
        C[y:y + MEZO, x:x + MEZO], N[y:y + MEZO, x:x + MEZO] = q['c'], q['n']
    Image.fromarray((C * 255 + 0.5).clip(0, 255).astype('uint8')).save(f'{ki}/fakep-szin.png')
    Image.fromarray((N * 255 + 0.5).clip(0, 255).astype('uint8')).save(f'{ki}/fakep-normal.png')


if __name__ == '__main__':
    lev, ker, ki = sys.argv[1:4]
    os.makedirs(ki, exist_ok=True)
    if '--ossze' in sys.argv:
        osszerak(ki)
        sys.exit()
    resz = [int(q) for q in sys.argv[4:] if q.isdigit()]  # csak ezeknek a fajoknak a távoli képe (párhuzamos futtatáshoz)
    if not resz:
        atlasz(lev, ker, ki)
    fak = []
    for f in FAJOK:
        fa = Fa(f)
        fenyo(fa) if f.get('fenyo') else tuja(fa) if f.get('tuja') else lombos(fa)
        q = [np.concatenate(v) for v in (fa.P, fa.N, fa.U, fa.K, fa.C, fa.F)]
        fak.append((f, *q))
        if not resz:
            P = q[0]
            print(f['n'], 'pont', len(P), 'háromszög', len(q[5]), 'lombág', len(fa.L), 'magasság', round(P[:, 2].max(), 1), 'szélesség', round(np.ptp(P[:, 0]), 1), 'kép', f['size'], flush=True)
    if resz:
        kepek(fak, ki, resz)
    else:
        np.savez_compressed(f'{ki}/fak.npz', **{f'{k}{i}': v for i, q in enumerate(fak) for k, v in zip('PNUKCF', q[1:])})
