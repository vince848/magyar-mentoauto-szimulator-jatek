"""Levélágak, fűcsomók és kéreg nélküli növényképek modellezése Blenderben.
Használat: python levelek.py KIMENET [név …]   → KIMENET/név.npz (512×512: c szín, a alfa, n normál, ao takarás)"""
import os
import sys
import numpy as np
from kozos import tiszta, halo, Anyag, kep, srgb, felez

TAU = 2 * np.pi


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ───── levélformák: r(θ) körvonal a levél közepétől, θ = 0 a hegy iránya ─────
def alak(faj, n=40):
    t = np.linspace(-np.pi, np.pi, n, endpoint=False)
    a = np.abs(t)
    if faj == 'hars':  # szív alakú, fűrészes
        r = 0.46 + 0.1 * np.cos(t) + 0.2 * np.exp(-(a / 0.28) ** 2) + 0.05 * np.exp(-((a - 2.5) / 0.35) ** 2) - 0.16 * np.exp(-((a - np.pi) / 0.25) ** 2) + 0.012 * np.cos(t * 20)
        asp = 0.94
    elif faj == 'juhar':  # öt karéj
        r = 0.42 + 0.0 * t
        for c, h, w in ((0, 0.36, 0.3), (1.02, 0.3, 0.3), (2.0, 0.14, 0.3)):
            r = r + h * np.exp(-((a - c) / w) ** 2) * (1 + 0.12 * np.cos(9 * (a - c)))
        r = r - 0.14 * np.exp(-((a - np.pi) / 0.3) ** 2)
        asp = 1.0
    elif faj == 'nyir':  # háromszögletű, hegyes
        r = 0.36 + 0.34 * np.exp(-(a / 0.34) ** 2) + 0.1 * np.exp(-((a - 2.1) / 0.5) ** 2) + 0.02 * np.cos(t * 17)
        asp = 0.86
    elif faj == 'levelke':  # hosszúkás lándzsa
        x, y = np.cos(t), np.sin(t) * 0.36 * (1 - 0.25 * np.cos(t))
        return np.stack([y, x * 0.5], 1)
    elif faj == 'bokor':
        x, y = np.cos(t), np.sin(t) * 0.55 * (1 - 0.18 * np.cos(t))
        return np.stack([y, x * 0.5], 1)
    return np.stack([np.sin(t) * r * asp, np.cos(t) * r], 1) * 0.92


