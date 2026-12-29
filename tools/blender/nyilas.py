"""Ablakok, ajtók, kapuk és tetőfedések mérethű modellje, szemből (felülről) lefényképezve.
Használat: python nyilas.py KIMENET [nevek…] → KIMENET/név.npz: c szín (lineáris, takarással), a: 1 = nem üveg, n normál"""
import os
import sys
import numpy as np
from kozos import tiszta, halo, Anyag, kep, felez

UVEG = -0.0117  # az üveg síkja; a mélységképen erről ismerhető fel


def C(h):
    v = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
    return tuple(np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4))


FEHER, SZURKE, BARNA, SOTET, FEM = C(0xEDEBE4), C(0x33373B), C(0x6B4129), (0.008, 0.008, 0.009), C(0xB9BCBE)


class Mod:
    """Testek gyűjteménye: x jobbra, z felfelé, d a néző felé."""

    def __init__(self):
        self.P, self.F, self.K, self.n = [], [], [], 0

    def ad(self, P, F, c, fa=0.0):
        P = np.asarray(P, float)
        self.P.append(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1))
        self.F.append(np.asarray(F) + self.n)
        self.K.append(np.tile([*c, fa], (len(P), 1)))
        self.n += len(P)

    def alak(self, pts, d0, d1, c, f=0.006, fa=0.0):
        """Domború sokszögből letört élű test; pts az óramutatóval ellentétes sorrendben."""
        p = np.asarray(pts, float)
        n = len(p)
        e = np.roll(p, -1, 0) - p
        e /= np.linalg.norm(e, axis=1, keepdims=True)
        be = np.stack([-e[:, 1], e[:, 0]], 1)
        b0 = np.roll(be, 1, 0)
        k = (be + b0) / np.maximum(1 + (be * b0).sum(1, keepdims=True), 0.3)
        q = p + k * f
        P = np.concatenate([np.c_[p, np.full(n, d0)], np.c_[p, np.full(n, d1 - f)], np.c_[q, np.full(n, d1)]])
        F = []
        for i in range(n):
            j = (i + 1) % n
            for s in (0, n):
                F += [[s + i, s + j, s + n + j], [s + i, s + n + j, s + n + i]]
        F += [[2 * n, 2 * n + i, 2 * n + i + 1] for i in range(1, n - 1)]
        self.ad(P, F, c, fa)

    def d(self, x0, x1, z0, z1, d0, d1, c, f=0.006, fa=0.0):
        f = min(f, (x1 - x0) * 0.45, (z1 - z0) * 0.45)
        self.alak([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], d0, d1, c, f, fa)

    def rud(self, a, b, w, d0, d1, c, f=0.005, fa=0.0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = (b - a) / np.linalg.norm(b - a)
        m = np.array([-t[1], t[0]]) * w / 2
        self.alak([a - m, b - m, b + m, a + m], d0, d1, c, f, fa)

    def gyuru(self, x, z, r0, r1, d0, d1, c, f=0.01, n=72):
        a = np.arange(n) / n * 2 * np.pi
        for i in range(n):
            u, v = a[i], a[(i + 1) % n]
            P = lambda r, q: (x + np.cos(q) * r, z + np.sin(q) * r)
            pr = [(r1, d0), (r1, d1 - f), (r1 - f, d1), (r0 + f, d1), (r0, d1 - f), (r0, d0)]
            Q = [(*P(r, u), d) for r, d in pr] + [(*P(r, v), d) for r, d in pr]
            self.ad(Q, [q for k in range(5) for q in ([k, k + 6, k + 7], [k, k + 7, k + 1])], c)

    def korlap(self, x, z, r, d, c, n=72):
        a = np.arange(n) / n * 2 * np.pi
        self.ad(np.concatenate([[[x, z, d]], np.c_[x + np.cos(a) * r, z + np.sin(a) * r, np.full(n, d)]]), [[0, i + 1, (i + 1) % n + 1] for i in range(n)], c)

    def lap(self, x0, x1, z0, z1, d, c):
        self.ad([(x0, z0, d), (x1, z0, d), (x1, z1, d), (x0, z1, d)], [[0, 1, 2], [0, 2, 3]], c)

    def uveg(self, x0, x1, z0, z1, c=(0.016, 0.021, 0.025)):
        self.lap(x0, x1, z0, z1, UVEG, c)

    def keret(self, x0, x1, z0, z1, w, d0, d1, c, f=0.007, fa=0.0):
        """Gérvágott keret: négy trapéz."""
        a, b = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], [(x0 + w, z0 + w), (x1 - w, z0 + w), (x1 - w, z1 - w), (x0 + w, z1 - w)]
        for i in range(4):
            j = (i + 1) % 4
            g = 0.0006
            self.alak([(a[i][0] + g * (i == 0), a[i][1]), a[j], b[j], b[i]], d0, d1, c, f, fa)

    def szarny(self, x0, x1, z0, z1, c, w=0.068, d=0.045, bars=(0, 0), fa=0.0, uv=None):
        self.keret(x0, x1, z0, z1, w, -0.03, d, c, 0.009, fa)
        self.keret(x0 + w, x1 - w, z0 + w, z1 - w, 0.014, -0.03, d - 0.02, c, 0.006, fa)  # üvegléc
        self.keret(x0 + w + 0.012, x1 - w - 0.012, z0 + w + 0.012, z1 - w - 0.012, 0.007, -0.03, 0.002, SOTET, 0.001)  # tömítés
        a, b, e, h = x0 + w, x1 - w, z0 + w, z1 - w
        self.uveg(a, b, e, h, *([uv] if uv else []))
        for i in range(1, bars[0] + 1):
            x = a + (b - a) * i / (bars[0] + 1)
            self.d(x - 0.014, x + 0.014, e, h, -0.03, d - 0.012, c, 0.008, fa)
        for i in range(1, bars[1] + 1):
            z = e + (h - e) * i / (bars[1] + 1)
            self.d(a, b, z - 0.014, z + 0.014, -0.03, d - 0.012, c, 0.008, fa)

    def kilincs(self, x, z, c=FEM, hossz=0.12, dep=0.06, ir=-1):
        self.d(x - 0.014, x + 0.014, z - 0.035, z + 0.035, 0, dep, c, 0.004)
        self.d(min(x, x + ir * hossz), max(x, x + ir * hossz), z - 0.009, z + 0.009, dep + 0.02, dep + 0.038, c, 0.005)

    def zsaner(self, x, zs, d=0.05, c=FEM):
        for z in zs:
            self.d(x - 0.008, x + 0.008, z - 0.04, z + 0.04, 0, d + 0.012, c, 0.006)


