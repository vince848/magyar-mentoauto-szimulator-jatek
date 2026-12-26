"""Mentőállomás és kórházak: valódi alaprajzok, tetőidomok és a sürgősségihez vezető belső utak.
python korhaz.py ADATMAPPA  →  data/bp-korhaz.js; a belső utakat a kiir.py köti be az úthálózatba (utak())."""
import sys, os, json, math, heapq, pickle, collections as C
import numpy as np, shapely, pyarrow.parquet as pq
from shapely import STRtree, affinity
from shapely.geometry import Point, Polygon, LineString
from kozos import *

# hely: a telep egy pontja; ut: a behajtó pontjai a közútról a betegleadóig ('~': onnan a valódi belső úton tovább); st: alapértelmezett homlokzat
# hazak: (pont, homlokzat, szintszám) kivételek; fo: a sürgősségi épület pontja; utca: a leadóhely a közút mellett van
K = [
 dict(id='marko', nev='Központi Mentőállomás', hely=(566, -1026), r=30, tipus='station', ut=[(538.7, -1043.7), (547, -1041.8), (560, -1038.6), (573, -1035.6)], st='marko', fl=3, fo=(556, -1024), csak=[(556, -1024), (575, -1050), (610, -1020)], hazak=[((575, -1050), 'polgar', 4), ((610, -1020), 'polgar', 5)]),
 dict(id='honved', nev='Honvédkórház', hely=(1974, -3427), big=1, ut=[(1828, -3513), '~', (1864, -3417)], st='pavilon', fl=3, fo=(1890, -3470), hazak=[((1905, -3500), 'honved', 6), ((1960, -3480), 'honved', 5), ((1880, -3525), 'honved', 4), ((2016, -3550), 'honved', 4), ((1900, -3400), 'honved', 4), ((1880, -3375), 'honved', 3)]),
 dict(id='janos', nev='Szent János Kórház – Kútvölgyi tömb', hely=(-3160, -1240), r=70, ut=[(-3123, -1171), '~', (-3167.4, -1215)], st='kutvolgyi', fl=6, fo=(-3155, -1230), csak=[(-3160, -1266), (-3155, -1232), (-3160, -1200)], hazak=[((-3160, -1266), 'kutvolgyi', 10), ((-3160, -1200), 'kutvolgyi', 1)]),
 dict(id='delpest', nev='Dél-pesti Centrumkórház', hely=(3080, 2530), big=1, ut=[(2986, 2446), '~', (3040, 2537)], st='istvan', fl=2, fo=(3067, 2532), hazak=[((3067, 2532), 'modern', 2), ((2982, 2578), 'modern', 2), ((3080, 2620), 'modern', 2)]),
 dict(id='szentimre', nev='Szent Imre Kórház', hely=(-846, 3384), ut=[(-788, 3533), '~', (-843, 3447)], st='modern', fl=2, fo=(-880, 3440), hazak=[((-880, 3440), 'imre', 5), ((-866, 3470), 'imre', 5), ((-890, 3320), 'imre', 6), ((-875, 3390), 'imre', 5), ((-930, 3310), 'imre', 5)]),
 dict(id='heim', nev='Heim Pál Gyermekkórház', hely=(3476, 2324), child=1, ut=[(3503, 2412), '~', (3456, 2385)], st='heim', fl=3, fo=(3430, 2390), hazak=[((3430, 2390), 'heim', 4)]),
 dict(id='bethesda', nev='Bethesda Gyermekkórház', hely=(3150, -1970), child=1, ut=[(3124, -1988), '~', (3206, -1968)], st='bethesda', fl=2, fo=(3205, -1995)),
 dict(id='madarasz', nev='Madarász Utcai Gyermekkórház', hely=(2142, -5431), child=1, ut=[(2083, -5448), (2090, -5446.4), (2112, -5447), (2131, -5447.4)], st='madarasz', fl=2, fo=(2140, -5440), hazak=[((2140, -5440), 'madarasz', 3)]),
 dict(id='baleseti', nev='Manninger Jenő Baleseti Központ', hely=(2632, 378), big=1, utca=(2650, 322), ut=[], st='pavilon', fl=2, fo=(2640, 360), hazak=[((2640, 360), 'baleseti', 10)], vag=[((2640, 360), (2602.7, 372.6), (2690.7, 339.4), 'modern', 3)]),
 dict(id='peterfy', nev='Péterfy Sándor Utcai Kórház – SBO', hely=(2170, -60), ut=[(2134, -52), '~', (2161, -69.5)], st='erzsebet', fl=3, fo=(2175, -50)),
 dict(id='uzsoki', nev='Uzsoki Utcai Kórház', hely=(4164, -2214), ut=[(4083, -2174), '~', (4205, -2204)], st='pavilon', fl=2, fo=(4215, -2200), hazak=[((4215, -2200), 'modern', 4), ((4170, -2150), 'uzsoki', 5), ((4200, -2140), 'uzsoki', 5)]),
 dict(id='bajcsy', nev='Bajcsy-Zsilinszky Kórház', hely=(8690, 2350), ut=[(8621, 2326), '~', (8673, 2451)], st='bajcsy', fl=3, fo=(8650, 2450), hazak=[((8650, 2450), 'feher', 6), ((8740, 2290), 'modern', 4), ((8780, 2330), 'modern', 3)]),
 dict(id='jahn', nev='Jahn Ferenc Dél-pesti Kórház', hely=(6480, 8330), big=1, ut=[(6289, 8367), '~', (6424, 8381)], st='jahn', fl=3, fo=(6464, 8365), hazak=[((6464, 8365), 'jahn', 9), ((6590, 8170), 'jahn', 5), ((6600, 8205), 'jahn', 5)]),
 dict(id='margit', nev='Szent Margit Kórház', hely=(-1213, -4360), ut=[(-1166, -4275), '~', (-1225, -4432)], st='istvan', fl=3, fo=(-1240, -4447), hazak=[((-1235, -4380), 'narancs', 6)]),
 dict(id='karolyi', nev='Károlyi Sándor Kórház', hely=(4290, -6470), ut=[(4234, -6505), '~', (4287, -6450)], st='karolyi', fl=2, fo=(4300, -6480), hazak=[((4300, -6480), 'karolyi', 3)]),
 dict(id='csepel', nev='Csepeli Weiss Manfréd Kórház', hely=(985, 8350), ut=[(932, 8382), '~', (962, 8349)], st='karolyi', fl=3, fo=(935, 8340)),
 dict(id='flor', nev='Flór Ferenc Kórház, Kistarcsa', hely=(15560, -4330), r=230, ut=['~', (15594, -4359)], st='flor', fl=2, fo=(15600, -4330), hazak=[((15560, -4345), 'flor', 4), ((15625, -4430), 'flor', 3), ((15600, -4330), 'flor', 3)]),
 dict(id='koranyi', nev='Országos Korányi Intézet', hely=(-7560, -2200), r=260, ut=['~', (-7517, -2101)], st='koranyi', fl=2, fo=(-7530, -2130), hazak=[((-7530, -2130), 'koranyi', 4), ((-7630, -2215), 'koranyi', 4), ((-7580, -2170), 'koranyi', 3)]),
]
LAPOS = {'honved', 'kutvolgyi', 'modern', 'imre', 'baleseti', 'uzsoki', 'jahn', 'flor', 'margit'}  # lapos tetős homlokzatok
log = lambda *a: print(*a, flush=True)