class Gyujto:
    def __init__(self, mag):
        self.r = np.random.default_rng(mag)
        self.P, self.F, self.U, self.A, self.k = [], [], [], [], 0

    def tesz(self, P, F, U, A):
        self.P.append(P)
        self.F.append(F + self.k)
        self.U.append(U)
        self.A.append(A)
        self.k += len(P)

    def levelek(self, faj, hely, ir, nor, mer, kor, hajl=0.22):
        """Egyszerre sok levél. hely: levélnyél vége, ir: a hegy felé, nor: a színe felé, kor: 0–1 véletlen árnyalat."""
        O = alak(faj)
        n, m = len(hely), len(O)
        gy = np.array([0.0, 0.5, 1.0])
        L = np.concatenate([[[0, 0]], *[O * g for g in gy[1:]]])  # közép + két gyűrű
        i = np.arange(m)
        j = (i + 1) % m
        F = np.concatenate([np.stack([np.zeros(m, int), 1 + i, 1 + j], 1), np.stack([1 + i, 1 + m + i, 1 + m + j], 1), np.stack([1 + i, 1 + m + j, 1 + j], 1)])
        x, y = L[:, 0], L[:, 1]
        ir = norm(ir)
        nor = norm(nor - ir * (nor * ir).sum(1, keepdims=True))
        ol = np.cross(ir, nor)
        h = self.r.uniform(0.4, 1.5, n)[:, None] * hajl
        cs = self.r.uniform(-0.25, 0.25, n)[:, None]
        z = (np.abs(x) * 0.55 - x * x * 0.4)[None] * h * 1.6 - ((y + 0.5) ** 2)[None] * h * 0.8 + (x * y)[None] * cs + 0.03 * np.sin(y * 21 + 3)[None] * h * np.abs(x)[None] * 6
        mer = np.broadcast_to(mer, n)[:, None]
        P = hely[:, None] + (ol[:, None] * x[None, :, None] + ir[:, None] * (y + 0.5)[None, :, None] + nor[:, None] * z[..., None]) * mer[..., None]
        k = len(L)
        self.tesz(P.reshape(-1, 3), (F[None] + (np.arange(n) * k)[:, None, None]).reshape(-1, 3), np.tile(L, (n, 1)), np.repeat(np.stack([kor, np.full(n, 0.0), self.r.random(n), np.ones(n)], 1), k, 0))

    def ag(self, pont, sug, old=5):
        """Gally a pontok mentén."""
        p = np.asarray(pont, float)
        n = len(p)
        t = norm(np.gradient(p, axis=0))
        u = norm(np.cross(t, np.where(np.abs(t[:, 2:]) > 0.9, [[1.0, 0, 0]], [[0, 0, 1.0]])))
        w = np.cross(t, u)
        f = np.arange(old) / old * TAU
        P = (p[:, None] + (u[:, None] * np.cos(f)[None, :, None] + w[:, None] * np.sin(f)[None, :, None]) * np.asarray(sug)[:, None, None]).reshape(-1, 3)
        F = [[i * old + k, i * old + (k + 1) % old, (i + 1) * old + (k + 1) % old] for i in range(n - 1) for k in range(old)] + [[i * old + k, (i + 1) * old + (k + 1) % old, (i + 1) * old + k] for i in range(n - 1) for k in range(old)]
        self.tesz(P, np.array(F), np.zeros((len(P), 2)), np.tile([0.5, 1.0, self.r.random(), 1], (len(P), 1)))

    def szal(self, t0, ir, hossz, szel, lehaj, kor, tip=0.0, seg=6):
        """Sok fűszál vagy tű egyszerre: szalag, a hegye felé keskenyedik és lehajlik."""
        n = len(t0)
        s = np.linspace(0, 1, seg)
        ir = norm(ir)
        ol = norm(np.cross(ir, self.r.normal(size=(n, 3)) * 0.35 + np.array([0, -1.0, 0])))
        P = t0[:, None] + ir[:, None] * (s[None, :, None] * hossz[:, None, None])
        vz = ir * np.array([1, 1, 0])
        P = P + norm(vz + 1e-6)[:, None] * ((s[None] ** 2) * lehaj[:, None] * hossz[:, None])[..., None] - np.array([0, 0, 1.0]) * ((s[None] ** 2.4) * lehaj[:, None] * hossz[:, None] * 0.55)[..., None]
        w = (np.minimum(1, 0.55 + s * 2) * (1 - s ** 2.2))[None] * szel[:, None]
        Q = np.stack([P - ol[:, None] * w[..., None], P + ol[:, None] * w[..., None]], 2).reshape(n * seg * 2, 3)
        i = np.arange(seg - 1)
        F = np.concatenate([np.stack([i * 2, i * 2 + 1, i * 2 + 3], 1), np.stack([i * 2, i * 2 + 3, i * 2 + 2], 1)])
        U = np.stack([np.tile([-0.5, 0.5], seg), np.repeat(s - 0.5, 2)], 1)
        self.tesz(Q, (F[None] + (np.arange(n) * seg * 2)[:, None, None]).reshape(-1, 3), np.tile(U, (n, 1)), np.repeat(np.stack([kor, np.full(n, tip), self.r.random(n), np.ones(n)], 1), seg * 2, 0))

    def kesz(self, nev, anyag):
        return halo(nev, np.concatenate(self.P), np.concatenate(self.F), np.concatenate(self.U), np.concatenate(self.A), True, anyag)