def ablak(m, w, h, n, c, trans=0.0, bars=(0, 0), tok=0.05, sz=0.066, fa=0.0, labazat=0.0, arany=None):
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.05, SOTET)
    m.keret(0, w, 0, h, tok, -0.05, 0.028, c, 0.008, fa)
    ht = h - trans * h if trans else h
    g = 0.005
    W = (w - 2 * tok) / n
    for i in range(n):
        x0, x1 = tok + i * W + g, tok + (i + 1) * W - g
        z0 = tok + g
        m.szarny(x0, x1, z0, ht - (0.03 if trans else tok) - g, c, sz, bars=bars, fa=fa)
        if labazat:
            m.d(x0 + sz, x1 - sz, z0 + sz, z0 + sz + labazat, -0.03, 0.028, c, 0.004, fa)
            m.keret(x0 + sz + 0.03, x1 - sz - 0.03, z0 + sz + 0.03, z0 + sz + labazat - 0.03, 0.02, 0, 0.04, c, 0.009, fa)
        m.d(x0 + 0.02, x1 - 0.02, z0 + 0.002, z0 + 0.03, 0.03, 0.066, c, 0.012, fa)  # vízvető
        if trans:
            m.szarny(x0, x1, ht + 0.03 + g, h - tok - g, c, sz * 0.85, fa=fa)
        s = x0 if i < n / 2 else x1
        m.zsaner(s, [z0 + 0.2, (ht - tok) - 0.2], c=c if fa == 0 else FEM)
    if trans:
        m.d(tok, w - tok, ht - 0.035, ht + 0.035, -0.03, 0.062, c, 0.012, fa)
    for i in range(1, n):  # fedőléc
        x = tok + i * W
        m.d(x - 0.027, x + 0.027, tok, ht - (0.03 if trans else tok), 0, 0.062, c, 0.012, fa)