def world(col): return shapely.transform(shapely.from_wkb(col.to_numpy(zero_copy_only=False)), lambda a: np.column_stack(xz(a[:, 0], a[:, 1])))
def resample(p, step):
    p = np.asarray(p, float); c = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); n = max(3, round(c[-1] / step)); s = np.linspace(0, c[-1], n + 1); return np.column_stack([np.interp(s, c, p[:, 0]), np.interp(s, c, p[:, 1])]), float(c[-1]), n
def egyenget(p):
    """Az oda-vissza megtett zsákdarabok levágása: a behajtó sehol sem fordulhat vissza önmagába."""
    q = resample(p, 1)[0]
    for _ in range(6):
        c = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); best = (0, 0, 0)
        for i in range(len(q)):
            a = c[i + 1:] - c[i]; r = np.hypot(*(q[i + 1:] - q[i]).T); ok = (a > 3.5) & (a < 34) & (r < .45 * a)
            if ok.any(): j = int(np.where(ok, a - r, -1).argmax()); best = max(best, (float(a[j] - r[j]), i, i + 1 + j))
        if not best[2]: break
        q = resample(np.vstack([q[:best[1] + 1], q[best[2]:]]), 1)[0]
    return q
def smooth(p):
    q = resample(egyenget(p), 1.5)[0]
    for _ in range(9): q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25
    return q

