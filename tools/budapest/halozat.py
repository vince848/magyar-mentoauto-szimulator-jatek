"""1. lépés: nyers útszakaszokból tiszta, játékhoz való gráf.  python halozat.py ADATMAPPA
osztott pályák összevonása → kereszteződések egy csomópontba → egymásra csúszó utak kezelése → irányok ellenőrzése"""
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
    __slots__ = 'u v p cls link name ow lvl tun br spd dual ref dead len'.split()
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
def dual(g, wide=46):
    """Osztott pályák: az egymással szemben futó egyirányú vonalakat a közös középvonalra húzza."""
    X = [e for e in g.alive() if e.ow and not e.link and e.len > 3 and e.cls >= 1]
    P, H, W = [], [], []
    for i, e in enumerate(X):
        S, q, a = sample(e); P.append(q); H.append(a); W.append(np.full(len(q), i))
    P, H, W = np.vstack(P), np.vstack(H), np.concatenate(W); seg = [LineString(e.p) for e in X]; T = STRtree(seg)
    a, b = T.query(shapely.points(P), predicate='dwithin', distance=wide); keep = W[a] != b; a, b = a[keep], b[keep]
    ok = np.array([key(X[W[i]]) == key(X[j]) or (X[W[i]].cls == X[j].cls and X[j].cls >= 3 and (not X[W[i]].name or not X[j].name)) for i, j in zip(a, b)]); a, b = a[ok], b[ok]
    sg = np.array(seg, dtype=object); d = shapely.line_locate_point(sg[b], shapely.points(P[a])); q0 = shapely.get_coordinates(shapely.line_interpolate_point(sg[b], np.maximum(0, d - 2))); q1 = shapely.get_coordinates(shapely.line_interpolate_point(sg[b], d + 2)); q = shapely.get_coordinates(shapely.line_interpolate_point(sg[b], d))
    t = q1 - q0; t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]; r = q - P[a]; h = H[a]; left = r[:, 0] * h[:, 1] - r[:, 1] * h[:, 0]; fwd = (r * h).sum(1)  # z délre nő: bal = (tz, -tx)
    dist = np.hypot(r[:, 0], r[:, 1]); lim = np.array([wide if X[j].cls >= 4 else 30 for j in b]); good = ((t * h).sum(1) < -.8) & (left > 2.5) & (np.abs(fwd) < np.maximum(4, dist * .45)) & (dist < lim)
    a, q, dist = a[good], q[good], dist[good]; o = np.lexsort((dist, a)); a, q = a[o], q[o]; f = np.unique(a, return_index=True)[1]; M = np.full((len(P), 2), np.nan); M[a[f]] = (P[a[f]] + q[f]) / 2 - P[a[f]]
    # ha a két pálya között egy másik út fut (pl. a főút két oldalán a szervizutak), nem szabad középre húzni: ráesne arra
    O = [e for e in g.alive() if not e.link and e.cls >= 3 and not e.tun and e.len > 60]; so = np.array([LineString(e.p) for e in O], dtype=object); mid = P[a[f]] + M[a[f]]; i, j = STRtree(so).query(shapely.points(mid), predicate='dwithin', distance=5.5); own = [X[W[k]] for k in a[f]]; pair = [X[k] for k in b[good][o][f]]
    d2 = shapely.line_locate_point(so[j], shapely.points(mid[i])); w0 = shapely.get_coordinates(shapely.line_interpolate_point(so[j], np.maximum(0, d2 - 2))); w1 = shapely.get_coordinates(shapely.line_interpolate_point(so[j], d2 + 2)); w1 -= w0; w1 /= np.maximum(np.hypot(w1[:, 0], w1[:, 1]), 1e-9)[:, None]; al = np.abs((w1 * H[a[f]][i]).sum(1)) > .9
    third = {k for k, l, v in zip(i, j, al) if v and O[l] is not own[k] and O[l] is not pair[k] and key(O[l]) != key(own[k]) or v and O[l] is not own[k] and O[l] is not pair[k] and not O[l].ow}; block = np.zeros(len(P), bool); block[a[f][sorted(third)]] = True
    share = np.bincount(W, block, len(X)) / np.bincount(W, minlength=len(X)); M[share[W] > .25] = np.nan; log('középen másik út fut:', int((share > .25).sum()), 'él')
    n = 0; k0 = 0
    for i, e in enumerate(X):
        m = int((W == i).sum()) if False else None
    cnt = np.bincount(W, minlength=len(X)); st = np.concatenate([[0], np.cumsum(cnt)])
    for i, e in enumerate(X):
        off = M[st[i]:st[i + 1]]; ok = ~np.isnan(off[:, 0])
        if ok.mean() < (.5 if e.len > 40 else .34): continue
        S = np.linspace(0, e.len, len(off)); z = np.column_stack([np.interp(S, S[ok], off[ok, k]) for k in (0, 1)])
        if len(z) > 4: z = np.column_stack([np.convolve(np.pad(z[:, k], 2, 'edge'), np.ones(5) / 5, 'valid') for k in (0, 1)])
        e.p = P[st[i]:st[i + 1]] + z; e.dual = True; e.len = float(cumlen(e.p)[-1]); n += 1
    log('osztott pálya élei', n, '/', len(X)); return n