def betet(m, x0, x1, z0, z1, c, fa=1.0, d=0.03):
    """Kazettás ajtóbetét: süllyesztett mező, domború közép."""
    m.keret(x0 - 0.02, x1 + 0.02, z0 - 0.02, z1 + 0.02, 0.028, 0, d + 0.016, c, 0.01, fa)
    m.d(x0 + 0.004, x1 - 0.004, z0 + 0.004, z1 - 0.004, 0, d - 0.012, c, 0.002, fa)
    m.d(x0 + 0.025, x1 - 0.025, z0 + 0.025, z1 - 0.025, 0, d + 0.008, c, 0.022, fa)


def ajto(m, w=1.0, h=2.1):
    c = C(0x7A4A2C)
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.05, SOTET)
    m.keret(0, w, -0.1, h, 0.07, -0.05, 0.05, c, 0.012, 1)
    m.d(0.076, w - 0.076, 0.012, h - 0.076, -0.03, 0.03, c, 0.004, 1)
    for x0, x1 in ((0.17, 0.46), (0.54, 0.83)):
        betet(m, x0, x1, 0.2, 0.62, c)
        betet(m, x0, x1, 0.74, 1.18, c)
        m.keret(x0 - 0.02, x1 + 0.02, 1.3, 1.92, 0.03, 0, 0.046, c, 0.01, 1)
        m.d(x0, x1, 1.32, 1.9, 0, 0.031, SOTET, 0.001)
    # üveg: az ajtólap elé, mert az lapos test
    for x0, x1 in ((0.18, 0.45), (0.55, 0.82)):
        m.lap(x0, x1, 1.33, 1.89, 0.0333, (0.05, 0.06, 0.065))
    m.d(0.085, w - 0.085, 0.02, 0.13, 0, 0.042, C(0x9A8248), 0.004)
    m.d(w - 0.15, w - 0.11, 0.95, 1.2, 0, 0.05, FEM, 0.006)
    m.kilincs(w - 0.13, 1.1, FEM, 0.13, 0.05)
    m.d(w - 0.137, w - 0.123, 0.985, 1.015, 0.04, 0.058, SOTET, 0.002)


def femajto(m, w=1.3, h=2.25):
    c = C(0x44494E)
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.05, SOTET)
    m.keret(0, w, -0.1, h, 0.05, -0.05, 0.05, c, 0.008)
    m.d(0.056, 0.96, 0.012, h - 0.056, -0.03, 0.03, c, 0.004)
    for i in range(1, 7):
        z = i * h / 7
        m.d(0.07, 0.945, z - 0.006, z + 0.006, 0, 0.0305, SOTET, 0.0002)
    m.d(0.965, 1.005, 0, h - 0.05, -0.03, 0.045, c, 0.006)
    m.szarny(1.008, w - 0.052, 0.01, h - 0.056, c, 0.035, 0.03)
    m.d(0.84, 0.87, 0.45, 1.75, 0.08, 0.11, FEM, 0.01)
    for z in (0.55, 1.65):
        m.d(0.845, 0.865, z - 0.015, z + 0.015, 0.02, 0.085, FEM, 0.002)
    m.d(0.9, 0.93, 1.0, 1.09, 0.02, 0.042, FEM, 0.003)