def levelanyag(sotet, vilagos, sarga, gally=(0.09, 0.062, 0.042), er=0.35, oldaler=9.0):
    """Levél: erezet, foltos zöld, levelenként más árnyalat, helyenként sárguló szél."""
    a = Anyag('level')
    k, fa, v = a.adat()
    q = a.t.nodes.new('ShaderNodeAttribute')
    q.attribute_name = 'uvk'
    x = a.t.nodes.new('ShaderNodeSeparateXYZ')
    a.t.links.new(q.outputs[1], x.inputs[0])
    X, Y = a.mat('ABSOLUTE', x.outputs[0]), x.outputs[1]
    zaj = a.n('TexNoise', None, None, 7.0, 3.0, 0.6)
    alap = a.kever(a.mat('ADD', a.mat('MULTIPLY', k, 0.75), a.mat('MULTIPLY', a.mat('SUBTRACT', zaj, 0.5), 0.9)), sotet, vilagos)
    fo = a.mat('SUBTRACT', 1.0, a.mat('SMOOTH_MIN', a.mat('MULTIPLY', X, 45.0), 1.0, 0.2))
    old = a.mat('POWER', a.mat('ABSOLUTE', a.mat('SINE', a.mat('MULTIPLY', a.mat('SUBTRACT', Y, a.mat('MULTIPLY', X, 0.75)), oldaler * np.pi))), 10.0)
    erez = a.mat('MULTIPLY', a.mat('MAXIMUM', fo, a.mat('MULTIPLY', old, 0.0 if oldaler == 0 else 0.55)), er, )
    c = a.kever(erez, alap, tuple(min(1, q * 1.5 + 0.04) for q in vilagos))
    c = a.kever(a.mat('MULTIPLY', a.mat('GREATER_THAN', v, 0.975), 0.6), c, sarga)
    c = a.kever(fa, c, gally)
    return a.szin(c)


def lombag(g, faj, mer, hajt, suruseg, lel=0.0, kez=(0, -0.72), hossz=1.42, osszetett=0, kinyil=1.0):
    """Leveles ág: főgally, váltakozó oldalhajtások, rajtuk levelek; a kép síkja XY, a levelek színe +Z felé néz."""
    r = g.r
    s = np.linspace(0, 1, 9)
    iv = r.uniform(-0.12, 0.12)
    fo = np.stack([kez[0] + iv * np.sin(s * np.pi) * 0.6, kez[1] + s * hossz * 0.93, -0.08 * s ** 2 + 0.03 * np.sin(s * 7)], 1)
    g.ag(fo, 0.013 * (1 - 0.8 * s))
    H, I, N = [], [], []
    ut = [(fo, 1.0)]
    for i in range(hajt):
        t = 0.06 + 0.88 * (i + r.uniform(-0.2, 0.2)) / hajt
        o = 1 if i % 2 else -1
        b = np.array([np.interp(t, s, fo[:, q]) for q in range(3)])
        L = (0.66 * np.sin(np.pi * min(0.98, 0.16 + t * 0.78)) ** 0.8 + 0.06) * r.uniform(0.8, 1.12) * kinyil
        sz = r.uniform(0.75, 1.15) * (1 - 0.35 * t)
        q = np.linspace(0, 1, 7)
        z = r.uniform(-0.28, 0.3)
        p = b + np.stack([o * np.sin(sz) * L * q, np.cos(sz) * L * q + 0.12 * L * q * q, z * L * q - (0.1 + lel) * L * q * q], 1)
        g.ag(p, 0.0065 * (1 - 0.8 * q), 4)
        ut.append((p, L))
        for k2 in range(2 if L > 0.36 else 1):  # másodrendű hajtás
            t2, o2 = 0.35 + 0.3 * k2 + r.uniform(-0.08, 0.08), (1 if k2 % 2 else -1)
            b2 = np.array([np.interp(t2, q, p[:, e]) for e in range(3)])
            d = norm(p[-1] - p[0])
            v = norm(d * 0.7 + np.array([-d[1], d[0], 0]) * o2 * 0.75 + [0, 0, r.uniform(-0.25, 0.25)])
            p2 = b2 + v * (q[:, None] * L * 0.42) - np.array([0, 0, 1]) * (q[:, None] ** 2 * 0.08 * L)
            g.ag(p2, 0.0045 * (1 - 0.8 * q), 3)
            ut.append((p2, L * 0.42))
    for p, L in ut:
        n = max(3, int(L * suruseg))
        t = (np.arange(n) + r.uniform(0, 0.9, n)) / n
        t = np.where(np.arange(n) == n - 1, 1.0, t)
        q = np.linspace(0, 1, len(p))
        h = np.stack([np.interp(t, q, p[:, e]) for e in range(3)], 1)
        d = norm(np.gradient(p, axis=0))
        d = np.stack([np.interp(t, q, d[:, e]) for e in range(3)], 1)
        o = np.where(np.arange(n) % 2, 1, -1)[:, None]
        ol = np.stack([-d[:, 1], d[:, 0], np.zeros(n)], 1) * o
        v = norm(d * r.uniform(0.35, 0.9, (n, 1)) + ol * np.where(np.arange(n) == n - 1, 0, 1)[:, None] * r.uniform(0.5, 1.1, (n, 1)) + r.normal(0, 0.16, (n, 3)) - np.array([0, 0, 0.2 + lel]))
        H.append(h + v * mer * 0.25)
        I.append(v)
        N.append(norm(np.array([0, 0, 1.0]) + r.normal(0, 0.42, (n, 3))))
    H, I, N = map(np.concatenate, (H, I, N))
    n = len(H)
    kor = np.clip(0.5 + 0.35 * r.normal(size=n) * 0.7 + 0.35 * (H[:, 1] + 0.1), 0, 1)
    M = mer * r.uniform(0.72, 1.2, n)
    if not osszetett:
        g.levelek(faj, H, I, N, M, kor)
        return
    # szárnyasan összetett levél (kőris, akác): páros levélkék egy nyélen
    ol = norm(np.cross(I, N))
    for j in range(osszetett):
        t = (j + 0.6) / osszetett
        for o in (-1, 1):
            g.levelek(faj, H + I * (M * t * 3.0)[:, None] - np.array([0, 0, 1]) * (M * t * t * 0.7)[:, None], I * 0.55 + ol * o + r.normal(0, 0.1, (n, 3)), N + r.normal(0, 0.15, (n, 3)), M * (1 - 0.3 * abs(t - 0.45)), kor, 0.14)
    g.levelek(faj, H + I * (M * 3.0)[:, None] - np.array([0, 0, 1]) * (M * 0.7)[:, None], I, N, M, kor, 0.14)