def fuse(g, r=15):
    """Az egymásra húzott pályák csomópontjait összevonja, a két irányt egy éllé fűzi."""
    D = [e for e in g.alive() if e.dual]; Q = C.defaultdict(list)
    for e in D: Q[e.u].append(e.p[0]); Q[e.v].append(e.p[-1])
    for n, l in Q.items(): g.pos[n] = np.mean(l, axis=0)
    g.snap()
    for it in range(4):
        D = [e for e in g.alive() if e.dual]; nodes = sorted({n for e in D for n in (e.u, e.v)}); pt = shapely.points([g.pos[n] for n in nodes])
        # csomópontok a másik pálya közepén: ott is elvágjuk
        T = STRtree([LineString(e.p) for e in D]); a, b = T.query(pt, predicate='dwithin', distance=r * .7); S = C.defaultdict(list)
        for i, j in zip(a, b):
            n, e = nodes[i], D[j]
            if n in (e.u, e.v) or e.len < 2 * r: continue
            s = shapely.line_locate_point(LineString(e.p), pt[i])
            if r < s < e.len - r: S[j].append((s, n))
        lv = C.defaultdict(set); nm = C.defaultdict(set); I = g.inc(); cu = {}
        def along(e, s, n):
            c = cumlen(e.p); h = at(e.p, c, s + 3) - at(e.p, c, s - 3); h /= np.hypot(*h) or 1
            for f in I[n]:
                if not f.dual or f.cls != e.cls: continue
                q = f.p[min(2, len(f.p) - 1)] - f.p[0] if f.u == n else f.p[-1] - f.p[max(-3, -len(f.p))]; q = q / (np.hypot(*q) or 1)
                if h @ q < -.93: return True   # szembejövő pálya ugyanazon a tengelyen
            return False
        for e in D:
            for n in (e.u, e.v): lv[n].add(e.lvl); nm[n].add(key(e))
        for j, l in S.items():
            e = D[j]; l.sort(); cuts = []
            for s, n in l:
                if (e.lvl in lv[n] and key(e) in nm[n] or along(e, s, n)) and (not cuts or s - cuts[-1][0] > 6): cuts.append((s, n))
            if not cuts: continue
            e.dead = True; pts = [(0, e.u)] + [(s, None) for s, n in cuts] + [(e.len, e.v)]; prev = e.u
            for (s0, _), (s1, w) in zip(pts, pts[1:]):
                q = cut(e.p, s0, s1)
                if w is None: w = g.next; g.next += 1; g.pos[w] = q[-1]
                g.E.append(e.copy(u=prev, v=w, p=q)); prev = w
        D = [e for e in g.alive() if e.dual]; nodes = sorted({n for e in D for n in (e.u, e.v)}); pt = shapely.points([g.pos[n] for n in nodes]); lv = C.defaultdict(set); nm = C.defaultdict(set)
        for e in D:
            for n in (e.u, e.v): lv[n].add(e.lvl); nm[n].add(key(e))
        cl = cluster(g, nodes, pt, r, lambda a, b: bool(lv[a] & lv[b] or nm[a] & nm[b]))
        g.merge_nodes(cl); g.snap(); k = dedupe(g); log('  összefűzés', it, 'csomópontcsoport', len(cl), 'él össze', k)
        if not cl and not S: break

def cluster(g, nodes, pt, r, ok):
    T = STRtree(pt); a, b = T.query(pt, predicate='dwithin', distance=r); d = shapely.distance(pt[a], pt[b]); o = np.argsort(d, kind='stable'); G = {n: [n] for n in nodes}; R = {n: n for n in nodes}
    for i in o:
        if a[i] >= b[i]: continue
        x, y = R[nodes[a[i]]], R[nodes[b[i]]]
        if x == y or not ok(nodes[a[i]], nodes[b[i]]): continue
        q = np.array([g.pos[n] for n in G[x] + G[y]])
        if np.hypot(*(q.max(0) - q.min(0))) > r * 2.1: continue
        G[x] += G[y]
        for n in G[y]: R[n] = x
        del G[y]
    return [(l, np.mean([g.pos[n] for n in l], axis=0)) for l in G.values() if len(l) > 1]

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

def slips(g):
    """Szintbeni kanyarodósávok törlése, ha a csomóponton át is el lehet menni."""
    I = g.inc(); k = 0
    for e in sorted((e for e in g.E if (e.link or (e.ow and e.cls >= 2 and e.len < 70)) and not e.dual and not e.lvl and e.cls <= 5 and e.len < 170), key=lambda e: e.len):
        if e.dead or not e.link: continue
        if reach(I, e.u, e.v, e.len * 2.2 + 45, e) < 1e17: e.dead = True; k += 1
    g.alive(); return k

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
        for f in path: seen.add(id(f))
        out[frozenset(f.u for f in path)] = (path, c, R)
    U = []; big = 0; rnd = {}
    for ns, (path, c, R) in out.items():
        if R > 21: big += 1; continue
        ns = sorted(ns); U.append((ns, c)); rnd[ns[0]] = float(R)
        for f in path: f.dead = True
    g.alive(); g.merge_nodes(U); g.snap(); log('körforgalom: kicsi', len(U), 'nagy', big); return rnd