def ajto(p, end, tav=7.0, kell=8.5):
    """Ha a belső út vége messze van az épülettől, a leadóhely a legközelebbi hosszabb fal elé kerül."""
    c = np.array(shapely.geometry.polygon.orient(p.simplify(.7), 1).exterior.coords)[:, :2]; best = None
    for a, b in zip(c[:-1], c[1:]):
        L = np.hypot(*(b - a))
        if L < 6.5: continue
        u = (b - a) / L; n = np.array([u[1], -u[0]]); t = min(max((end - a) @ u, 3.2), L - 3.2); w = a + u * t; f = (end - w) @ n; r = np.hypot(*(end - w))
        if f > .5 and (best is None or r < best[0]): best = (r, w + n * tav)
    return [tuple(best[1])] if best and best[0] > kell else []

def vonalak(d, E):
    """A behajtók nyomvonala: a valódi belső utak gráfján a legrövidebb út a megadott pontok között."""
    T = pq.read_table(d + '/seg.parquet', columns=['subtype', 'class', 'geometry']); ok = np.array([a == 'road' and b not in ('footway', 'steps', 'cycleway', 'path', 'pedestrian', 'bridleway', 'motorway', 'trunk') for a, b in zip(T['subtype'].to_pylist(), T['class'].to_pylist())])
    HG = world(pq.read_table(d + '/koz/building.parquet', columns=['geometry'])['geometry']); ht = STRtree(HG)
    G = world(T['geometry'])[ok]; tr = STRtree(G); net = np.array([LineString(e['P']) for e in E], dtype=object); nt = STRtree(net); out = {}
    for k in K:
        if not k['ut']: continue
        U = list(k['ut'])
        if '~' not in U: out[k['id']] = smooth(U); continue
        i = U.index('~'); end = np.array(U[i + 1]); X, Z = k['hely']; R = 420; g = [np.array(q.coords)[:, :2] for q in G[tr.query(shapely.box(X - R, Z - R, X + R, Z + R))]]; A = C.defaultdict(list); key = lambda p: (round(p[0], 1), round(p[1], 1))
        for q in g:
            for a, b in zip(q[:-1], q[1:]):
                n = max(1, int(np.hypot(*(b - a)) / 3)); w = [a + (b - a) * t for t in np.linspace(0, 1, n + 1)]
                for u, v in zip(w[:-1], w[1:]): L = float(np.hypot(*(v - u))); A[key(u)].append((key(v), L)); A[key(v)].append((key(u), L))
        V = np.array(list(A)); e0 = tuple(V[np.hypot(*(V - end).T).argmin()]); D, P, H = {e0: 0}, {}, [(0, e0)]; goal = None
        s0 = tuple(V[np.hypot(*(V - np.array(U[0])).T).argmin()]) if i else None; near = set(map(tuple, V[shapely.distance(shapely.points(V), shapely.union_all(net[nt.query(shapely.box(X - R, Z - R, X + R, Z + R))])) < 2.5])) if not i else ()
        while H:
            c, u = heapq.heappop(H)
            if c > D[u]: continue
            if u == s0 or u in near: goal = u; break
            for v, L in A[u]:
                if c + L < D.get(v, 1e9): D[v] = c + L; P[v] = u; heapq.heappush(H, (c + L, v))
        if goal is None: log('NINCS ÚT', k['id'], len(V)); continue
        w = [goal]
        while w[-1] != e0: w.append(P[w[-1]])
        if i and np.hypot(*(np.array(w[0]) - U[0])) > 1.5: w = [tuple(U[0])] + w
        if np.hypot(*(np.array(w[-1]) - end)) > .5: w.append(tuple(end))
        w += ajto(max(shapely.get_parts(HG[ht.nearest(Point(k['fo']))]), key=lambda q: q.area), np.array(w[-1])); out[k['id']] = smooth(w); log(k['id'], 'behajtó', round(LineString(w).length), 'm, a belső úttól', round(float(np.hypot(*(np.array(e0) - end))), 1), 'm')
    return out