def garazs(m, c, kaz, w=2.5, h=2.2):
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.05, SOTET)
    for j in range(5):
        z0, z1 = j * h / 5 + 0.003, (j + 1) * h / 5 - 0.004
        m.d(0.004, w - 0.004, z0, z1, -0.04, 0.02, c, 0.008)
        if kaz:
            for i in range(5):
                x0, x1 = (i + 0.09) * w / 5, (i + 0.91) * w / 5
                m.keret(x0, x1, z0 + 0.06, z1 - 0.06, 0.018, 0.0, 0.028, c, 0.008)
                m.d(x0 + 0.04, x1 - 0.04, z0 + 0.1, z1 - 0.1, 0.0, 0.031, c, 0.01)
        else:
            for k in (0.33, 0.66):
                z = z0 + (z1 - z0) * k
                m.d(0.004, w - 0.004, z - 0.004, z + 0.004, 0, 0.0205, tuple(q * 0.35 for q in c), 0.0002)
    m.d(0, w, -0.02, 0.03, -0.02, 0.035, SOTET, 0.01)
    m.d(w / 2 - 0.08, w / 2 + 0.08, h * 0.44, h * 0.44 + 0.05, 0, 0.045, FEM if not kaz else SOTET, 0.01)


def templom(m, w=1.4, h=2.9):
    r = np.random.default_rng(3)
    c = C(0x35312C)
    k = C(0xBDB39E)
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.05, SOTET)
    m.keret(0, w, 0, h, 0.05, -0.05, 0.05, k, 0.02)
    m.d(w / 2 - 0.04, w / 2 + 0.04, 0, h, -0.05, 0.06, k, 0.025)
    sz = [C(q) for q in (0x8A4A34, 0x33586F, 0x5E7142, 0x957032, 0x4A3C6E, 0x7E8B92, 0x8B989E, 0x77858C)]
    for s in (0, 1):
        x0, x1 = (0.05, w / 2 - 0.04) if not s else (w / 2 + 0.04, w - 0.05)
        nx, nz = 4, 18
        for j in range(nz):
            for i in range(nx):
                a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
                e, f = 0.05 + (h - 0.1) * j / nz, 0.05 + (h - 0.1) * (j + 1) / nz
                szel = i in (0, nx - 1)
                q = sz[r.integers(0, 5)] if szel or (j % 6 == 3) else sz[r.integers(5, 8)]
                m.uveg(a, b, e, f, tuple(np.array(q) * r.uniform(0.25, 0.42)))
        for i in range(1, nx):
            m.d(x0 + (x1 - x0) * i / nx - 0.005, x0 + (x1 - x0) * i / nx + 0.005, 0.05, h - 0.05, -0.03, 0.0, c, 0.004)
        for j in range(1, nz):
            z = 0.05 + (h - 0.1) * j / nz
            q = 0.012 if j % 6 == 0 else 0.005
            m.d(x0, x1, z - q, z + q, -0.03, 0.004 + (j % 6 == 0) * 0.012, c, 0.004)


