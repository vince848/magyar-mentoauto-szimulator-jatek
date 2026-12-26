"""1. lépés: nyers útszakaszokból tiszta, játékhoz való gráf.  python halozat.py ADATMAPPA
Minden pálya, ág, kanyarodósáv és körforgalom a valódi vonalán marad; csak a kis körforgalom lesz egy csomópont (a valódi sugarával)."""
import sys, math, pickle, time, collections as C
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb, STRtree
from shapely.geometry import LineString, box
from kozos import *

RANK = dict(living_street=0, residential=1, unclassified=2, tertiary=3, secondary=4, primary=5, trunk=6, motorway=7)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:5.1f}]', *a, flush=True)
def cumlen(p): d = np.diff(p, axis=0); return np.concatenate([[0], np.cumsum(np.hypot(d[:, 0], d[:, 1]))])
def at(p, c, s):
    s = min(max(s, 0), c[-1]); i = min(max(int(np.searchsorted(c, s, 'right')) - 1, 0), len(p) - 2); t = (s - c[i]) / ((c[i + 1] - c[i]) or 1); return p[i] + (p[i + 1] - p[i]) * t
def cut(p, s0, s1):
    c = cumlen(p); m = (c > s0 + .05) & (c < s1 - .05); return np.vstack([at(p, c, s0), p[m], at(p, c, s1)])

class E:
    __slots__ = 'u v p cls link name ow lvl tun br spd dual ref dead len sav half zeb gap ring'.split()
    def __init__(s, **k):
        s.dual = False; s.dead = False
        for a, b in k.items(): setattr(s, a, b)
        s.len = float(cumlen(s.p)[-1])
    def copy(s, **k): d = {a: getattr(s, a) for a in 'u v p cls link name ow lvl tun br spd dual ref'.split()}; d.update(k); return E(**d)

def load(d):
    D = pq.read_table(d + '/div.parquet').to_pylist()
    bp = [wkb.loads(r['geometry']) for r in D if r['subtype'] == 'region' and (r['names'] or {}).get('primary') == 'Budapest'][0]
    city = shapely.transform(bp, lambda a: np.column_stack(xz(a[:, 0], a[:, 1]))); near = city.buffer(250)
    world = box(WORLD['minX'] + 60, WORLD['minZ'] + 60, WORLD['maxX'] - 60, WORLD['maxZ'] - 60)
    cols = ['subtype', 'class', 'subclass', 'names', 'connectors', 'level_rules', 'road_flags', 'access_restrictions', 'speed_limits', 'routes', 'geometry']
    R = [r for r in pq.read_table(d + '/seg.parquet', columns=cols).to_pylist() if r['subtype'] == 'road' and r['class'] in RANK]
    G = shapely.transform(shapely.from_wkb([r['geometry'] for r in R]), lambda a: np.column_stack(xz(a[:, 0], a[:, 1])))
    shapely.prepare(near); inn = shapely.intersects(near, G); inw = shapely.intersects(world, G)
    ids = {}; nid = lambda k: ids.setdefault(k, len(ids)); out = []; pos = {}; skip = C.Counter()
    for r, g, a, w in zip(R, G, inn, inw):
        k = RANK[r['class']]
        if not w or not (a or k >= 3): continue
        fl = [(v, x['between'] or [0, 1]) for x in r['road_flags'] or [] for v in x['values']]
        if any(v in ('is_under_construction', 'is_abandoned', 'is_indoor') for v, _ in fl): skip['építés alatt'] += 1; continue
        ow = 0; deny = False
        for x in r['access_restrictions'] or []:
            q = x['when'] or {}; mode = q.get('mode')
            if x['access_type'] != 'denied' or x.get('between') or q.get('during') or q.get('vehicle'): continue
            if mode and not set(mode) & {'vehicle', 'motor_vehicle', 'car'}: continue
            h = q.get('heading')
            if h == 'backward': ow = 1
            elif h == 'forward': ow = -1
            elif not q.get('using') and not q.get('recognized'): deny = True
        if deny and k <= 2: skip['behajtani tilos'] += 1; continue
        p = np.array(g.coords)[:, :2]; c = cumlen(p); L = c[-1]
        if L < .5: continue
        lv = [(x['value'], x['between'] or [0, 1]) for x in r['level_rules'] or []]; con = sorted((x['at'], x['connector_id']) for x in r['connectors'])
        sp = [x['max_speed']['value'] for x in r['speed_limits'] or [] if x['max_speed'] and not x['when']]
        name = (r['names'] or {}).get('primary') or ''; ref = next((x['ref'] for x in r['routes'] or [] if x.get('ref')), '')
        for (s0, a0), (s1, a1) in zip(con, con[1:]):
            if s1 - s0 < 1e-7: continue
            m = (s0 + s1) / 2; q = cut(p, s0 * L, s1 * L); hit = lambda b: b[0] - 1e-9 <= m <= b[1] + 1e-9
            lvl = next((v for v, b in lv if hit(b)), 0); tun = any(v == 'is_tunnel' and hit(b) for v, b in fl); br = any(v == 'is_bridge' and hit(b) for v, b in fl)
            # részleges szint: az él közepén lévő híd is számít
            if not lvl:
                for v, b in lv:
                    if min(b[1], s1) - max(b[0], s0) > 0 and (min(b[1], s1) - max(b[0], s0)) * L > 6: lvl = v
                for v, b in fl:
                    if min(b[1], s1) - max(b[0], s0) > 0: tun |= v == 'is_tunnel' and lvl < 0; br |= v == 'is_bridge' and lvl > 0
            u, v = nid(a0), nid(a1)
            i0 = shapely.contains_xy(world, q)
            if not i0.all():  # a térkép szélén elvágjuk
                if not i0.any() or not (i0[0] or i0[-1]) or (i0[0] and i0[-1]): 
                    if not (i0[0] and i0[-1]): continue
                else:
                    w = shapely.intersection(LineString(q), world); w = max(getattr(w, 'geoms', [w]), key=lambda o: o.length); w = np.array(w.coords)
                    if len(w) < 2 or w.shape[1] != 2: continue
                    if np.hypot(*(w[0] - q[0])) > 1 and np.hypot(*(w[-1] - q[-1])) > 1: w = w[::-1]
                    if i0[0]: v = nid(('szél', a0, a1))
                    else: u = nid(('szél', a0, a1))
                    q = w
            if ow == -1: q = q[::-1]; u, v = v, u
            out.append(E(u=u, v=v, p=q, cls=k, link=r['subclass'] == 'link', name=name, ow=ow != 0, lvl=lvl, tun=tun, br=br, spd=sp[0] if sp else 0, ref=ref)); pos[u] = q[0]; pos[v] = q[-1]
    log('nyers élek', len(out), 'csomópont', len(pos), dict(skip)); return out, pos, city, world