def utak(D, d):
    """Bekötés az úthálózatba: a közút felvágása a kapunál, majd a behajtó élei."""
    E, pos, y = D['E'], D['pos'], D['y']; top = max(pos) + 1; T, W = D['T'], WORLD
    def ground(x, z): fx, fz = (x - W['minX']) / 40, (z - W['minZ']) / 40; i, j = int(fx), int(fz); u, v = fx - i, fz - j; return max(6.2, (T[j, i] * (1 - u) + T[j, i + 1] * u) * (1 - v) + (T[j + 1, i] * (1 - u) + T[j + 1, i + 1] * u) * v)
    for id_, p in vonalak(d, E).items():
        s = p[0]; best = None
        for e in E:
            if e['k'] in ('highway', 'half', 'ramp', 'drive') or e['tun'] or abs(e['P'][0][0] - s[0]) > 900 or abs(e['P'][0][1] - s[1]) > 900: continue
            for i, r in enumerate(np.hypot(*(e['P'] - s).T)):
                if best is None or r < best[0]: best = (r, e, i)
        r, e, i = best; n = e['n']; en = i <= 1 and 'u' or i >= n - 1 and 'v'
        if en: node = e[en]
        else:
            node = top; top += 1; pos[node] = e['P'][i].copy(); y[node] = float(e['Y'][i]); f = dict(e); Y = e['Y'].copy()
            for q in (i - 1, i + 1): Y[q] = Y[i]
            for a, b in ((i - 2, i - 3), (i + 2, i + 3)):
                if 0 < a < n and 0 <= b <= n: Y[a] = (Y[i] + Y[b]) / 2
            ds = e['len'] / n; Zb = [(z * e['len'], l) for z, l in e['zeb'] or []]; q0 = ds * i; f['zeb'] = [((z - q0) / (e['len'] - q0), l) for z, l in Zb if z > q0]; e['zeb'] = [(z / q0, l) for z, l in Zb if z < q0]; f.update(u=node, P=e['P'][i:], Y=Y[i:], fl=e['fl'][i:], n=n - i, len=ds * (n - i)); e.update(v=node, P=e['P'][:i + 1], Y=Y[:i + 1], fl=e['fl'][:i + 1], n=i, len=ds * i); E.append(f)
        k = next(k for k in K if k['id'] == id_); p[0] = pos[node]; P, L, n = resample(egyenget(p), 5); ds = L / n; Y = np.array([ground(*q) for q in P]); Y[0] = y[node]; tail = max(2, math.ceil(14 / ds)); Y[-tail:] = Y[-1]
        lim = np.array([.004 if q < 10 / ds or q >= n - tail else .085 for q in range(n)]) * ds
        for q in range(1, n + 1): Y[q] = min(max(Y[q], Y[q - 1] - lim[q - 1]), Y[q - 1] + lim[q - 1])
        for _ in range(4): Y[2:n - tail] = Y[2:n - tail] * .5 + (Y[1:n - tail - 1] + Y[3:n - tail + 1]) * .25
        end = top; top += 1; pos[end] = np.round(P[-1], 1); y[end] = float(Y[-1]); E.append(dict(e, u=node, v=end, P=P, Y=Y, fl=np.zeros(n + 1, np.uint8), n=n, len=L, k='drive', cls=0, ow=False, name=k['nev'].split(' – ')[0] + ', behajtó', spd=20, tun=False, br=False, alagut=False, lvl=0, zeb=None, dual=False, ring=None, half=3.1, sav=2, walk=0, wl=0)); log(' ', id_, 'bekötve:', e['name'], round(r, 1), 'm;', round(L), 'm, szintkülönbség', round(float(Y[-1] - Y[0]), 1))