def rozsa(m, R=1.5):
    k = C(0xC8BEA8)
    m.lap(0, 2 * R, 0, 2 * R, -0.05, k)
    m.gyuru(R, R, R - 0.13, R + 0.02, -0.05, 0.16, k, 0.05)
    m.gyuru(R, R, R - 0.22, R - 0.12, -0.05, 0.09, k, 0.03)
    r = np.random.default_rng(6)
    sz = [C(q) for q in (0x8E3B38, 0x2F5B86, 0x8F7A2C, 0x4C6F43, 0x5B3F7D)]
    N = 12
    for i in range(N):
        a0, a1 = i / N * 2 * np.pi, (i + 1) / N * 2 * np.pi
        for j, (r0, r1) in enumerate(((0.36, 0.62), (0.62, 0.9), (0.9, 1.12), (1.12, 1.3))):
            for s in range(3):
                b0, b1 = a0 + (a1 - a0) * s / 3, a0 + (a1 - a0) * (s + 1) / 3
                P = [(R + np.cos(q) * v, R + np.sin(q) * v, UVEG) for v, q in ((r0, b0), (r1, b0), (r1, b1), (r0, b1))]
                m.ad(P, [[0, 1, 2], [0, 2, 3]], tuple(np.array(sz[(i + j * 2 + s) % 5]) * r.uniform(0.2, 0.4)))
                m.rud((R + np.cos(b0) * r0, R + np.sin(b0) * r0), (R + np.cos(b0) * r1, R + np.sin(b0) * r1), 0.012, -0.03, 0.0, SOTET, 0.003)
        u = np.array([np.cos(a0), np.sin(a0)])
        m.rud(R + u * 0.3, R + u * 1.32, 0.075, -0.05, 0.08, k, 0.028)
        v = (a0 + a1) / 2
        m.gyuru(R + np.cos(v) * 1.06, R + np.sin(v) * 1.06, 0.17, 0.235, -0.05, 0.07, k, 0.024, 28)
    m.korlap(R, R, 0.34, UVEG, tuple(np.array(sz[1]) * 0.4))
    for q in (0.62, 0.9):
        m.gyuru(R, R, q - 0.008, q + 0.008, -0.03, 0.0, SOTET, 0.003)
    m.gyuru(R, R, 0.29, 0.38, -0.05, 0.1, k, 0.03)
    m.gyuru(R, R, 0.09, 0.14, -0.05, 0.05, k, 0.02, 32)


def ora(m, R=1.0):
    f, s = C(0xF4F1E6), C(0x15161A)
    m.lap(0, 2 * R, 0, 2 * R, -0.05, C(0xD5CEBE))
    m.korlap(R, R, R - 0.04, -0.02, f)
    m.gyuru(R, R, R - 0.1, R, -0.05, 0.09, C(0x3A3631), 0.03)
    m.gyuru(R, R, 0.8, 0.815, -0.03, -0.012, s, 0.002)
    for i in range(60):
        a = i / 60 * 2 * np.pi
        u = np.array([np.cos(a), np.sin(a)])
        if i % 5:
            m.rud(R + u * 0.82, R + u * 0.86, 0.012, -0.03, -0.012, s, 0.002)
        else:
            m.rud(R + u * (0.6 if i % 15 == 0 else 0.66), R + u * 0.86, 0.07 if i % 15 == 0 else 0.045, -0.03, 0.0, s, 0.008)
    for a, l, w in ((2.52, 0.48, 0.07), (1.18, 0.74, 0.045)):
        u = np.array([np.cos(a), np.sin(a)])
        m.rud(R - u * 0.14, R + u * l, w, 0.01, 0.035, s, 0.012)
    m.korlap(R, R, 0.055, 0.04, s, 24)


def kapu(m, w=2.6, h=3.3):
    c = C(0x5A3B26)
    m.lap(-0.1, w + 0.1, -0.1, h + 0.1, -0.06, SOTET)
    m.keret(0, w, -0.2, h, 0.09, -0.05, 0.07, c, 0.02, 1)
    for s in (0, 1):
        x0, x1 = (0.095, w / 2 - 0.004) if not s else (w / 2 + 0.004, w - 0.095)
        m.d(x0, x1, 0.01, h - 0.095, -0.04, 0.03, c, 0.004, 1)
        a, b = x0 + 0.13, x1 - 0.13
        k = (a + b) / 2
        betet(m, a, b, 0.2, 0.75, c)
        for u, v in ((a, k - 0.06), (k + 0.06, b)):
            betet(m, u, v, 0.92, 1.75, c)
            m.keret(u - 0.02, v + 0.02, 1.9, 2.86, 0.035, 0, 0.05, c, 0.012, 1)
            m.lap(u + 0.01, v - 0.01, 1.92, 2.84, 0.0333, (0.03, 0.036, 0.04))
            for i in range(1, 5):  # kovácsoltvas rács
                x = u + (v - u) * i / 5
                m.d(x - 0.007, x + 0.007, 1.92, 2.84, 0.03, 0.055, SOTET, 0.004)
            m.gyuru((u + v) / 2, 2.38, 0.07, 0.085, 0.03, 0.062, SOTET, 0.004, 24)
        m.d(a - 0.03, b + 0.03, 3.0, 3.09, 0, 0.055, c, 0.02, 1)
        m.d(x0 + 0.01, x1 - 0.01, 0.015, 0.14, 0, 0.045, C(0x8A7440), 0.004)
        m.zsaner(x0 if not s else x1, [0.4, 1.6, 2.8], 0.06, C(0x2A2622))
    m.d(w / 2 - 0.045, w / 2 + 0.045, 0.01, h - 0.095, 0, 0.06, c, 0.018, 1)
    m.d(w / 2 + 0.075, w / 2 + 0.115, 1.2, 1.45, 0, 0.05, C(0xA58B4E), 0.006)
    m.kilincs(w / 2 + 0.095, 1.36, C(0xB99B58), 0.14, 0.05, 1)


