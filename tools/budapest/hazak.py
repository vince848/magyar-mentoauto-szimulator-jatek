"""Valódi épületek: alaprajz, szintszám, tetőforma, tűzfalak, utcafrontok.  python hazak.py ADATMAPPA  →  data/haz/*.js
Kell hozzá: haz.parquet, hazresz.parquet (letolt.py), utak.pkl (kiir.py), vagany.json (villamos.py)."""
import sys, os, json, base64, zlib, pickle, time, math, collections as C
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
from scipy.spatial import cKDTree
from kozos import *
d = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); DATA = HERE + '/../../data'; OUT = DATA + '/haz'; T0 = time.time(); W = WORLD; TILE = 320; CH = 16  # CH: ennyi csempe egy adatfájl oldala
log = lambda *a: print(f'[{time.time() - T0:5.1f}]', *a, flush=True)
# épületfajták: a js/world/valos.js ugyanezt a sorrendet használja
KIND = ['melleképület', 'családi ház', 'bérház', 'panel', 'társasház', 'iroda', 'csarnok', 'üzlet', 'templom', 'közintézmény', 'tető', 'torony']; SHED, HOUSE, OLD, PANEL, FLATS, OFFICE, HALL, SHOP, CHURCH, PUBLIC, CANOPY, TOWER = range(12)
ROOF = ['', 'flat', 'hipped', 'gabled', 'pyramidal', 'dome', 'mansard', 'skillion', 'onion']; RMAP = dict(half_hipped='hipped', gambrel='mansard', saltbox='gabled', round='gabled', sawtooth='flat')
FALAK = [0xf4f0e6, 0xf0dc9a, 0x8d969e, 0xc07a5e, 0xf0d8a8, 0xe0a868, 0xe8b494, 0x9a7050, 0xe6cbb0, 0x9db08c, 0xa85a5a, 0xdedad2, 0xf6f0cc, 0x9cc08c, 0xb8c4cc, 0x4a4e52]
TETOK = [0xb8583c, 0x6e767e, 0x74503a, 0x8e4048, 0x3c3e42, 0xb4b8ba, 0xdcdcd8, 0x5a7a5c, 0x5a6e90, 0x84807a, 0xc8b070, 0xc88850, 0x8c8468, 0x96809a]

def read(name, cols):
    T = pq.read_table(f'{d}/{name}.parquet', columns=cols); G = shapely.transform(shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False)), lambda a: np.column_stack(xz(a[:, 0], a[:, 1]))); return {c: np.array(T[c].to_pylist(), dtype=object) for c in cols if c not in ('geometry', 'names')} | {'names': np.array([bool(x) for x in T['names'].to_pylist()]) if 'names' in cols else None, 'g': G}
num = lambda a: np.array([np.nan if v is None else float(v) for v in a])
def colour(a, pal):
    P = np.array([[c >> 16 & 255, c >> 8 & 255, c & 255] for c in pal]); o = np.zeros(len(a), np.uint8)
    for i, v in enumerate(a):
        if v and len(v) == 7: o[i] = 1 + int(((P - [int(v[k:k + 2], 16) for k in (1, 3, 5)]) ** 2).sum(1).argmin())
    return o

cols = ['id', 'geometry', 'height', 'min_height', 'num_floors', 'subtype', 'class', 'names', 'roof_shape', 'roof_height', 'roof_color', 'facade_color', 'facade_material', 'has_parts', 'is_underground']
B = read('haz', cols); Q = read('hazresz', [c for c in cols if c not in ('subtype', 'class', 'has_parts')] + ['building_id']); n = len(B['g']); log('épület', n, 'rész', len(Q['g']))
byid = {i: k for k, i in enumerate(B['id'])}; par = np.array([byid.get(b, -1) for b in Q['building_id']])
# a részekből álló épületeknél a részek állnak a körvonal helyén (ha lefedik azt)
# a játék saját nevezetességei (js/world/bpadat.js) helyén a valódi épület egészben kimarad
import re
src = open(HERE + '/../../js/world/bpadat.js').read(); src = src[src.index('BP_LANDMARKS = ['):]; src = src[:src.index('\n];')]; LM = shapely.points([xz(float(lo), float(la)) for la, lo in re.findall(r'at\((4[\d.]+), (1[\d.]+)\)', src)]); own = set(); t0 = STRtree(B['g'])
for q in LM:
    k = t0.query(q, predicate='within'); k = k if len(k) else [i for i in t0.query(q.buffer(18), predicate='intersects') if shapely.area(B['g'][i]) > 400][:1]; own |= set(int(i) for i in k)