def roof(p):
    """A kontytetők téglalapjai: [közép x, z, fél hossz, fél szélesség, irány]; együtt lefedik az alaprajzot."""
    r = np.array(p.minimum_rotated_rectangle.exterior.coords); v = r[1] - r[0]; a = math.atan2(v[1], v[0]); q = affinity.rotate(p, -a, origin=(0, 0), use_radians=True); c = np.array(q.exterior.coords)[:-1]
    def cuts(t):
        o = []
        for s in sorted(t):
            if o and s - o[-1][-1] < 1.6: o[-1].append(s)
            else: o.append([s])
        return [o[0][0], *[float(np.mean(g)) for g in o[1:-1]], o[-1][-1]]
    X, Z = cuts(c[:, 0]), cuts(c[:, 1]); n, m = len(X) - 1, len(Z) - 1
    if n < 1 or m < 1 or n * m > 900: return None
    q_ = q.buffer(.1); I = np.array([[q_.intersection(shapely.box(X[i], Z[j], X[i + 1], Z[j + 1])).area / ((X[i + 1] - X[i]) * (Z[j + 1] - Z[j])) > .8 for j in range(m)] for i in range(n)]); left = I.copy(); w, h = np.diff(X), np.diff(Z); out = []
    while (left * np.outer(w, h)).sum() > 6 and len(out) < 9:
        best = (0, None)
        for i in range(n):
            ok = np.ones(m, bool)
            for i2 in range(i, n):
                ok &= I[i2]; j = 0
                while j < m:
                    if not ok[j]: j += 1; continue
                    j2 = j
                    while j2 + 1 < m and ok[j2 + 1]: j2 += 1
                    g = (left[i:i2 + 1, j:j2 + 1] * np.outer(w[i:i2 + 1], h[j:j2 + 1])).sum() + 1e-3 * (X[i2 + 1] - X[i]) * (Z[j2 + 1] - Z[j])
                    if g > best[0]: best = (g, (i, i2 + 1, j, j2 + 1))
                    j = j2 + 1
        if best[1] is None: break
        i, i2, j, j2 = best[1]; left[i:i2, j:j2] = False; L, B = X[i2] - X[i], Z[j2] - Z[j]
        if min(L, B) < 2.5: continue
        cx, cz = (X[i] + X[i2]) / 2, (Z[j] + Z[j2]) / 2; t = a if L >= B else a + math.pi / 2; out.append([round(cx * math.cos(a) - cz * math.sin(a), 1), round(cx * math.sin(a) + cz * math.cos(a), 1), round(max(L, B) / 2, 1), round(min(L, B) / 2, 1), round(t, 3)])
    return out or None