class Graph:
    def __init__(s, edges, pos): s.E = edges; s.pos = {k: np.array(v, float) for k, v in pos.items()}; s.next = max(s.pos) + 1
    def alive(s): s.E = [e for e in s.E if not e.dead]; return s.E
    def inc(s):
        I = C.defaultdict(list)
        for e in s.alive(): I[e.u].append(e); (I[e.v].append(e) if e.v != e.u else None)
        return I
    def snap(s):
        """Az élek végpontjait a csomópontokhoz igazítja, az elmozdulást simán eloszlatja."""
        for e in s.alive():
            a, b = s.pos[e.u] - e.p[0], s.pos[e.v] - e.p[-1]
            if abs(a).max() < 1e-6 and abs(b).max() < 1e-6: continue
            c = cumlen(e.p); L = c[-1]; f = lambda x: np.clip(1 - x / max(1, min(60, L)), 0, 1)[:, None]
            e.p = e.p + a * f(c) + b * f(L - c); e.p[0] = s.pos[e.u]; e.p[-1] = s.pos[e.v]; e.len = float(cumlen(e.p)[-1])
    def chain(s, keep=lambda n: False):
        """Kettes fokú csomópontok kiiktatása."""
        I = s.inc(); done = 0
        for n in list(I):
            L = [e for e in I[n] if not e.dead]
            if len(L) != 2 or keep(n): continue
            a, b = L
            if a is b or a.u == a.v or b.u == b.v or (a.cls, a.link, a.ow, a.lvl, a.tun, a.br, a.dual) != (b.cls, b.link, b.ow, b.lvl, b.tun, b.br, b.dual) or (a.name != b.name and a.name and b.name): continue
            if a.ow:
                if a.v != n: a, b = b, a
                if a.v != n or b.u != n: continue
                pa, pb = a.p, b.p; u, v = a.u, b.v
            else:
                pa = a.p if a.v == n else a.p[::-1]; pb = b.p if b.u == n else b.p[::-1]; u = a.u if a.v == n else a.v; v = b.v if b.u == n else b.u
            if u == v and a.len + b.len < 120: continue
            q = a.copy(u=u, v=v, p=np.vstack([pa, pb[1:]]), name=a.name or b.name, spd=max(a.spd, b.spd), ref=a.ref or b.ref); a.dead = b.dead = True; s.E.append(q); done += 1
            for w, old in ((u, a), (v, b)): I[w] = [e for e in I[w] if not e.dead] + [q]
        s.alive(); return done
    def merge_nodes(s, groups):
        M = {}
        for g, p in groups:
            k = g[0]; s.pos[k] = np.array(p)
            for n in g: M[n] = k
        for e in s.E: e.u = M.get(e.u, e.u); e.v = M.get(e.v, e.v)