own |= {i for i in np.unique(t0.query(B['g'][list(own)], predicate='intersects')[1]) if any(shapely.area(shapely.intersection(B['g'][i], B['g'][j])) > .5 * shapely.area(B['g'][i]) for j in own)}; log('nevezetesség helyén', len(own), 'épület', round(float(shapely.area(B['g'][list(own)]).sum())), 'm²')
ok = par >= 0; cov = C.Counter()
for k, a in zip(par[ok], shapely.area(Q['g'][ok])): cov[k] += a
full = {k for k, a in cov.items() if a > .72 * shapely.area(B['g'][k])}; keep = np.ones(n, bool); keep[list(full)] = False; keep[list(own)] = False; use = np.array([p >= 0 and p not in own and (p in full or (v or 0) > 0 or (h or 0) > (B['height'][p] or 0)) for p, v, h in zip(par, Q['min_height'], Q['height'])]); log('részekre bontva', len(full), 'épület,', int(use.sum()), 'rész')
A = {k: np.concatenate([B[k][keep], Q[k][use] if k in Q and Q[k] is not None else B[k][par[use]]]) for k in cols if k != 'geometry' and k != 'has_parts'}; G = np.concatenate([B['g'][keep], Q['g'][use]]); part = np.concatenate([np.zeros(keep.sum(), bool), np.ones(use.sum(), bool)])
# többtagúak szétszedése, világhatár, apróságok
g, ix = shapely.get_parts(G, return_index=True); A = {k: v[ix] for k, v in A.items()}; part = part[ix]; c = shapely.centroid(g); x, z, a = shapely.get_x(c), shapely.get_y(c), shapely.area(g)
R = pickle.load(open(d + '/utak.pkl', 'rb')); E = R['E']; rp = np.vstack([e['P'] for e in E]); far = cKDTree(rp).query(np.column_stack([x, z]), distance_upper_bound=430)[0]
und = np.array([bool(v) for v in A['is_underground']]); ok = (x > W['minX'] + 40) & (x < W['maxX'] - 40) & (z > W['minZ'] + 40) & (z < W['maxZ'] - 40) & ~und & (a > np.where(part, 3, 14)) & np.isfinite(far) & (A['class'] != 'bridge') & (A['class'] != 'bridge_structure'); log('világban, úthoz közel', int(ok.sum()))
def take(m):
    global g, A, part, a
    g = g[m]; A = {k: v[m] for k, v in A.items()}; part = part[m]; a = shapely.area(g)
take(ok)
# kétszer rögzített házak: a nagyrészt másikon belül fekvő kisebb kiesik
t = STRtree(g); i, j = t.query(g, predicate='intersects'); m = (i != j) & ~part[i] & ~part[j] & (a[i] <= a[j]) & ((a[i] < a[j]) | (i > j)); i, j = i[m], j[m]; ov = shapely.area(shapely.intersection(g[i], g[j])) / a[i]; dup = np.zeros(len(g), bool); dup[i[ov > .5]] = True; take(~dup); log('kettőzött', int(dup.sum()))
# az úttest, a felüljáró és a villamospálya fölött nem lehet ház: az alaprajzból a pálya sávja kimarad
band = []
for e in E:
    P = e['P']; fl = e['fl']; w = e['half'] + (.25 if e['k'] in ('half', 'ramp') else .55); k0 = 0
    for k in range(1, len(P) + 1):
        if k == len(P) or (fl[k] == 2) != (fl[k0] == 2):
            if fl[k0] != 2 and k - k0 > 1: band.append(shapely.linestrings(P[k0:k]).buffer(w, cap_style='flat' if len(P) == k - k0 else 'round', quad_segs=3))
            k0 = k
for q in R['fill']:
    if len(q) > 2: band.append(shapely.Polygon(q).buffer(.4))
for v in json.load(open(d + '/vagany.json'))['vagany']:
    if v['l'] >= 0 and len(v['p']) > 1: band.append(shapely.linestrings(v['p']).buffer(1.75, quad_segs=2))
band = np.array(band, dtype=object); i, j = STRtree(band).query(g, predicate='intersects'); hit, s = np.unique(i, return_index=True); s = np.append(s, len(i)); lost = 0; drop = np.zeros(len(g), bool); add = []
for q, k in enumerate(hit):
    r = shapely.difference(g[k], shapely.union_all(band[j[s[q]:s[q + 1]]])).buffer(-.3, join_style='mitre').buffer(.3, join_style='mitre', mitre_limit=2); ps = [p for p in shapely.get_parts(r) if p.area > max(14, a[k] * .06) and p.area / p.length > .9]
    if not ps: drop[k] = True; lost += 1; continue
    ps.sort(key=lambda p: -p.area); g[k] = ps[0]; add += [(p, k) for p in ps[1:]]