CELLAK = {  # a játék W felsorolásának sorrendjében (textures.js): név: (szélesség, magasság, rajzoló)
    'double': (1.4, 1.5, lambda m: ablak(m, 1.4, 1.5, 2, FEHER)), 'single': (0.8, 1.3, lambda m: ablak(m, 0.8, 1.3, 1, FEHER)),
    'french': (1.4, 2.3, lambda m: ablak(m, 1.4, 2.3, 2, FEHER, labazat=0.42)), 'pano': (2.6, 2.2, lambda m: ablak(m, 2.6, 2.2, 3, SZURKE, tok=0.05, sz=0.055)),
    'dark': (1.0, 1.4, lambda m: ablak(m, 1.0, 1.4, 1, SZURKE)), 'door': (1.0, 2.1, ajto), 'doorm': (1.3, 2.25, femajto),
    'garage': (2.5, 2.2, lambda m: garazs(m, C(0xE3E2DC), True)), 'garaged': (2.5, 2.2, lambda m: garazs(m, C(0x474C51), False)),
    'church': (1.4, 2.9, templom), 'rose': (3.0, 3.0, rozsa), 'brown': (1.3, 1.4, lambda m: ablak(m, 1.3, 1.4, 2, BARNA, bars=(0, 1), fa=1.0)),
    'tall': (1.3, 2.2, lambda m: ablak(m, 1.3, 2.2, 2, C(0xE9E4D8), trans=0.28, tok=0.06, sz=0.06)), 'clock': (2.0, 2.0, ora),
    'slide': (2.4, 2.2, lambda m: ablak(m, 2.4, 2.2, 2, SZURKE, tok=0.045, sz=0.06)), 'gate': (2.6, 3.3, kapu)}


def festek():
    """Festett vagy fa felület: apró foltok, kopás; a fa függőleges erezetű."""
    a = Anyag('festek')
    q = a.t.nodes.new('ShaderNodeAttribute')
    q.attribute_name = 'adat'
    g = a.t.nodes.new('ShaderNodeNewGeometry')

    def zaj(m, sk, r=0.6):
        v = a.t.nodes.new('ShaderNodeVectorMath')
        v.operation = 'MULTIPLY'
        a.kot(g.outputs[0], v.inputs[0])
        v.inputs[1].default_value = m
        return a.n('TexNoise', v.outputs[0], None, sk, 4.0, r)
    f1, f2, er = zaj((1, 1, 1), 5.0), zaj((1, 1, 1), 60.0), zaj((1, 1, 0.045), 55.0, 0.75)
    v = a.mat('MULTIPLY_ADD', f1, 0.16, 0.86)
    v = a.mat('MULTIPLY_ADD', f2, 0.1, v)
    v = a.mat('SUBTRACT', v, 0.04)
    fa = a.mat('MULTIPLY_ADD', er, 1.5, 0.25)
    v2 = a.mat('MULTIPLY', v, fa)
    w = a.t.nodes.new('ShaderNodeMix')
    a.kot(q.outputs[3], w.inputs[0]), a.kot(v, w.inputs[2]), a.kot(v2, w.inputs[3])
    return a.szin(a.kever(1.0, q.outputs[0], w.outputs[0], 'MULTIPLY'))