class UF:
    def __init__(s): s.p = {}
    def f(s, a):
        while s.p.setdefault(a, a) != a: s.p[a] = s.p[s.p[a]]; a = s.p[a]
        return a
    def j(s, a, b): s.p[s.f(a)] = s.f(b)

def sample(e, step=10):
    n = max(2, int(e.len / step) + 1); c = cumlen(e.p); S = np.linspace(0, c[-1], n); i = np.clip(np.searchsorted(c, S, 'right') - 1, 0, len(e.p) - 2)
    t = ((S - c[i]) / np.where(c[i + 1] - c[i] > 0, c[i + 1] - c[i], 1))[:, None]; q = e.p[i] + (e.p[i + 1] - e.p[i]) * t; a = np.gradient(q, axis=0); a /= np.maximum(np.hypot(a[:, 0], a[:, 1]), 1e-9)[:, None]; return S, q, a

def key(e): return e.name or e.ref or f'#{e.cls}'
def dedupe(g, tol=13):
    """Azonos végpontú, egymáson futó élek egyesítése; hurkok törlése."""
    B = C.defaultdict(list); k = 0
    for e in g.alive():
        if e.u == e.v:
            q = e.p; c = np.abs(q - q.mean(0)).max()
            if e.len < 60 or c < 14: e.dead = True; k += 1; continue
        B[(min(e.u, e.v), max(e.u, e.v))].append(e)
    for l in B.values():
        if len(l) < 2: continue
        l.sort(key=lambda e: (-e.dual, -e.cls, e.link, e.len))
        for i, a in enumerate(l):
            if a.dead: continue
            for b in l[i + 1:]:
                if b.dead or a.lvl != b.lvl and not (a.dual and b.dual): continue
                A, Bq = LineString(a.p), LineString(b.p)
                if A.hausdorff_distance(Bq) > (tol if a.dual and b.dual else max(9, min(tol, a.len * .25))): continue
                same = a.u == b.u
                if a.ow and (not b.ow or not same): a.ow = False
                a.name = a.name or b.name; a.br |= b.br; a.tun |= b.tun; a.lvl = max(a.lvl, b.lvl, key=abs); a.spd = max(a.spd, b.spd); b.dead = True; k += 1
    g.alive(); return k

def reach(I, a, b, lim, skip=None, directed=True):
    """Legrövidebb út hossza a → b (lim-ig)."""
    import heapq
    D = {a: 0}; H = [(0, a)]
    while H:
        d, n = heapq.heappop(H)
        if n == b: return d
        if d > D[n] or d > lim: continue
        for e in I[n]:
            if e.dead or e is skip: continue
            if e.u == n: m = e.v
            elif not e.ow or not directed: m = e.u
            else: continue
            q = d + e.len
            if q < D.get(m, 1e18) and q <= lim: D[m] = q; heapq.heappush(H, (q, m))
    return 1e18

def levels(g):
    """Különszintű keresztezések pontjai: körülöttük óvatosabb az összevonás."""
    L = g.alive(); G = np.array([LineString(e.p) for e in L], dtype=object); a, b = STRtree(G).query(G, predicate='intersects'); P = []
    for i, j in zip(a, b):
        if i < j and L[i].lvl != L[j].lvl:
            sh = [g.pos[q] for q in {L[i].u, L[i].v} & {L[j].u, L[j].v}]; P += [p for p in shapely.get_coordinates(G[i].intersection(G[j]))[:4] if not any(np.hypot(*(p - q)) < 42 for q in sh)]
    return STRtree(shapely.points(P))