if add: g = np.concatenate([g, np.array([p for p, _ in add], dtype=object)]); k = [k for _, k in add]; A = {q: np.concatenate([v, v[k]]) for q, v in A.items()}; part = np.concatenate([part, part[k]]); drop = np.concatenate([drop, np.zeros(len(add), bool)])
take(~drop); log('úttesttel érintkezett', len(hit), 'eltűnt', lost, 'kettévált', len(add))
# egyszerűsítés: 30 cm-es tűrés, a belső udvarok közül a 12 m²-nél nagyobbak maradnak
def clean(p, tol):
    q = shapely.simplify(p, tol)
    if q.geom_type != 'Polygon' or q.is_empty or not q.is_valid: q = p
    q = shapely.Polygon(q.exterior, [r for r in q.interiors if shapely.Polygon(r).area > 12]); return shapely.geometry.polygon.orient(q, 1)
g = np.array([clean(p, .3 if ar < 900 else .5 if ar < 6000 else .9) for p, ar in zip(g, a)], dtype=object); nv = shapely.get_num_coordinates(g); g = np.array([clean(p, 1.4) if k > 60 else p for p, k in zip(g, nv)], dtype=object); a = shapely.area(g); take(a > 3); c = shapely.centroid(g); x, z = shapely.get_x(c), shapely.get_y(c); N = len(g); log('kész alaprajz', N, 'átlag csúcs', round(float(shapely.get_num_coordinates(g).mean() - 1), 2))

# élek: tűzfal (1), utcafront (2)
xy, ring = shapely.get_coordinates(g, return_index=False), None; rings, ri = shapely.get_rings(g, return_index=True); co, ci = shapely.get_coordinates(rings, return_index=True); last = np.append(ci[1:] != ci[:-1], True); p0 = co[~last]; p1 = co[1:][~last[:-1]] if len(co) else co; er = ci[~last]; eb = ri[er]
dv = p1 - p0; L = np.hypot(dv[:, 0], dv[:, 1]); u = dv / np.maximum(L, 1e-6)[:, None]; nrm = np.column_stack([u[:, 1], -u[:, 0]]); cnt = np.zeros(len(L), np.uint8); t = STRtree(g)  # orient(+1) x–z síkban: a külső oldal (uz, −ux)
for f in (.12, .37, .63, .88):
    q, h = t.query(shapely.points(p0 + dv * f + nrm * .55), predicate='intersects'); m = h != eb[q]; cnt[np.unique(q[m])] += 1
party = cnt >= 3; log('tűzfal', round(float(party.mean()), 3))
rl = np.array([shapely.linestrings(e['P']) for e in E if e['k'] not in ('highway', 'half') and not (e['fl'] == 2).any()], dtype=object); rw = np.array([e['half'] + e['walk'] for e in E if e['k'] not in ('highway', 'half') and not (e['fl'] == 2).any()]); rt = STRtree(rl); mid = p0 + dv * .5; cand = np.where(~party & (L > 2.4))[0]
(q, h), ds = rt.query_nearest(shapely.points(mid[cand]), max_distance=42, return_distance=True, all_matches=False); e = cand[q]; near = shapely.line_interpolate_point(rl[h], shapely.line_locate_point(rl[h], shapely.points(mid[e]))); np_ = shapely.get_coordinates(near); v = np_ - mid[e]; cosv = (v * nrm[e]).sum(1) / np.maximum(ds, .1); ok = cosv > .72
e, v, ds, h = e[ok], v[ok], ds[ok], h[ok]; ray = shapely.linestrings(np.stack([mid[e] + nrm[e] * .8, mid[e] + v * np.maximum(.5, 1 - 2 / np.maximum(ds, 2.5))[:, None]], 1)); q, _ = t.query(ray, predicate='intersects'); free = np.ones(len(e), bool); free[q] = False; street = np.zeros(len(L), bool); street[e[free]] = True; setb = np.full(N, 99.); np.minimum.at(setb, eb[e[free]], (ds - rw[h])[free]); log('utcafront', round(float(street.mean()), 3), 'utcára néző ház', int((setb < 99).sum()))