def cella(nev, ki):
    w, h, f = CELLAK[nev]
    tiszta()
    m = Mod()
    f(m)
    halo(nev, np.concatenate(m.P), np.concatenate(m.F), None, np.concatenate(m.K), False, festek())
    M = max(w, h)
    W, H = int(round(1024 * w / M)), int(round(1024 * h / M))
    R = kep(f'{ki}/{nev}', W, H, (w / 2, 0, h / 2), M, 'Y', 32, 0.12, True)
    z = 100 - R['z'].reshape(H, W)
    a = 1 - ((np.abs(z - UVEG) < 1e-3) | (np.abs(z - 0.0333) < 1e-4)).astype(np.float32)
    ao = R['ao'].reshape(H, W, 1)
    return R['c'] * (0.25 + 0.75 * ao), a, R['n']


# ───────── tetőfedések: 4 m × 4 m, körbeérő minta; y a gerinc felé ─────────
def fedes(nev, ki):
    tiszta()
    r = np.random.default_rng({'hod': 2, 'hullam': 5, 'pala': 8}[nev])
    nx, ny = {'hod': (22, 26), 'hullam': (13, 12), 'pala': (14, 22)}[nev]
    dx, dy = 4 / nx, 4 / ny
    J = r.normal(size=(ny, nx, 6))
    P, F, K, n = [], [], [], 0
    if nev == 'hullam':
        u = np.linspace(0, 1, 25)
        pr = 0.03 * np.clip(np.sin(u * 2 * np.pi * 2 - np.pi / 2) * 0.62 + 0.5, 0, 1.05) ** 0.8 + 0.004 * (u > 0.97)
        ut = np.stack([u * dx * 1.02, pr], 1)
    for j in range(-2, ny + 2):
        for i in range(-2, nx + 2):
            q = J[j % ny, i % nx]
            eltol = 0.5 * (j % 2) if nev != 'hullam' else 0.0
            x, y = -2 + (i + eltol) * dx + q[0] * 0.0014, -2 + j * dy + q[1] * 0.003
            em = 0.030 + q[2] * 0.002
            if nev == 'hullam':
                h = dy * 1.12
                s = np.array([0.0, 0.03, 1.0])
                L = len(u)
                T = np.concatenate([np.c_[x + ut[:, 0], np.full(L, y + v * h), ut[:, 1] + em * (1 - v) - (0.006 if v == 0 else 0)] for v in s] + [np.c_[x + ut[:, 0], np.full(L, y), ut[:, 1] + em - 0.024]])
                f = [[a * L + k, a * L + k + 1, (a + 1) * L + k + 1, (a + 1) * L + k] for a in range(2) for k in range(L - 1)] + [[3 * L + k, 3 * L + k + 1, k + 1, k] for k in range(L - 1)]
            else:
                w = dx - (0.005 if nev == 'hod' else 0.006)
                h = dy * 2.05
                if nev == 'hod':
                    a = np.linspace(np.pi, 2 * np.pi, 13)
                    o = np.concatenate([np.c_[np.cos(a) * w / 2 + dx / 2, np.sin(a) * w * 0.34 + w * 0.34], [[dx / 2 + w / 2, h], [dx / 2 - w / 2, h]]])
                else:
                    o = np.array([[0.003 + abs(q[3]) * 0.002, 0], [w, abs(q[4]) * 0.003], [w, h], [0.003, h]])
                    em = 0.016 + q[2] * 0.0015
                L = len(o)
                k = np.mean(o, 0)
                be = k + (o - k) * (1 - 0.005 / np.linalg.norm(o - k, axis=1, keepdims=True))
                z = em * (1 - o[:, 1] / h) + q[3] * 0.03 * (o[:, 0] - dx / 2)
                T = np.concatenate([np.c_[be, z], np.c_[o, z - 0.004], np.c_[o, z - 0.014]]) + [x, y, 0]
                f = [[a * L + (k + 1) % L, a * L + k, (a + 1) * L + k, (a + 1) * L + (k + 1) % L][::-1] for a in range(2) for k in range(L)]
                f += [[0, k, k + 1, k + 1] for k in range(1, L - 1)]
            P.append(T)
            F.append(np.array([t for a in f for t in ([a[0], a[1], a[2]], [a[0], a[2], a[3]]) if len(set(t)) == 3]) + n)
            K.append(np.tile([0.5 + 0.17 * q[5], 0.5 + 0.2 * q[4], r.random() if 0 <= j < ny and 0 <= i < nx else 0.5, 1], (len(T), 1)))
            n += len(T)
    a = Anyag('cserep')
    v, sz, _ = a.adat()
    g = a.t.nodes.new('ShaderNodeNewGeometry')
    zk = a.n('TexNoise', g.outputs[0], None, 170.0, 3.0, 0.7)
    if nev == 'pala':
        c = a.kever(v, C(0x565C63), C(0x868B90))
        c = a.kever(a.mat('MULTIPLY', sz, 0.35), c, C(0x7A6E66))
    else:
        c = a.kever(v, C(0x7E4430), C(0xB57355))
        c = a.kever(a.mat('MULTIPLY', a.mat('GREATER_THAN', sz, 0.66), 0.35), c, C(0x8D6A55))
        c = a.kever(a.mat('MULTIPLY', a.mat('LESS_THAN', sz, 0.28), 0.3), c, C(0x6A3527))
    c = a.kever(1.0, c, a.mat('MULTIPLY_ADD', zk, 0.6, 0.7), 'MULTIPLY')
    P = np.concatenate(P)
    halo(nev, P, np.concatenate(F), None, np.concatenate(K), nev == 'hullam', a.szin(c))
    R = kep(f'{ki}/{nev}', 2048, 2048, (0, 0, 0), 4.0, 'Z', 10, 0.07)
    c, ao, nr = felez(R['c']), felez(R['ao'][..., None])[..., None], felez(R['n'])
    # mohás, kormos foltok: körbeérő zajjal
    x, y = np.meshgrid(np.arange(1024) / 1024 * 2 * np.pi, np.arange(1024) / 1024 * 2 * np.pi)
    f = sum(np.sin(x * a + y * b + p) / 3 for a, b, p in ((1, 2, 0.4), (-2, 1, 2.2), (3, 2, 4.0), (2, -3, 1.0), (5, 1, 3.3)))
    m = np.clip(f * 0.6 - 0.1, 0, 1)[..., None] * np.clip(1.35 - ao, 0, 1)
    c = c * (0.3 + 0.7 * ao)
    c = c * (1 - 0.65 * m) + np.array(C(0x4B4A36)) * 0.65 * m
    return c, np.ones((1024, 1024), np.float32), nr


if __name__ == '__main__':
    ki = sys.argv[1]
    os.makedirs(ki, exist_ok=True)
    for nev in sys.argv[2:] or [*CELLAK, 'hod', 'hullam', 'pala']:
        c, a, n = cella(nev, ki) if nev in CELLAK else fedes(nev, ki)
        np.savez_compressed(f'{ki}/{nev}.npz', c=c.astype(np.float32), a=a.astype(np.float32), n=n.astype(np.float32))
        os.path.exists(f'{ki}/{nev}.exr') and os.remove(f'{ki}/{nev}.exr')
        print(nev, 'kész', c.shape, 'üveg', round(1 - float(a.mean()), 2), 'átlag', c.mean((0, 1)).round(3), flush=True)