def squeeze(g, r, X=None):
    """Rövid összekötők elhagyása: az egymáshoz túl közeli csomópontok egyesítése."""
    I = g.inc(); deg = {n: len(l) for n, l in I.items()}; U = UF(); ext = {}; nn = list(I); near = {nn[i] for i in X.query(shapely.points([g.pos[n] for n in nn]), predicate='dwithin', distance=60)[0]} if X else set()
    for e in sorted(g.E, key=lambda e: e.len):
        lim = r if not (e.lvl or e.tun or e.br) else r * .5; hot = e.u in near and e.v in near; lim = min(lim, 7) if hot and (e.link or e.cls >= 3) else lim
        if e.u == e.v or e.len > lim or (deg[e.u] < 3 and deg[e.v] < 3 and e.len > 9): continue
        a, b = U.f(e.u), U.f(e.v)
        if a == b: continue
        A, B = ext.get(a, [g.pos[a]]), ext.get(b, [g.pos[b]]); q = np.array(A + B)
        if np.hypot(*(q.max(0) - q.min(0))) > r * 2: continue
        U.j(a, b); ext[U.f(a)] = A + B
    G = C.defaultdict(list)
    for n in I: G[U.f(n)].append(n)
    wt = lambda n: sum(1 + 3 * e.cls for e in I[n]); L = [(l, np.average([g.pos[n] for n in l], axis=0, weights=[wt(n) for n in l])) for l in G.values() if len(l) > 1]
    g.merge_nodes(L); g.snap(); return len(L) + dedupe(g)

def korok(g):
    """Szabályos kör alakú hurkok, amelyeknél az adatból hiányzik az egyirányúság: körforgalom, az óramutatóval ellentétes járással."""
    from shapely.ops import polygonize
    L = [e for e in g.alive() if e.len < 130 and e.cls < 6]; G = [LineString(e.p) for e in L]; T = STRtree(G); I = g.inc(); n = m = 0
    for F in polygonize(G):
        if not 40 < F.area < 4200 or F.interiors or 4 * math.pi * F.area / F.length ** 2 < .93: continue
        z = shapely.get_coordinates(shapely.line_interpolate_point(F.exterior, np.arange(0, F.length, 1.0))); c = z.mean(0); d = np.hypot(*(z - c).T)
        if np.percentile(np.abs(d / d.mean() - 1), 90) > .07: continue
        R = [L[i] for i in T.query(F.exterior, predicate='intersects') if F.exterior.buffer(.05).contains(G[i])]; ns = {k for e in R for k in (e.u, e.v)}
        if len({id(f) for k in ns for f in I[k]} - {id(e) for e in R}) < 2: continue
        for e in R:
            a, b = e.p[0] - c, e.p[min(1, len(e.p) - 1)] - c
            if a[0] * b[1] - a[1] * b[0] > 0 and not e.ow: e.p = e.p[::-1]; e.u, e.v = e.v, e.u
            m += not e.ow; e.ow = e.ring = True; e.link = False
        n += 1
    log('kör alakú körforgalom', n, 'pótolt egyirányúság', m)

def rounds(g):
    """Kis körforgalmak: zárt egyirányú hurok → egy csomópont (round = sugár)."""
    out = {}; I = g.inc(); nxt = lambda e: [f for f in I[e.v] if f.u == e.v and f.ow and not f.link]
    seen = set()
    for e in g.E:
        if not e.ow or e.link or e.dual or id(e) in seen or e.len > 90: continue
        path = [e]; L = e.len
        while path[-1].v != e.u and len(path) < 14 and L < 260:
            c = path[-1]; h = c.p[-1] - c.p[-2]; h = h / (np.hypot(*h) or 1); best = None
            for f in nxt(c):
                k = f.p[1] - f.p[0]; k = k / (np.hypot(*k) or 1); turn = h[0] * k[1] - h[1] * k[0]; dot = h @ k
                sc = math.atan2(turn, dot)  # balra (negatív) kanyarodik tovább a körpályán
                if sc < .35 and (best is None or sc < best[0]): best = (sc, f)
            if not best: break
            path.append(best[1]); L += best[1].len
        if path[-1].v != e.u or L > 260 or L < 18: continue
        q = np.vstack([f.p for f in path]); c = (q.max(0) + q.min(0)) / 2; d = np.hypot(*(q - c).T); R = d.mean()
        if d.std() > R * .24 or abs(L - 2 * math.pi * R) > L * .25: continue
        z = shapely.get_coordinates(shapely.line_interpolate_point(LineString(q), np.arange(0, L, 1.0))); c = z.mean(0); d = np.hypot(*(z - c).T); R = d.mean(); t = np.diff(np.vstack([z, z[:4]])[::3], axis=0); a = np.arctan2(t[:, 1], t[:, 0]); turn = np.abs((np.diff(a) + np.pi) % (2 * np.pi) - np.pi).max()
        ring = np.percentile(np.abs(d / R - 1), 90); thru = 0  # két osztott út metszéspontja is zárt négyszög: ott a kívülről jövő forgalom egyenesen halad tovább a belső darabon
        for f in path:
            k = f.p[1] - f.p[0]; k = k / np.hypot(*k); thru += any(g_ not in path and g_.v == f.u and (lambda h: h @ k / np.hypot(*h))(g_.p[-1] - g_.p[-2]) > .95 and g_.cls >= 2 for g_ in I[f.u])
        if ring > .13 or thru > 1: continue
        for f in path: seen.add(id(f))
        out[frozenset(f.u for f in path)] = (path, c, R)
    U = []; big = 0; rnd = {}
    for ns, (path, c, R) in out.items():
        if R > 14: big += 1; continue
        ns = sorted(ns); U.append((ns, c)); rnd[ns[0]] = float(R)
        for f in path: f.dead = True
    g.alive(); g.merge_nodes(U); g.snap(); log('körforgalom: kicsi', len(U), 'nagy', big); return rnd