def tuk(g, p, L, r0, sur, hossz, kor0):
    """Tűlevelek egy hajtás körül."""
    r = g.r
    n = int(L * sur)
    t = r.random(n)
    q = np.linspace(0, 1, len(p))
    h = np.stack([np.interp(t, q, p[:, e]) for e in range(3)], 1)
    d = norm(np.stack([np.interp(t, q, norm(np.gradient(p, axis=0))[:, e]) for e in range(3)], 1))
    v = norm(d * 0.75 + norm(r.normal(size=(n, 3)) * [1, 1, 0.7]) * 0.85)
    g.szal(h, v, hossz * r.uniform(0.7, 1.15, n), np.full(n, 0.0042), np.full(n, 0.02), np.clip(kor0 + 0.45 * (t - 0.5) + r.normal(0, 0.18, n), 0, 1), seg=3)


def fenyo(g):
    r = g.r
    s = np.linspace(0, 1, 9)
    fo = np.stack([0.03 * np.sin(s * 4), -0.74 + 1.42 * s, -0.12 * s ** 2], 1)
    g.ag(fo, 0.017 * (1 - 0.8 * s))
    tuk(g, fo, 1.42, 0, 700, 0.075, 0.5)
    for i in range(26):
        t = 0.05 + 0.9 * i / 26
        o = 1 if i % 2 else -1
        b = np.array([np.interp(t, s, fo[:, q]) for q in range(3)])
        L = (0.64 * (1 - t) ** 0.75 + 0.1) * r.uniform(0.85, 1.1) * min(1, 0.55 + t * 4)
        q = np.linspace(0, 1, 6)
        sz = r.uniform(0.8, 1.0)
        p = b + np.stack([o * np.sin(sz) * L * q, np.cos(sz) * L * q, -0.18 * L * q ** 2 + r.uniform(-0.08, 0.05) * q], 1)
        g.ag(p, 0.006 * (1 - 0.7 * q), 4)
        tuk(g, p, L, 0, 760, 0.066, 0.45)
        for k in range(int(L / 0.12)):
            t2, o2 = 0.25 + 0.7 * k / max(1, L / 0.12), (1 if k % 2 else -1)
            b2 = np.array([np.interp(t2, q, p[:, e]) for e in range(3)])
            d = norm(p[-1] - p[0])
            v = norm(d + np.array([-d[1], d[0], 0]) * o2 * 0.8)
            L2 = 0.42 * L * (1 - t2) + 0.07
            p2 = b2 + v * (q[:, None] * L2) - np.array([0, 0, 0.12]) * L2 * q[:, None] ** 2
            g.ag(p2, 0.003 * (1 - 0.6 * q), 3)
            tuk(g, p2, L2, 0, 800, 0.056, 0.7)