FLAT = []  # ahol a két szint nem fér el egymás fölött: szintbeni kereszteződés (szintek.py írja)
HALF = lambda e: 11 if e.cls >= 6 and not e.ow else 9.5 if e.cls >= 4 and not e.ow else 4.6 if not e.ow else 4
def overlap(g):
    """Egymás mellett, átfedve futó utak (szervizút, párhuzamos ág): a kisebb rangú kimarad, ha van más út."""
    k = 0
    for it in range(2):
        L = g.alive(); G = np.array([LineString(e.p) for e in L], dtype=object); T = STRtree(G); I = g.inc(); idx = sorted(range(len(L)), key=lambda i: (L[i].dual, L[i].cls, L[i].len))
        for i in idx:
            e = L[i]
            if e.dead or e.lvl or e.tun or e.dual and not (e.ow and FLAT and shapely.distance(G[i], shapely.points(FLAT)).min() < 150): continue
            n = max(3, int(e.len / 6)); pt = shapely.line_interpolate_point(G[i], np.linspace(.1, .9, n), normalized=True); cov = 0
            c = [j for j in T.query(G[i], predicate='dwithin', distance=17) if j != i and not L[j].dead and L[j].lvl == 0 and (L[j].cls, L[j].len) > (e.cls, e.len) or (j != i and L[j].dual and not L[j].dead and not L[j].lvl)]
            if not c: continue
            D = np.min([shapely.distance(G[j], pt) / (HALF(L[j]) + HALF(e) + 1.5) for j in c], axis=0); cov = (D < 1).mean()
            if cov < .55: continue
            end = len([f for f in I[e.u] if not f.dead]) == 1 or len([f for f in I[e.v] if not f.dead]) == 1
            if end or reach(I, e.u, e.v, e.len * 3 + 160, e) < 1e17 and (e.ow or reach(I, e.v, e.u, e.len * 3 + 160, e) < 1e17): e.dead = True; k += 1
        g.alive(); g.chain()
    return k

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
                if e.lvl != f.lvl and not any(np.hypot(*(p - q)) < 40 for q in FLAT): over.append((e, f, p, se, sf)); continue
                k = g.next; g.next += 1; g.pos[k] = p; n += 1; S[i].append((se, k)); S[j].append((sf, k))
        for i, l in S.items():
            e = L[i]; l.sort(); e.dead = True; pts = [(0, e.u)] + l + [(e.len, e.v)]
            for (s0, u), (s1, v) in zip(pts, pts[1:]):
                if s1 - s0 > .3: g.E.append(e.copy(u=u, v=v, p=cut(e.p, s0, s1)))
                else: g.merge_nodes([([u, v], g.pos[u])])
        log('  azonos szintű metszés', n, 'szintbeli keresztezés', len(over))
        if not n: break
        g.snap(); squeeze(g, 13, FLAT and levels(g))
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

if __name__ == '__main__':
    import json, os; d = sys.argv[1]; FLAT += json.load(open(d + '/lapos.json')) if os.path.exists(d + '/lapos.json') else []; E0, pos, city, world = load(d); raw = [(e.p.copy(), e.cls, e.link, e.ow, e.u, e.v, e.name, e.lvl) for e in E0]; rawpos = dict(pos)
    g = Graph(E0, pos); log('lánc', g.chain()); connect(g, False); rnd = rounds(g)
    dual(g); fuse(g); g.chain()
    k = 0
    for e in g.alive():
        if e.lvl and FLAT and shapely.distance(LineString(e.p), shapely.points(FLAT)).min() < 25: e.lvl = 0; e.br = e.tun = False; k += 1
    log('szintbe hozott él', k, 'kanyarodósáv', slips(g)); dedupe(g, 16); g.chain()
    X = levels(g); log('különszintű pont', len(X.geometries))
    for r in (9, 14, 18): log('csomópont-összevonás', r, squeeze(g, r, X)); g.chain()
    log('kanyarodósáv', slips(g)); log('átfedő út', overlap(g)); over = cross(g); squeeze(g, 14, X); g.chain(); connect(g); g.chain(); smooth(g); over = cross(g)
    L = g.alive(); log('kész: él', len(L), 'csomópont', len({n for e in L for n in (e.u, e.v)}), 'km', round(sum(e.len for e in L) / 1000), 'kétirányú osztott', sum(e.dual and not e.ow for e in L), 'egyirányú', sum(e.ow for e in L))
    pickle.dump(dict(E=[{k: getattr(e, k) for k in E.__slots__} for e in L], pos=g.pos, rnd={k: v for k, v in rnd.items() if k in g.pos}, raw=raw, rawpos=rawpos, city=city), open(d + '/halo.pkl', 'wb')); log('mentve')
