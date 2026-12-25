"""2. lépés: domborzat, víz, útosztály, magasságok és szintek.  python szintek.py ADATMAPPA"""
import sys, math, pickle, re, os, collections as C
import numpy as np, shapely, pyarrow.parquet as pq
from PIL import Image
from scipy import ndimage as nd
from shapely import STRtree
from shapely.geometry import LineString
from kozos import *
from halozat import log, cumlen
STEP = 8.0
SPEC = dict(street=(4.6, 3.2), avenue=(7.6, 4), tram=(11, 4), highway=(10.4, 0), one=(3.7, 2.8), one2=(4.6, 3.2), ramp=(3.4, 0), half=(5.6, 0))  # fél szélesség, járda
SLOPE = dict(street=.15, avenue=.07, tram=.06, highway=.05, one=.15, one2=.085, ramp=.1, half=.055)
CLEAR = 6.5

def dem():
    X, Y = zip(*dem_tiles()); x0, y0 = min(X), min(Y); A = np.zeros(((max(Y) - y0 + 1) * 256, (max(X) - x0 + 1) * 256), np.float32)
    for x, y in dem_tiles():
        q = np.asarray(Image.open(f'{sys.argv[1]}/dem/{x}_{y}.png').convert('RGB')).astype(np.float32); A[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768
    A = nd.gaussian_filter(nd.median_filter(A, 3), 2.0) - SEA   # a házak "púpjai" nélkül
    def f(x, z): lo, la = lonlat(x, z); u, v = merc(lo, la); return nd.map_coordinates(A, [(v - y0) * 256 - .5, (u - x0) * 256 - .5], order=1, mode='nearest')
    return f

W = WORLD; GX, GZ = W['maxX'] - W['minX'], W['maxZ'] - W['minZ']
def raster(geoms, vals, cell, fill=0):
    """Sokszögek raszterizálása a világ rácspontjaira."""
    from PIL import ImageDraw
    n, m = GX // cell + 1, GZ // cell + 1; im = Image.new('I', (n, m), fill); d = ImageDraw.Draw(im); T = lambda c: [((x - W['minX']) / cell, (z - W['minZ']) / cell) for x, z in np.array(c.coords)[:, :2]]
    for g, v in zip(geoms, vals):
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type != 'Polygon': continue
            if p.interiors:
                x0, z0, x1, z1 = p.bounds; i0, j0 = max(0, int((x0 - W['minX']) / cell) - 1), max(0, int((z0 - W['minZ']) / cell) - 1); i1, j1 = min(n, int((x1 - W['minX']) / cell) + 3), min(m, int((z1 - W['minZ']) / cell) + 3)
                if i1 <= i0 or j1 <= j0: continue
                k = Image.new('1', (i1 - i0, j1 - j0)); q = ImageDraw.Draw(k); S = lambda c: [(a - i0, b - j0) for a, b in T(c)]; q.polygon(S(p.exterior), fill=1)
                for h in p.interiors: q.polygon(S(h), fill=0)
                im.paste(v, (i0, j0), k)
            else: d.polygon(T(p.exterior), fill=v)
    return np.asarray(im)
def world(g): return shapely.transform(g, lambda a: np.column_stack(xz(a[:, 0], a[:, 1])))
def geo(name, cols): 
    T = pq.read_table(f'{sys.argv[1]}/{name}.parquet', columns=cols + ['geometry']).to_pylist(); G = world(shapely.from_wkb([r['geometry'] for r in T])); return T, G

def water():
    T, G = geo('water', ['subtype', 'class', 'names']); k = [i for i, g in enumerate(G) if g.geom_type in ('Polygon', 'MultiPolygon') and T[i]['subtype'] in ('river', 'lake', 'water', 'reservoir', 'pond', 'canal') and g.area > (6000 if T[i]['subtype'] != 'river' else 3000) and T[i]['class'] not in ('swimming_pool', 'fountain')]
    M = raster(G[k], [1] * len(k), 10) > 0; sd = np.where(M, -nd.distance_transform_edt(M) * 10 + 5, nd.distance_transform_edt(~M) * 10 - 5); return nd.gaussian_filter(np.clip(sd, -90, 90).astype(np.float32), 1.0), G[k]
def bil(A, cell):
    return lambda x, z: nd.map_coordinates(A, [(np.asarray(z) - W['minZ']) / cell, (np.asarray(x) - W['minX']) / cell], order=1, mode='nearest')

INNER = lambda p: math.hypot(p[0] - 900, p[1] - 100) < 4200
def classes(E):
    """Játékbeli útosztály; villamos: ahol a valódi sín az út közepén fut."""
    T, G = geo('seg', ['subtype', 'class', 'level_rules']); tr = [g for r, g in zip(T, G) if r['subtype'] == 'rail' and r['class'] == 'tram']; K = STRtree(tr); n = C.Counter()
    for e in E:
        c, m = e['cls'], e['p'][len(e['p']) // 2]
        if e['link']: k = 'ramp' if c >= 4 else 'one' if e['ow'] else 'street'
        elif c >= 6: k = 'half' if e['ow'] else 'highway'
        elif c >= 4:
            low = bool(re.search('rakpart|Árpád fejedelem', e['name']))
            if e['ow']: k = 'one2'
            elif e['dual'] or c == 5 or (INNER(m) and not low) or 'híd' in e['name']: k = 'avenue'
            else: k = 'street'
        else: k = 'one' if e['ow'] else 'street'
        e['tr'] = 0.
        if k in ('avenue', 'street') and c >= 3 and e['len'] > 12:
            pt = shapely.line_interpolate_point(LineString(e['p']), np.linspace(.08, .92, max(4, int(e['len'] / 12))), normalized=True); i, d = K.query_nearest(pt, max_distance=9, all_matches=False, return_distance=True); e['tr'] = len(np.unique(i[0])) / len(pt)
        e['k'] = k
    # hézagok kitöltése az azonos nevű út mentén
    I = C.defaultdict(list)
    for e in E: I[e['u']].append(e); I[e['v']].append(e)
    for e in E:
        if e['k'] in ('avenue', 'street') and (e['tr'] > .6 and (e['k'] == 'avenue' or e['cls'] >= 4)): e['k'] = 'tram'
    for _ in range(3):
        for e in E:
            if e['k'] == 'avenue' and e['len'] < 260 and all(any(f is not e and f['k'] == 'tram' and f['name'] == e['name'] for f in I[n]) for n in (e['u'], e['v'])): e['k'] = 'tram'
    for e in E: n[e['k']] += 1; e['half'], e['walk'] = SPEC[e['k']]
    log('osztályok', dict(n), 'villamospálya km', round(sum(e['len'] for e in E if e['k'] == 'tram') / 1000, 1))

def curves(E, pos):
    """Kanyarok lekerekítése (legalább kb. 12 m sugár), majd egyenletes, kb. 8 m-es pontsor."""
    P, st = [], [0]
    for e in E:
        n = max(3, int(round(e['len'] / 4))); c = cumlen(e['p']); s = np.linspace(0, c[-1], n + 1); P.append(np.column_stack([np.interp(s, c, e['p'][:, 0]), np.interp(s, c, e['p'][:, 1])])); st.append(st[-1] + n + 1)
    P = np.vstack(P); st = np.array(st); fix = np.zeros(len(P), bool); fix[st[:-1]] = fix[st[1:] - 1] = True
    for it in range(70):
        a = np.roll(P, 1, 0); b = np.roll(P, -1, 0); d1, d2 = P - a, b - P; k = np.abs(np.arctan2(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0], (d1 * d2).sum(1))); L = np.hypot(*d1.T) + np.hypot(*d2.T); m = (k > L / 26) & ~fix
        if not m.any(): break
        m = nd.binary_dilation(m, iterations=2) & ~fix; P = np.where(m[:, None], P * .5 + (a + b) * .25, P)
    for i, e in enumerate(E):
        p = P[st[i]:st[i + 1]]; c = cumlen(p); e['len'] = float(c[-1]); n = max(2, int(round(c[-1] / STEP))); s = np.linspace(0, c[-1], n + 1); e['P'] = np.round(np.column_stack([np.interp(s, c, p[:, 0]), np.interp(s, c, p[:, 1])]), 1); e['n'] = n; e['len'] = float(cumlen(e['P'])[-1])

def trims(E, pos, rnd={}):
    """A csomópontok levágásai: ugyanaz a számítás, mint a játékban (roadnet.js, _junctions)."""
    A = C.defaultdict(list)
    for e in E:
        for n, d in ((e['u'], 1), (e['v'], -1)):
            j = min(2, e['n']) if d == 1 else max(0, e['n'] - 2); q = e['P'][j] - pos[n]; A[n].append([math.atan2(q[1], q[0]), e, d, 0.])
    for n, L in A.items():
        L.sort(key=lambda a: a[0]); m = len(L)
        if m > 1:
            for i in range(m):
                p, q = L[i], L[(i + 1) % m]; th = q[0] - p[0]; th += math.tau if th <= 0 else 0; wp, wq = p[1]['half'], q[1]['half']; tp = tq = 2
                if th < 2.9: s, c = max(math.sin(th), .2), math.cos(th); tp, tq = (wq + wp * c) / s, (wp + wq * c) / s
                elif abs(wp - wq) > .5: tp = tq = 5
                ad = 3.2 if m > 2 else 1.5; p[3] = max(p[3], tp + ad); q[3] = max(q[3], tq + ad)
            for a in L: a[3] = max(a[3], rnd[n] + 5.5) if n in rnd else a[3]  # körforgalom
            for a in L: a[3] = min(max(a[3], 2), 95 if a[1]['k'] in ('highway', 'half') else 48, a[1]['len'] * .42)
        for _, e, d, t in L: e['ta' if d == 1 else 'tb'] = t
    return A

def heights(E, pos, over, H, sh):
    ids = {n: i for i, n in enumerate(pos)}; N = len(ids); base = []; I, J, K = [], [], []; k = N
    for e in E:
        n = e['n']; idx = np.concatenate([[ids[e['u']]], np.arange(k, k + n - 1), [ids[e['v']]]]); k += n - 1; e['idx'] = idx; ds = e['len'] / n; s = np.arange(n + 1) * ds; e['ds'] = ds
        lo = np.maximum(s[:-1], e['ta'] + 2.5); hi = np.minimum(s[1:], e['len'] - e['tb'] - 2.5); I.append(idx[:-1]); J.append(idx[1:]); K.append(np.maximum(hi - lo, 0) * SLOPE[e['k']] + 1e-4)
    I, J, K = map(np.concatenate, (I, J, K)); P = np.zeros((k, 2)); 
    for n, i in ids.items(): P[i] = pos[n]
    for e in E: P[e['idx'][1:-1]] = e['P'][1:-1]
    s = sh(P[:, 0], P[:, 1]); h = np.maximum(H(P[:, 0], P[:, 1]), 6.2); wet = s < -2; g0 = h.copy(); log('magassági pontok', k)
    # korlát terjesztése: élenként egy oda- és egy visszamenet, majd a csomópontok egyeztetése
    IX = np.concatenate([e['idx'] for e in E]); ln = np.array([e['n'] + 1 for e in E]); sg = np.repeat(np.arange(len(E)), ln) * 1e5; st = np.concatenate([[0], np.cumsum(ln)[:-1]]); cu = np.zeros(len(IX)); q = np.ones(len(IX), bool); q[st] = False; cu[q] = K; cu = np.cumsum(cu); cu -= np.repeat(cu[st], ln); sid = np.repeat(np.arange(len(E)), ln)[q]; ends = np.concatenate([st, st + ln - 1])
    def looser(L):
        nonlocal K, cu
        for i in L: K = np.where(sid == i, K * 1.5, K)
        cu = np.zeros(len(IX)); m = np.ones(len(IX), bool); m[st] = False; cu[m] = K; cu = np.cumsum(cu); cu -= np.repeat(cu[st], ln)
    def up(y, it=600):
        for q in range(it):
            v = np.maximum.accumulate(y[IX] + cu + sg) - sg - cu; v = (np.maximum.accumulate((v - cu - sg)[::-1])[::-1]) + sg + cu; o = y[:N].copy(); y[IX] = v; y[:N] = o; np.maximum.at(y, IX[ends], v[ends])
            if (y[:N] - o).max() < .004: break
        return y
    dn = lambda y: -up(-y)
    # vízfölötti rész: a két part magasságából
    h[wet] = 12.6
    for e in E:  # alagútban nem a hegytető számít, hanem a két vége
        if e['tun'] and e['n'] > 4: i = e['idx']; h[i[1:-1]] = np.minimum(h[i[1:-1]], np.interp(np.arange(1, e['n']), [0, e['n']], h[i[[0, -1]]]))
    y = (up(h.copy()) + dn(h.copy())) / 2; y[wet] = np.maximum(y[wet], 9.5); raise_, dig = {}, {}
    ext = lambda e, f, p, se: (f['half'] + f['walk'] + 3 + (e['half']) * .5) / max(.35, abs(math.sin(ang(e, f, p))))
    def ang(e, f, p):
        q = [];
        for w in (e, f): i = min(np.argmin(np.hypot(*(w['P'] - p).T)), w['n'] - 1); d = w['P'][i + 1] - w['P'][i]; q.append(math.atan2(d[1], d[0]))
        return q[0] - q[1]
    X = []
    for e, f, p in over:
        if e['lvl'] < f['lvl']: e, f = f, e
        x = ext(e, f, p, 0); du = np.hypot(*(e['P'] - p).T); dl = np.hypot(*(f['P'] - p).T); near_l = f['idx'][dl < x + STEP]; r = du < x + STEP
        if e['lvl'] <= 0 and f['lvl'] < 0: r2 = dl < ext(f, e, p, 0) + STEP; X.append((e, f, p, 'le', e['idx'][du < 16], f['idx'][r2]))
        else: X.append((e, f, p, 'fel', e['idx'][r], near_l))
    y0 = y.copy(); rank = {}  # a felső út célmagassága az alsó EREDETI magasságából: így a közeli felhajtók nem emelik egymást végtelenbe
    t = np.full(k, 1e6)
    for e, f, p, m, a, b in X:
        if m == 'le' and len(a) and len(b): np.minimum.at(t, b, y0[a].min() - CLEAR)
    y = np.minimum(y, dn(t))
    base = y.copy()
    for lv in (1, 2, 3, 4, 5):
        t = np.full(k, -1e6)
        for e, f, p, m, a, b in X:
            if m == 'fel' and e['lvl'] == lv and len(a) and len(b): np.maximum.at(t, a, np.median(base[b]) + CLEAR)
        y = np.maximum(y, up(t)); base = np.where(np.isin(np.arange(k), np.concatenate([b for e, f, p, m, a, b in X if f['lvl'] == lv] or [[0]])), y, base)
    # ami így is szűk (az alsót is megemelte egy közös felhajtó): a hiányt fele-fele arányban viseli a két út
    for q in range(3):
        t, r = np.full(k, 1e6), np.full(k, -1e6); bad = 0; hot = []
        for e, f, p, m, a, b in X:
            if len(a) and len(b):
                i, j = a[np.argmin(np.hypot(*(P[a] - p).T))], b[np.argmin(np.hypot(*(P[b] - p).T))]; df = CLEAR - (y[i] - y[j])
                if df > .4: bad += 1; hot.append(p); dl = min(df * .5, max(0, y[j] - max(3.2, y0[j] - 6.5))); t[b] = np.minimum(t[b], y[j] - dl); r[a] = np.maximum(r[a], min(y[i] + df - dl, y0[j] + CLEAR * max(1, e['lvl'] - max(0, f['lvl'])) + 1))
        if not bad: break
        if q == 0: ht = STRtree(shapely.points(hot)); looser([i for i, e in enumerate(E) if e['k'] in ('ramp', 'one', 'street', 'one2') and len(ht.query(LineString(e['P']), predicate='dwithin', distance=120))])
        y = np.minimum(y, np.maximum(dn(t), np.minimum(y, np.where(wet, 9, 3.2)))); y = np.maximum(y, up(r)); log('  szűk keresztezés', bad)
    import json; flat = json.load(open(sys.argv[1] + '/lapos.json')) if os.path.exists(sys.argv[1] + '/lapos.json') else []; new = 0
    for e, f, p, m, a, b in X:
        if len(a) and len(b) and y[a[np.argmin(np.hypot(*(P[a] - p).T))]] - y[b[np.argmin(np.hypot(*(P[b] - p).T))]] < 4.9: flat.append([float(p[0]), float(p[1])]); new += 1; log('   nem fér el:', e['name'] or e['k'], '/', f['name'] or f['k'], np.round(p))
    json.dump(flat, open(sys.argv[1] + '/lapos.json', 'w')); log('szintbeni lesz', new)
    # simítás a megengedett emelkedőn belül: a lejtőtörések lekerekítése
    lock = np.zeros(k, bool)
    for e, f, p, m, a, b in X: lock[a] = lock[b] = True
    deg = np.bincount(I, minlength=k) + np.bincount(J, minlength=k); w0 = np.where(np.arange(k) < N, 0, 1.0)
    for _ in range(6): sm = np.zeros(k); np.add.at(sm, I, y[J]); np.add.at(sm, J, y[I]); y = np.where((w0 > 0) & ~lock & (deg == 2), y * .5 + sm / np.maximum(deg, 1) * .5, y)
    over_v = np.zeros(k, bool)
    for e, f, p, m, a, b in X: over_v[a] = True
    for e in E:
        i = e['idx']; Y = y[i].copy(); s = np.arange(e['n'] + 1) * e['ds']; Y[s <= e['ta'] + 2.5] = y[i[0]]; Y[s >= e['len'] - e['tb'] - 2.5] = y[i[-1]]; e['Y'] = Y; g = g0[i]
        fl = np.zeros(e['n'] + 1, np.uint8); hi = Y - g; cross = np.zeros(e['n'] + 1, bool)
        fl[(wet[i]) & (Y > 3)] = 1; fl[(hi > (2.6 if e['lvl'] > 0 or e['br'] else 5.5))] = 1; e['fl'] = fl; e['g'] = g
    for e, f, p, m, a, b in X:
        d = np.hypot(*(e['P'] - p).T); x = (f['half'] + f['walk'] + 2.5 + e['half'] * .4) / max(.35, abs(math.sin(ang(e, f, p)))); e['fl'][d < max(x, 5)] = 1
    for e in E:
        if e['tun'] or e['lvl'] < 0:
            deep = e['g'] - e['Y'] > 8.5
            if deep.sum() * e['ds'] > 60: i = np.where(deep)[0]; e['fl'][i[0]:i[-1] + 1] = 2; e['alagut'] = True
        # egypontos hézagok a hídpályában
        f = e['fl']; 
        for i in range(1, e['n']): 
            if f[i] == 0 and f[i - 1] == 1 and f[i + 1] == 1: f[i] = 1
    return {n: float(y[i]) for n, i in ids.items()}, X

if __name__ == '__main__':
    d = sys.argv[1]; D = pickle.load(open(d + '/halo.pkl', 'rb')); E = D['E']; pos = {n: np.round(D['pos'][n], 1) for n in {n for e in E for n in (e['u'], e['v'])}}
    H = dem(); S, WG = water(); sh = bil(S, 10); log('domborzat, víz'); classes(E); curves(E, pos)
    for e in E: e['P'][0] = pos[e['u']]; e['P'][-1] = pos[e['v']]
    A = trims(E, pos, D['rnd'])
    G = np.array([LineString(e['P']) for e in E], dtype=object); T = STRtree(G); a, b = T.query(G, predicate='intersects'); over = []; same = 0
    for i, j in zip(a, b):
        if i >= j: continue
        e, f = E[i], E[j]; sn = [pos[q] for q in {e['u'], e['v']} & {f['u'], f['v']}]
        for p in shapely.get_coordinates(G[i].intersection(G[j]))[:4]:
            if any(np.hypot(*(p - q)) < (42 if e['lvl'] != f['lvl'] else 9) for q in sn): continue  # közös csomópont mellett: elágazás, nem keresztezés
            if e['lvl'] == f['lvl']: same += 1; continue
            over.append((e, f, p))
    log('különszintű keresztezés', len(over), 'azonos szintű (hiba)', same); y, X = heights(E, pos, over, H, sh)
    # terep: 40 m-es rács; part: 20 m-es rács
    gx, gz = np.meshgrid(np.arange(W['minX'], W['maxX'] + 1, 40), np.arange(W['minZ'], W['maxZ'] + 1, 40)); T40 = np.maximum(H(gx.ravel(), gz.ravel()), 1.5).reshape(gx.shape)
    pickle.dump(dict(E=E, pos=pos, y=y, rnd=D['rnd'], over=[(E.index(q[0]) if 0 else id(q[0]), id(q[1]), q[2], q[3]) for q in X], ids={id(e): i for i, e in enumerate(E)}, T=T40, S=S[::2, ::2], raw=D['raw'], rawpos=D['rawpos']), open(d + '/szint.pkl', 'wb')); log('mentve', T40.shape, S[::2, ::2].shape, 'max', T40.max())