def tuja(g):
    """Pikkelyes, legyezőszerű hajtások: egyre kisebb elágazások lapos szalagokból."""
    r = g.r
    H, I, L, W, K = [], [], [], [], []

    def no(p, d, l, m, z):
        n = max(2, int(l / 0.045))
        for i in range(n):
            q = p + d * l * i / n
            H.append(q)
            I.append(d)
            L.append(l / n * 1.7)
            W.append(0.0085 * (1 + 0.5 * (m > 1)))
            K.append(0.35 + 0.2 * (3 - m) + r.normal(0, 0.12))
            if m and i > 0 or (m and n < 3):
                for o in (1, -1):
                    if m == 3 or (i + (o > 0)) % 2 == 0:
                        v = norm(d * 0.85 + np.array([-d[1], d[0], 0]) * o * 0.62 + [0, 0, r.uniform(-0.18, 0.18)])
                        no(q, v, l * (0.62 if m == 3 else 0.5) * (1 - 0.75 * i / n) + 0.035, m - 1, z)
    for i in range(20):
        t = i / 20
        x = r.uniform(-0.34, 0.34) * (1 - 0.6 * t)
        no(np.array([x, -0.74 + 0.86 * t, r.uniform(-0.12, 0.12)]), norm(np.array([x * 1.1 + r.normal(0, 0.16), 1.0, r.uniform(-0.2, 0.2)])), r.uniform(0.42, 0.62), 3, 0)
    n = len(H)
    g.szal(np.array(H), np.array(I), np.array(L), np.array(W), np.full(n, 0.0), np.clip(np.array(K), 0, 1), seg=3)