def cross(g):
    """Azonos szintű metszések: csomópont. Eltérő szintűek listája (alsó, felső)."""
    for it in range(5):
        L = g.alive(); G = np.array([LineString(e.p) for e in L], dtype=object); T = STRtree(G); a, b = T.query(G, predicate='intersects'); S = C.defaultdict(list); n = 0; over = []
        for i, j in zip(a, b):
            if i >= j: continue
            e, f = L[i], L[j]; X = G[i].intersection(G[j]); sh = [g.pos[q] for q in {e.u, e.v} & {f.u, f.v}]
            for p in shapely.get_coordinates(X)[:6]:
                if any(np.hypot(*(p - q)) < 7 for q in sh): continue
                se, sf = G[i].project(shapely.Point(p)), G[j].project(shapely.Point(p))
                if e.lvl != f.lvl: over.append((e, f, p, se, sf)); continue
                k = g.next; g.next += 1; g.pos[k] = p; n += 1; S[i].append((se, k)); S[j].append((sf, k))
        for i, l in S.items():
            e = L[i]; l.sort(); e.dead = True; pts = [(0, e.u)] + l + [(e.len, e.v)]
            for (s0, u), (s1, v) in zip(pts, pts[1:]):
                if s1 - s0 > .3: g.E.append(e.copy(u=u, v=v, p=cut(e.p, s0, s1)))
                else: g.merge_nodes([([u, v], g.pos[u])])
        log('  azonos szintű metszés', n, 'szintbeli keresztezés', len(over))
        if not n: break
        g.snap(); squeeze(g, 5, levels(g))
    return over