# fajta, szintszám, tető
H, F, MH, RH = num(A['height']), num(A['num_floors']), np.nan_to_num(num(A['min_height'])), num(A['roof_height']); sub, cl = A['subtype'], A['class']; isin = lambda v, s: np.array([q in s for q in v]); a = shapely.area(g); mr = shapely.minimum_rotated_rectangle(g); mc = shapely.get_coordinates(mr).reshape(-1, 5, 2) if (shapely.get_num_coordinates(mr) == 5).all() else None; s1, s2 = np.hypot(*(mc[:, 1] - mc[:, 0]).T), np.hypot(*(mc[:, 2] - mc[:, 1]).T); long_, short = np.maximum(s1, s2), np.minimum(s1, s2); rect = a / np.maximum(1, long_ * short)
src = open(DATA + '/bp-terep.js').read(); meta = json.loads(src[src.index('meta = ') + 7:src.index(';\n', src.index('meta = '))]); raw = zlib.decompress(base64.b64decode(src[src.index("data = '") + 8:src.rindex("'")])); o, m = meta['parts']['kind']; KZ_ = np.frombuffer(raw[o:o + m], np.uint8).reshape(meta['kind'][0], meta['kind'][1]); zone = KZ_[((z - W['minZ']) // 80).astype(int), ((x - W['minX']) // 80).astype(int)]
npar = np.bincount(eb, party * L, N) / np.maximum(1, np.bincount(eb, L, N)); K = np.full(N, HOUSE, np.uint8); small = a < 42
flat_known = isin(A['roof_shape'], {'flat'}); hall = isin(sub, {'industrial', 'agricultural', 'transportation', 'military'}) | isin(cl, {'warehouse', 'hangar', 'factory', 'manufacture', 'barn', 'greenhouse', 'train_station'}); pub = isin(sub, {'education', 'civic', 'medical', 'entertainment'}) | isin(cl, {'school', 'university', 'hospital', 'public', 'kindergarten', 'library', 'government', 'sports_hall', 'sports_centre'})
K[(a > 230) | (np.nan_to_num(F) >= 3)] = FLATS; K[((zone == 1) | ((zone == 2) & (npar > .16)) | (npar > .3)) & (a > 150) & (np.nan_to_num(F) < 7)] = OLD
K[(zone == 5) & (a > 150)] = HALL; K[(a > 1500) & ~np.isin(zone, (1, 2))] = HALL; K[(sub == 'residential') & (K == HALL)] = FLATS
K[isin(cl, {'house', 'detached', 'semidetached_house', 'bungalow', 'terrace', 'cabin'}) & (np.nan_to_num(F) < 4) & (a < 420)] = HOUSE; ap = isin(cl, {'apartments', 'dormitory', 'hotel'}); K[ap & ((zone != 1) & (npar < .16))] = FLATS
K[hall] = HALL; K[(sub == 'commercial') | isin(cl, {'retail', 'supermarket', 'commercial', 'kiosk'})] = SHOP; K[isin(cl, {'office'}) | ((sub == 'commercial') & (np.nan_to_num(F) >= 4))] = OFFICE; K[pub] = PUBLIC; K[((sub == 'commercial') | (cl == 'office') | pub) & (zone == 1) & (npar > .2)] = OLD
f10 = np.nan_to_num(F) >= 9; K[np.isin(K, (FLATS, HOUSE, OLD)) & (a > 130) & (npar < .5) & (f10 | (isin(sub, {'residential'}) & (zone == 4) & (short > 9) & (short < 17) & (long_ > 26) & (rect > .72)))] = PANEL
K[isin(cl, {'church', 'chapel', 'cathedral', 'synagogue', 'monastery'}) | ((sub == 'religious') & (a > 90))] = CHURCH; K[(small & ~pub & (npar < .45) & (np.nan_to_num(F) < 2)) | isin(cl, {'garage', 'garages', 'shed', 'outbuilding', 'service', 'hut', 'carport'}) | (sub == 'outbuilding')] = SHED; K[isin(cl, {'roof', 'carport', 'canopy'})] = CANOPY
tall = (np.nan_to_num(H) > 3.2 * np.sqrt(np.maximum(a, 1))) & (a < 160) & np.isnan(F); K[tall | isin(cl, {'silo', 'storage_tank', 'water_tower', 'tower', 'chimney'})] = TOWER; K[part & np.isin(K, (SHED, HOUSE, CANOPY)) & (a > 0)] = PUBLIC
FH = np.array([2.8, 2.9, 3.6, 2.9, 3.05, 3.5, 5.2, 4.2, 9, 3.6, 4, 4])[K]; dep = np.array([0, 1.6, 3.5, .8, 1.2, .8, 1, .6, 6, 1.5, 0, 0])[K]
fl = np.where(np.isnan(F), np.where(np.isnan(H), np.nan, np.maximum(1, np.round((H - MH - dep) / FH))), F); known = np.isfinite(fl) & ~part & ~np.isin(K, (SHED, CANOPY, TOWER, CHURCH)); log('ismert szintszám', int(known.sum()), 'fajták', {KIND[k]: int(c) for k, c in zip(*np.unique(K, return_counts=True))})
# ismeretlen szintszám: a legközelebbi hasonló (fajta, méret) ismert házak súlyozott középértéke, a tűzfalas szomszéd erősebb
base = np.select([K == SHED, K == HOUSE, K == OLD, K == PANEL, K == FLATS, K == OFFICE, K == PUBLIC], [1, np.where(zone == 6, 2, np.where(a > 135, 1.5, 1.2)), np.where(zone == 1, 4.6, np.where(zone == 2, 3, 2)), np.where(long_ > 60, 7.5, 5.5), np.where(np.isin(zone, (1, 2)), 4.5, np.where(zone == 6, 2.8, 3)), 4.5, 2.6], 1.)
G2 = np.array([0, 1, 2, 3, 3, 5, 6, 7, 8, 9, 10, 11])[K]; est = fl.copy()
for k in np.unique(G2):
    ka, un = np.where(known & (G2 == k))[0], np.where(np.isnan(fl) & (G2 == k))[0]
    if len(ka) < 30 or not len(un) or k in (0, 6, 7, 8, 10, 11): continue
    f = lambda i: np.column_stack([x[i], z[i], np.log(a[i]) * 90]); D_, I_ = cKDTree(f(ka)).query(f(un), k=8, distance_upper_bound=420); ww = np.where(np.isfinite(D_), 1 / (35 + D_) ** 1.6, 0); val = np.append(fl[ka], 0)[I_]; w0 = .0009; est[un] = ((ww * val).sum(1) + w0 * base[un]) / (ww.sum(1) + w0)
rs = np.random.default_rng(7); est = np.where(np.isnan(est), base, est); jit = np.where(np.isnan(fl), rs.uniform(-.42, .42, N), 0); fl = np.clip(np.round(est + jit), 1, 40).astype(int); fl[(K == HOUSE)] = np.minimum(fl[K == HOUSE], 3); fl[np.isin(K, (SHED, CANOPY, SHOP, HALL)) & np.isnan(F)] = 1
kt = np.array([RMAP.get(v, v) or '' for v in A['roof_shape']], dtype=object); rf = np.array([ROOF.index(v) if v in ROOF else 0 for v in kt], np.uint8); h01 = rs.random(N)
auto = np.select([np.isin(K, (PANEL, OFFICE, SHOP, HALL, CANOPY, TOWER)), K == SHED, K == HOUSE, K == OLD, K == FLATS, K == CHURCH], [1, np.where(h01 < .5, 1, np.where(h01 < .75, 7, 3)), np.where((long_ / short < 1.22) & (rect > .85), np.where(h01 < .62, 2, 3), np.where(h01 < .56, 3, 2)), np.where((short > 32) & (rect > .8), 1, np.where((fl >= 6) & (h01 < .5), 1, 2)), np.where((fl > 4) | (short > 22), 1, np.where(h01 < .36, 1, np.where(h01 < .7, 2, 3))), 3], np.where((short > 24) | (h01 < .5), 1, 2)); rf = np.where(rf == 0, np.where(part, 1, auto), rf).astype(np.uint8)
hh = np.where(np.isnan(H), 0, np.clip(np.round((H - MH) * 2), 0, 255)).astype(int); mh = np.clip(np.round(MH * 2), 0, 255).astype(int); rh = np.where(np.isnan(RH), 0, np.clip(np.round(RH * 4), 1, 255)).astype(int); wc, tc = colour(A['facade_color'], FALAK), colour(A['roof_color'], TETOK); brick = isin(A['facade_material'], {'brick'})
log('szintek átlaga', {KIND[k]: round(float(fl[K == k].mean()), 1) for k in np.unique(K)}, 'tetők', {ROOF[k]: int((rf == k).sum()) for k in np.unique(rf)})

# csomagolás: csempénként rendezve; 5120 m-es adatfájlok
def zz(v):  # előjeles → 1 vagy 2 bájt
    v = np.where(v >= 0, v * 2, -v * 2 - 1); o = bytearray()
    for q in v.tolist():
        while q > 127: o.append(q & 127 | 128); q >>= 7
        o.append(q)
    return bytes(o)
ti, tj = ((x - W['minX']) // TILE).astype(int), ((z - W['minZ']) // TILE).astype(int); chunk = ti // CH * 100 + tj // CH; order = np.lexsort((x, tj, ti, chunk)); ef = np.where(party, 1, np.where(street, 2, 0)).astype(np.uint8); es = np.searchsorted(eb, np.arange(N + 1)); os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(f'{OUT}/{f}')
tot = 0; lst = []; NOTE = '// Előállította: tools/budapest. Adatok: © OpenStreetMap közreműködők (ODbL), Overture Maps Foundation.\n'
for ck in np.unique(chunk):
    I = order[chunk[order] == ck]; i0, j0 = ck // 100 * CH, ck % 100 * CH; tc_ = np.zeros(CH * CH, int); np.add.at(tc_, (tj[I] - j0) * CH + (ti[I] - i0), 1); I = I[np.argsort((tj[I] - j0) * CH + (ti[I] - i0), kind='stable')]; nr, dx, dz, px, pz, fg = [], [], [], [], [], []
    for b in I:
        s, e = es[b], es[b + 1]; q = np.round(p0[s:e] * 10).astype(int); r = er[s:e]; O = np.array([W['minX'] + ti[b] * TILE, W['minZ'] + tj[b] * TILE]) * 10; prev = None
        rs_, st = np.unique(r, return_index=True); st = np.append(st, len(r)); nr.append(len(rs_) - 1 << 0 if len(rs_) > 1 else 0); f = ef[s:e]
        for k in range(len(rs_)):
            w = q[st[k]:st[k + 1]]; nr.append(len(w)); fg.append(f[st[k]:st[k + 1]]); dd = np.diff(w, axis=0)
            if k == 0: px.append(w[0, 0] - O[0]); pz.append(w[0, 1] - O[1])
            else: dx.append(w[0, 0] - prev[0]); dz.append(w[0, 1] - prev[1])
            prev = w[-1]; dx += dd[:, 0].tolist(); dz += dd[:, 1].tolist()
    fa = np.concatenate(fg); fa = np.pad(fa, (0, -len(fa) % 4)).reshape(-1, 4); parts = dict(t=np.array(tc_).astype('<u2').tobytes(), n=bytes(min(255, v) for v in nr), px=zz(np.array(px)), pz=zz(np.array(pz)), dx=zz(np.array(dx)), dz=zz(np.array(dz)), f=(fa[:, 0] | fa[:, 1] << 2 | fa[:, 2] << 4 | fa[:, 3] << 6).astype(np.uint8).tobytes(), k=(K[I] | rf[I] << 4).astype(np.uint8).tobytes(), l=(np.minimum(fl[I], 63) | brick[I] * 64 | part[I] * 128).astype(np.uint8).tobytes(), h=hh[I].astype(np.uint8).tobytes(), m=mh[I].astype(np.uint8).tobytes(), r=rh[I].astype(np.uint8).tobytes(), w=wc[I].tobytes(), c=tc[I].tobytes())
    raw = b''; mt = dict(n=len(I), i=int(i0), j=int(j0), parts={})
    for k, v in parts.items(): mt['parts'][k] = [len(raw), len(v)]; raw += v
    name = f'{ck // 100}_{ck % 100}'; lst.append(name); open(f'{OUT}/{name}.js', 'w').write(f"{NOTE}export const meta = {json.dumps(mt, separators=(',', ':'))};\nexport const data = '{base64.b64encode(zlib.compress(raw, 9)).decode()}';\n"); tot += os.path.getsize(f'{OUT}/{name}.js')
hx = lambda p: '[' + ', '.join(f'0x{v:06x}' for v in p) + ']'
open(f'{OUT}/lista.js', 'w').write(f"{NOTE}export const CHUNK = {CH}, FILES = new Set({json.dumps(lst)});\nexport const FALAK = {hx(FALAK)}, TETOK = {hx(TETOK)};\n"); log(len(lst), 'adatfájl', tot // 1024, 'kB, a legnagyobb', max(os.path.getsize(f'{OUT}/{n}.js') for n in lst) // 1024, 'kB')
pickle.dump(dict(g=g, K=K, fl=fl, rf=rf, x=x, z=z), open(d + '/hazak.pkl', 'wb'))