def fu(g, tipus):
    """Fűcsomó oldalról: a kép síkja XZ, a talaj z = −0.75."""
    r = g.r
    n, h0, h1, le = {'gyep': (1500, 0.5, 1.0, 0.45), 'magas': (900, 0.8, 1.42, 0.35), 'lohere': (700, 0.35, 0.72, 0.5), 'virag': (1000, 0.5, 1.05, 0.4)}[tipus]
    x = r.normal(0, 0.24, n).clip(-0.5, 0.5)
    t0 = np.stack([x, r.normal(0, 0.18, n), np.full(n, -0.76)], 1)
    ir = np.stack([x * 0.3 + r.normal(0, 0.17, n), r.normal(0, 0.25, n), np.ones(n)], 1)
    hossz = r.uniform(h0, h1, n) * (1 - 0.55 * np.abs(x / 0.56) ** 2)
    kor = np.clip(r.normal(0.45, 0.24, n), 0, 1)
    g.szal(t0, ir, hossz, r.uniform(0.007, 0.0125, n) * (1.25 if tipus == 'gyep' else 1), le * r.uniform(0.1, 1.3, n), kor)
    m = n // 9  # elszáradt szálak
    g.szal(t0[:m], ir[:m] + r.normal(0, 0.3, (m, 3)) * [1, 1, 0], hossz[:m] * 0.8, np.full(m, 0.007), r.uniform(0.2, 1.4, m) * le, kor[:m], tip=0.28)
    if tipus == 'magas':  # kalászok
        k = 46
        b = t0[:k] * [0.9, 1, 1]
        d = norm(np.stack([b[:, 0] * 0.35 + r.normal(0, 0.12, k), r.normal(0, 0.1, k), np.ones(k)], 1))
        L = r.uniform(1.05, 1.42, k)
        g.szal(b, d, L, np.full(k, 0.0042), np.full(k, 0.08), r.random(k), tip=0.3, seg=8)
        for j in range(34):
            t = 0.74 + 0.26 * j / 34
            q = b + d * (L * t)[:, None]
            q = q + norm(d * [1, 1, 0] + 1e-6) * (t * t * 0.08 * L)[:, None] - np.array([0, 0, 1]) * (t ** 2.4 * 0.044 * L)[:, None]
            g.szal(q, d + r.normal(0, 0.55, (k, 3)), np.full(k, 0.05), np.full(k, 0.0052), np.full(k, 0.1), r.random(k), tip=0.34, seg=3)
    if tipus == 'lohere':
        k = 420
        c = np.stack([r.normal(0, 0.27, k).clip(-0.6, 0.6), r.normal(0, 0.2, k), r.uniform(-0.68, -0.24, k)], 1)
        c[:, 2] -= 0.5 * c[:, 0] ** 2
        g.szal(np.stack([c[:, 0] * 0.8, c[:, 1], np.full(k, -0.76)], 1), c - np.stack([c[:, 0] * 0.8, c[:, 1], np.full(k, -0.76)], 1), np.linalg.norm(c - np.stack([c[:, 0] * 0.8, c[:, 1], np.full(k, -0.76)], 1), axis=1), np.full(k, 0.004), np.zeros(k), r.random(k))
        for j in range(3):
            f = j * TAU / 3 + r.uniform(0, 1, k)
            v = np.stack([np.cos(f), np.sin(f) * 0.6 - 0.2, np.sin(f) * 0.45 + 0.1], 1)
            g.levelek('bokor', c, v, np.array([0, -0.75, 0.8]) + r.normal(0, 0.25, (k, 3)), np.full(k, 0.06), r.uniform(0.1, 0.9, k), 0.15)
    if tipus in ('lohere', 'virag'):
        k = 8 if tipus == 'lohere' else 15
        c = np.stack([r.uniform(-0.5, 0.5, k), r.uniform(-0.25, 0.1, k), r.uniform(-0.3, -0.02, k) if tipus == 'lohere' else r.uniform(-0.05, 0.45, k)], 1)
        b = np.stack([c[:, 0] * 0.75, c[:, 1], np.full(k, -0.76)], 1)
        g.szal(b, c - b, np.linalg.norm(c - b, axis=1), np.full(k, 0.005), np.zeros(k), r.random(k))
        for j in range(16):  # szirmok: A.g 2: sárga, 3: fehér, 4: piros, 5: lila
            f = j / 16 * TAU
            v = np.stack([np.full(k, np.cos(f)), np.full(k, -0.35), np.full(k, np.sin(f) * 0.8)], 1) + r.normal(0, 0.12, (k, 3))
            z = len(g.A)
            g.levelek('levelke', c, v, np.tile([0, -1.0, 0.4], (k, 1)), np.full(k, 0.04 if tipus == 'lohere' else 0.046), r.random(k), 0.1)
            sz = np.array([2, 3, 2, 3, 4, 5])[np.arange(k) % (2 if tipus == 'lohere' else 6)]
            g.A[z][:, 1] = np.repeat(sz, len(g.A[z]) // k)


def fuanyag():
    a = Anyag('fu')
    k, tip, v = a.adat()
    q = a.t.nodes.new('ShaderNodeAttribute')
    q.attribute_name = 'uvk'
    x = a.t.nodes.new('ShaderNodeSeparateXYZ')
    a.t.links.new(q.outputs[1], x.inputs[0])
    m = a.mat('ADD', x.outputs[1], 0.5)
    c = a.kever(k, (0.055, 0.115, 0.02), (0.17, 0.26, 0.055))
    c = a.kever(a.mat('MULTIPLY', a.mat('SUBTRACT', 1.0, a.mat('MULTIPLY', a.mat('ABSOLUTE', x.outputs[0]), 2.0)), 0.18), c, (0.3, 0.4, 0.14))
    c = a.kever(a.mat('MULTIPLY', a.mat('POWER', m, 5.0), 0.4), c, (0.3, 0.28, 0.1))
    c = a.kever(a.mat('MULTIPLY', a.mat('SUBTRACT', 1.0, a.mat('MINIMUM', a.mat('MULTIPLY', m, 3.0), 1.0)), 0.5), c, (0.16, 0.17, 0.06))
    c = a.kever(a.mat('GREATER_THAN', tip, 0.2), c, a.kever(k, (0.3, 0.24, 0.11), (0.45, 0.37, 0.19)))
    for i, s in ((1.5, (0.75, 0.5, 0.02)), (2.5, (0.72, 0.72, 0.68)), (3.5, (0.55, 0.035, 0.02)), (4.5, (0.25, 0.12, 0.45))):
        c = a.kever(a.mat('GREATER_THAN', tip, i), c, s)
    return a.szin(c)


Z, V = 'Z', 'Y'
FAJ = {
    'hars': lambda g: (lombag(g, 'hars', 0.115, 15, 24), levelanyag((0.032, 0.075, 0.012), (0.115, 0.2, 0.035), (0.33, 0.29, 0.05))),
    'juhar': lambda g: (lombag(g, 'juhar', 0.165, 12, 15), levelanyag((0.04, 0.08, 0.015), (0.125, 0.195, 0.04), (0.36, 0.27, 0.06), oldaler=6.0)),
    'koris': lambda g: (lombag(g, 'levelke', 0.075, 13, 11, 0.12, osszetett=5), levelanyag((0.035, 0.085, 0.018), (0.115, 0.21, 0.045), (0.35, 0.33, 0.07), oldaler=0)),
    'nyir': lambda g: (lombag(g, 'nyir', 0.078, 17, 34, 0.35), levelanyag((0.05, 0.1, 0.016), (0.16, 0.245, 0.045), (0.42, 0.34, 0.05), (0.07, 0.045, 0.035))),
    'bokor': lambda g: (lombag(g, 'bokor', 0.07, 20, 42, kinyil=0.95), levelanyag((0.028, 0.065, 0.014), (0.095, 0.165, 0.032), (0.3, 0.25, 0.05))),
    'fenyo': lambda g: (fenyo(g), levelanyag((0.018, 0.045, 0.016), (0.075, 0.13, 0.04), (0.12, 0.13, 0.04), er=0, oldaler=0)),
    'tuja': lambda g: (tuja(g), levelanyag((0.03, 0.068, 0.018), (0.1, 0.165, 0.045), (0.15, 0.15, 0.05), er=0, oldaler=0)),
    'fugyep': lambda g: (fu(g, 'gyep'), fuanyag()), 'fumagas': lambda g: (fu(g, 'magas'), fuanyag()), 'fulohere': lambda g: (fu(g, 'lohere'), fuanyag()), 'fuvirag': lambda g: (fu(g, 'virag'), fuanyag()),
}

if __name__ == '__main__':
    ki = sys.argv[1]
    os.makedirs(ki, exist_ok=True)
    for i, nev in enumerate(FAJ):
        if len(sys.argv) > 2 and nev not in sys.argv[2:]:
            continue
        tiszta()
        g = Gyujto(100 + i)
        _, any_ = FAJ[nev](g)
        g.kesz(nev, any_)
        R = kep(f'{ki}/{nev}', 1536, 1536, (0, 0, 0.0) if nev.startswith('fu') else (0, 0.16, 0), 1.56 if nev.startswith('fu') else 1.9, 'Y' if nev.startswith('fu') else 'Z', 32, 0.22)
        a = R['a']
        w = np.maximum(a, 1e-4)[..., None]
        c = R['c'] * (0.42 + 0.58 * np.clip(R['ao'] / np.maximum(a, 1e-3), 0, 1))[..., None]
        n = R['n']
        if nev.startswith('fu'):  # oldalnézet: x jobbra, y fel, z a néző felé
            n = np.dstack([n[..., 0], n[..., 2], -n[..., 1]])
        # előszorzott átlagolás 512-re
        A = felez(a, 3)
        W = np.maximum(A, 1e-4)[..., None]
        np.savez_compressed(f'{ki}/{nev}.npz', c=felez(c, 3) / W, a=A, n=felez(n, 3) / W)
        print(nev, 'kész, fedettség', round(float((A > 0.5).mean()), 3), 'háromszög', sum(map(len, g.F)), flush=True)