def epuletek(d):
    T = pq.read_table(d + '/koz/building.parquet', columns=['geometry', 'names', 'num_floors']); G = world(T['geometry']); tr = STRtree(G); fl = T['num_floors'].to_pylist(); nm = [(q or {}).get('primary') for q in T['names'].to_pylist()]
    L = pq.read_table(d + '/landuse.parquet', columns=['geometry', 'class']); lk = np.array([c == 'hospital' for c in L['class'].to_pylist()]); LG = [q for g in world(L['geometry'])[lk] for q in shapely.get_parts(g) if q.geom_type == 'Polygon']; vo = vonalak(d, pickle.load(open(d + '/szint.pkl', 'rb'))['E']); out = []
    for k in K:
        h = Point(k['hely']); A = [q for q in LG if q.distance(h) < 1]; area = max(A, key=lambda q: q.area) if A and not k.get('csak') else h.buffer(k.get('r', 60)); area = area.intersection(h.buffer(k.get('r', 330)))
        near = lambda c: int(tr.nearest(Point(c))); ids = [near(c) for c in k['csak']] if k.get('csak') else [int(i) for i in tr.query(area, predicate='intersects') if G[i].intersection(area).area > .6 * G[i].area]; v = LineString(vo[k['id']]) if k['id'] in vo else None; B = []; ho = {near(c): (s, f) for c, s, f in k.get('hazak', [])}; fo = near(k['fo']); area_t = 0
        if fo not in ids: ids.append(fo); log('  fő épület pótolva', k['id'])
        done = []; V = {near(c): (np.array(a), np.array(b_), s, f) for c, a, b_, s, f in k.get('vag', [])}
        for i in sorted(ids, key=lambda i: -G[i].area):
            parts = list(shapely.get_parts(G[i])); low = []
            if i in V: # a magas tömb és az alacsony szárny szétvágása
                a, b_, *_ = V[i]; u = (b_ - a) / np.hypot(*(b_ - a)); w = np.array([-u[1], u[0]]); h_ = Polygon([a - u * 300, a + u * 300, a + u * 300 + w * 300, a - u * 300 + w * 300]); g = parts.pop(0); low = [r for r in shapely.get_parts(g.intersection(h_)) if r.geom_type == 'Polygon']; parts = [r for r in shapely.get_parts(g.difference(h_)) if r.geom_type == 'Polygon'] + low
            big = max(q.area for q in parts)
            for p in parts:
                if p.area < 45 or any(p.intersection(q).area > .4 * p.area for q in done): continue
                q = p.simplify(.7)
                if v is not None and i != fo and q.distance(v) < 2.6 and q.area < 160: continue
                if v is not None and q.distance(v) < 3.3:  # az út fölé nyúló rész levágva
                    w = max(shapely.get_parts(q.difference(v.buffer(3.6, cap_style='flat'))), key=lambda r: r.area); log('  levágva', k['id'], nm[i] or i, round(q.area - w.area)); q = w.simplify(.5)
                q = shapely.geometry.polygon.orient(q, 1); q = Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > 12]); done.append(p); st, f = ho.get(i, (k['st'], fl[i] or (k['fl'] if q.area > 220 else 1))); R = lambda c: [round(float(t), 1) for t in np.array(c)[:-1, :2].ravel()]
                if i not in ho and q.area < 130: st = 'pavilon'
                if any(p is r for r in low): st, f = V[i][2:]
                rf = roof(q) if q.area > 60 else None
                b = dict(p=[R(r.coords) for r in (q.exterior, *q.interiors)], f=int(f), s=st); area_t += q.area
                if i == fo and p.area == big: b['fo'] = 1
                if nm[i]: b['n'] = nm[i]
                if rf: b['r'] = rf
                B.append(b)
        if not any(b.get('fo') for b in B): min(B, key=lambda b: Polygon(np.array(b['p'][0]).reshape(-1, 2)).distance(Point(k['fo'])))['fo'] = 1
        c = area.simplify(3); o = dict(id=k['id'], n=k['nev'], t=k.get('tipus', 'hospital'), b=B)
        a, b_, a2, b2 = c.bounds; S = []  # a telep területe sávokban: ide nem kerül más ház
        for z in np.arange(b_, b2, 10):
            for q in shapely.get_parts(c.intersection(shapely.box(a, z, a2, z + 10))):
                if q.area > 20: x0, _, x1, _ = q.bounds; S.append([round(x0), round(z), round(x1), round(z + 10)])
        o['s'] = [] if k['id'] == 'marko' else S
        for q in ('child', 'big'):
            if k.get(q): o[q] = 1
        if v is not None: o['v'] = [round(float(t), 1) for t in v.coords[-1]]
        else: o['u'] = k['utca']
        out.append(o); log(k['id'], len(B), 'épület', round(area_t), 'm²; tető:', sum('r' in b for b in B), 'fő:', next((b.get('n', '-') for b in B if b.get('fo')), 'NINCS'))
    return out

if __name__ == '__main__':
    o = epuletek(sys.argv[1]); s = json.dumps(o, ensure_ascii=False, separators=(',', ':')); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/bp-korhaz.js')
    open(f, 'w').write('// Kórházak és mentőállomás: valódi alaprajzok. © OpenStreetMap közreműködők, Overture Maps; előállítás: tools/budapest/korhaz.py\nexport const KORHAZ = ' + s + ';\n'); log('data/bp-korhaz.js', len(s) // 1024, 'kB')