def connect(g, dirs=True):
    """Összefüggőség: a leszakadt darabok elhagyása, a menetirány szerint csapdába ejtő utcák kétirányúvá tétele."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    L = g.alive(); ids = {n: i for i, n in enumerate(sorted({n for e in L for n in (e.u, e.v)}))}; N = len(ids)
    def comp(strong):
        u, v = [], []
        for e in L:
            a, b = ids[e.u], ids[e.v]; u.append(a); v.append(b)
            if not e.ow or not strong: u.append(b); v.append(a)
        return cc(coo_matrix((np.ones(len(u)), (u, v)), (N, N)), directed=True, connection='strong' if strong else 'weak')[1]
    w = comp(False); big = np.bincount(w).argmax(); drop = 0
    for e in L:
        if w[ids[e.u]] != big: e.dead = True; drop += 1
    L = g.alive(); fix = 0
    for it in range(40 if dirs else 0):
        s = comp(True); big = np.bincount(s).argmax(); ch = 0
        for e in L:
            a, b = s[ids[e.u]] == big, s[ids[e.v]] == big
            if e.ow and a != b: e.ow = False; ch += 1
        fix += ch
        if not ch: break
    if not dirs: return
    log('leszakadt él', drop, 'kétirányúsított csapda', fix, 'erősen összefüggő', round(float((s == big)[[ids[n] for e in L for n in (e.u, e.v)]].mean()), 4)); return drop, fix

def smooth(g):
    for e in g.alive():
        q = shapely.get_coordinates(shapely.simplify(LineString(e.p), .35)); e.p = q; e.len = float(cumlen(q)[-1])

# ───────── valódi szerkezet: semmit nem von össze ─────────
def savszam(d):
    """Sávok száma név szerint, a hidak és felüljárók OSM-címkéiből (pályánként)."""
    N = C.defaultdict(C.Counter)
    for r in pq.read_table(d + '/koz/infrastructure.parquet', columns=['subtype', 'source_tags', 'names']).to_pylist():
        t = dict(r['source_tags'] or []) if r['subtype'] == 'bridge' else {}
        if not str(t.get('lanes', '')).isdigit() or t.get('highway') not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'): continue
        for k in {(r['names'] or {}).get('primary'), t.get('ref')} - {None, ''}: N[k, t.get('oneway') == 'yes'][int(t['lanes'])] += 1
    return {k: v.most_common(1)[0][0] for k, v in N.items()}
# ismert főutak pályánkénti sávszáma, ahol híd nem árulja el
UTAK = {'Váci út': 3, 'Hungária körút': 3, 'Könyves Kálmán körút': 3, 'Róbert Károly körút': 3, 'Budaörsi út': 3, 'Kerepesi út': 3, 'Üllői út': 3, 'Rákóczi út': 3, 'Szentendrei út': 3, 'Árpád híd': 3, 'Kacsóh Pongrác út': 3, 'Szerémi út': 2, 'Dózsa György út': 2,
        'Bajcsy-Zsilinszky út': 3, 'Hegyalja út': 2, 'Alkotás utca': 2, 'Budapest körút': 2, 'Nagykőrösi út': 3, 'Soroksári út': 2, 'Margit híd': 2, 'Flórián tér': 3, 'Ferihegyi repülőtérre vezető út': 2}
KETIRANYU = {'Erzsébet híd': 6, 'Kossuth Lajos utca': 4, 'Rákóczi út': 6, 'Attila út': 4, 'Szabad sajtó út': 6, 'Krisztina körút': 4, 'Nyugati téri felüljáró': 2}
def sampleall(L, step=8):
    P, H, W, S = [], [], [], []
    for i, e in enumerate(L): s, q, a = sample(e, step); P.append(q); H.append(a); W.append(np.full(len(q), i)); S.append(s)
    return np.vstack(P), np.vstack(H), np.concatenate(W), np.concatenate(S)
HB = {1: 3.7, 2: 4.0, 3: 5.7, 4: 7.4, 6: 10.6}; HM = {1: 2.3, 2: 3.1, 3: 4.6, 4: 6.1, 6: 9.0}  # egy pálya fél szélessége és legkisebb elfogadható értéke
def szelesseg(g, d):
    """Sávszám és szélesség; a szomszéd pálya valódi távolsága a felső korlát. dual: bal oldalán a szembejövő pálya fut."""
    N = savszam(d); L = g.alive()
    for e in L:
        fast = e.cls >= 6 and not e.link
        if e.link: n = N.get((e.name, True), 1) if e.name and e.cls >= 4 and e.len > 60 else 1; n = min(n, 2) if e.ow else 2
        elif e.ow: n = N.get((e.name, True)) or UTAK.get(e.name) or N.get((e.ref, True)) or (2 if e.cls >= 4 else 1)
        elif 'felüljáró' in e.name or 'híd' in e.name: n = N.get((e.name, False)) or KETIRANYU.get(e.name) or 2
        else: n = KETIRANYU.get(e.name) or (N.get((e.name, False), 2) if e.cls >= 4 else 2)
        e.sav = 6 if n > 4 else {5: 4}.get(n, n); e.half = (1.86 * e.sav + .55 if fast else HB[e.sav] if e.ow else {2: 4.6 if e.cls < 5 else 4.9, 3: 5.6, 4: 7.0, 6: 10.4}.get(e.sav, 4.6))
        if e.ow and e.link and e.sav == 1: e.half = 3.0
        if e.ow and e.sav == 1 and not e.link and e.cls >= 3: e.half = 3.4
        e.sav = min(e.sav, 3) if e.ow else e.sav
    P, H, W, S = sampleall(L); G = np.array([LineString(e.p) for e in L], dtype=object); T = STRtree(G); a, b = T.query(shapely.points(P), predicate='dwithin', distance=44); m = W[a] != b; a, b = a[m], b[m]
    s = shapely.line_locate_point(G[b], shapely.points(P[a])); ln = np.array([e.len for e in L]); m = (s > .5) & (s < ln[b] - .5); a, b, s = a[m], b[m], s[m]; q0, q1 = (shapely.get_coordinates(shapely.line_interpolate_point(G[b], np.clip(s + k, 0, ln[b]))) for k in (-2, 2)); q = shapely.get_coordinates(shapely.line_interpolate_point(G[b], s))
    t = q1 - q0; t /= np.maximum(np.hypot(*t.T), 1e-9)[:, None]; r = q - P[a]; h = H[a]; dot = (t * h).sum(1); dist = np.hypot(*r.T); left = r[:, 0] * h[:, 1] - r[:, 1] * h[:, 0]; lv = np.array([e.lvl for e in L]); same = lv[W[a]] == lv[b]
    end = np.minimum(S[a], ln[W[a]] - S[a])  # a csomópontok közelében az utak úgyis összeérnek
    ow = np.array([e.ow for e in L]); cl = np.array([e.cls for e in L]); par = same & (dot < -.9) & ow[W[a]] & ow[b] & (left > 2) & (abs(left) > dist * .8) & (dist < np.where(cl[W[a]] >= 4, 44, 30)); K = [key(e) for e in L]
    hit = np.zeros(len(P), bool); ok = np.array([K[i] == K[j] or abs(cl[i] - cl[j]) <= 1 for i, j in zip(W[a[par]], b[par])], bool); hit[a[par][ok]] = True; share = np.bincount(W, hit, len(L)) / np.bincount(W, minlength=len(L))
    for e, x in zip(L, share): e.dual = bool(e.ow and x > .45)
    m = same & (abs(dot) > .94) & (end > 22) & (abs(left) > dist * .85); lim = {}
    for i, j, x in zip(W[a[m]], b[m], dist[m]):
        k = (min(i, j), max(i, j)); lim.setdefault(k, []).append(x)
    n = 0
    for _ in range(4):
        for (i, j), x in lim.items():
            e, f = L[i], L[j]; x = float(np.percentile(x, 15)); over = e.half + f.half + .35 - x
            if over <= 0 or len(lim[i, j]) < 2: continue
            for w in sorted((e, f), key=lambda w: w.half - HM.get(w.sav, 3) if w.ow else -1, reverse=True):
                lo = HM[w.sav] if w.ow else 3.0 if w.sav == 2 else w.half * .85; c = min(over, max(0, w.half - lo)); w.half -= c; over -= c; n += c > 0
                if over > .3 and w.ow and w.sav > 1: w.sav = {2: 1, 3: 2, 4: 3, 6: 4}[w.sav]; lo = HM[w.sav]; c = min(over, max(0, w.half - lo)); w.half -= c; over -= c
                if over <= 0: break
    hw = np.array([e.half for e in L]); near = {}
    for i, j, x in zip(W[a[par][ok]], b[par][ok], dist[par][ok]): near.setdefault(int(i), []).append(x - hw[i] - hw[j])
    for i, e in enumerate(L): e.gap = float(np.percentile(near[i], 30)) if e.dual and i in near else None  # az elválasztó sáv szélessége
    log('kettős pályák', sum(e.dual for e in L), 'szűkített', n, 'sávok', dict(C.Counter((e.ow, e.sav) for e in L)))

def tisztit(g):
    """Csak az adat hibáit veszi ki: szinte egymáson futó kettős rajzolat, pár méteres hézagösszekötők."""
    k = dedupe(g, 3); g.chain(); I = g.inc(); X = levels(g); n = 0
    for r in (3, 5): n += squeeze(g, r, X); g.chain()
    log('kettős rajzolat', k, 'összeérő pontok', n)

def halmazok(g, d, rnd):
    """Egy kereszteződéshez tartozó pontok csoportja: a köztük futó rövid belső élek mentén. A valódi jelzőlámpák ide kapcsolódnak."""
    L = g.alive(); I = g.inc(); deg = {n: len(l) for n, l in I.items()}; U = UF(); box_ = {n: [g.pos[n]] for n in I}
    for e in sorted(L, key=lambda e: e.len):
        if e.len > 46 or e.u == e.v or e.cls >= 6 or min(deg[e.u], deg[e.v]) < 3 or e.u in rnd or e.v in rnd: continue
        a, b = U.f(e.u), U.f(e.v)
        if a == b: continue
        q = np.array(box_[a] + box_[b])
        if np.hypot(*(q.max(0) - q.min(0))) > 78 or not (any(f.dual or f.link for f in I[e.u]) and any(f.dual or f.link for f in I[e.v])): continue
        U.j(a, b); box_[U.f(a)] = box_[a] + box_[b]
    H = {n: U.f(n) for n in I}; pts = []
    for r in pq.read_table(d + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry']).to_pylist():
        t = dict(r['source_tags'] or [])
        if r['class'] == 'traffic_signals' or r['class'] == 'crossing' and t.get('crossing') == 'traffic_signals': pts.append(shapely.from_wkb(r['geometry']).centroid)
    P = np.column_stack(xz([p.x for p in pts], [p.y for p in pts])); nn = [n for n in I if deg[n] > 2]; T = STRtree(shapely.points([g.pos[n] for n in nn])); i, j = T.query_nearest(shapely.points(P), max_distance=42, all_matches=False); lit = C.Counter(H[nn[k]] for k in j)
    log('kereszteződés-halmaz', len({v for v in H.values() if sum(1 for _ in [0]) and v}), 'többpontos', sum(1 for v, k in C.Counter(H.values()).items() if k > 1), 'lámpás', len(lit)); return H, set(lit)

def kitolt(g, H):
    """Osztott utak kereszteződésének közepe: a belső pályadarabok közé zárt, valójában is aszfaltos mezők. Kanyarodósáv melletti sziget megmarad."""
    from shapely.ops import polygonize, unary_union
    B = C.defaultdict(list); out = []
    for e in g.alive():
        if H[e.u] == H[e.v] and e.len < 47: B[H[e.u], e.lvl].append(e)
    for (h, lv), L in B.items():
        if len(L) < 4: continue
        for F in polygonize(unary_union([LineString(e.p) for e in L])):
            c = [e for e in L if shapely.length(shapely.intersection(LineString(e.p), F.boundary.buffer(.05))) > e.len * .6]
            if F.area > 750 or any(e.link for e in c) or len(c) < 4: continue
            q = F.buffer(-max(e.half for e in c) + .4)
            if q.is_empty and F.area < 40: continue
            out.append((h, np.array(F.exterior.coords)[:-1]))
    log('kitöltött mezők', len(out)); return out

def zebrak(g, d):
    """Valódi gyalogátkelők: (él, hely az élen, van-e lámpa)."""
    out = []; L = g.alive(); G = [LineString(e.p) for e in L]; T = STRtree(G); P, S = [], []
    for r in pq.read_table(d + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry']).to_pylist():
        if r['class'] != 'crossing': continue
        t = dict(r['source_tags'] or [])
        if t.get('crossing:markings') == 'no' or t.get('crossing') == 'unmarked' or t.get('railway'): continue
        c = shapely.from_wkb(r['geometry']).centroid; P.append((c.x, c.y)); S.append(t.get('crossing') == 'traffic_signals')
    P = np.column_stack(xz(*np.array(P).T)); i, j = T.query_nearest(shapely.points(P), max_distance=2.5, all_matches=False)
    for a, b in zip(i, j): L[b].zeb = getattr(L[b], 'zeb', None) or []; L[b].zeb.append((float(G[b].project(shapely.Point(P[a]))) / G[b].length, S[a]))
    log('gyalogátkelő', len(i), '/', len(P))

if __name__ == '__main__':
    import os
    d = sys.argv[1]; E0, pos, city, world = load(d); raw = [(e.p.copy(), e.cls, e.link, e.ow, e.u, e.v, e.name, e.lvl) for e in E0]; rawpos = dict(pos)
    g = Graph(E0, pos); log('lánc', g.chain()); korok(g); connect(g, False); rnd = rounds(g); g.chain(); tisztit(g); over = cross(g); connect(g); g.chain(); smooth(g); over = cross(g); szelesseg(g, d); zebrak(g, d); H, lit = halmazok(g, d, rnd); fill = kitolt(g, H)
    L = g.alive(); log('kész: él', len(L), 'csomópont', len({n for e in L for n in (e.u, e.v)}), 'km', round(sum(e.len for e in L) / 1000), 'egyirányú', sum(e.ow for e in L), 'rövidebb 6 m-nél', sum(e.len < 6 for e in L))
    keys = [k for k in E.__slots__ if k != 'dead']
    pickle.dump(dict(E=[{k: getattr(e, k, None) for k in keys} for e in L], pos=g.pos, rnd={k: v for k, v in rnd.items() if k in g.pos}, hal=H, lit=lit, fill=fill, raw=raw, rawpos=rawpos, city=city), open(d + '/halo.pkl', 'wb')); log('mentve')
