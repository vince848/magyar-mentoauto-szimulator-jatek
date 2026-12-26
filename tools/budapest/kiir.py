"""4. lépés: tömör adatfájlok a játéknak (data/bp-*.js).  python kiir.py ADATMAPPA"""
import sys, os, zlib, base64, json, pickle, collections as C, numpy as np, pyarrow.parquet as pq, shapely
from scipy import ndimage as nd
from szintek import geo, raster, log, W, GX, GZ
from kozos import *
import korhaz
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data'); os.makedirs(OUT, exist_ok=True)
CLS = ['street', 'avenue', 'tram', 'highway', 'one', 'one2', 'ramp', 'half', 'drive']
NOTE = '// Előállította: tools/budapest. Adatok: © OpenStreetMap közreműködők (ODbL), Overture Maps Foundation; domborzat: Terrain Tiles.\n'
def split(a):  # kétbájtos számok alsó/felső bájtja külön: jobban tömörül
    a = np.asarray(a).astype('<i2'); b = a.view(np.uint8).reshape(-1, 2); return b[:, 0].tobytes() + b[:, 1].tobytes()
def write(name, meta, parts):
    raw = b''; meta['parts'] = {}
    for k, v in parts.items(): meta['parts'][k] = [len(raw), len(v)]; raw += v
    z = base64.b64encode(zlib.compress(raw, 9)).decode(); open(f'{OUT}/{name}.js', 'w').write(f"{NOTE}export const meta = {json.dumps(meta, ensure_ascii=False, separators=(',', ':'))};\nexport const data = '{z}';\n"); log(name, 'nyers', len(raw) // 1024, 'kB → fájl', os.path.getsize(f'{OUT}/{name}.js') // 1024, 'kB')

def kettos(E):
    """Kétszer rögzített, egymáson futó kétirányú pályák (pl. Szabadság híd): csak az egyik marad, a csonka bekötésekkel együtt."""
    G = C.defaultdict(list); drop = set(); L = lambda e: float(np.hypot(*np.diff(e['P'], axis=0).T).sum())
    for i, e in enumerate(E):
        if e['name'] and not e['ow'] and L(e) > 100: G[e['name'], e['k']].append(i)
    for g in G.values():
        for a, i in enumerate(g):
            for j in g[a + 1:]:
                if i in drop or j in drop or abs(L(E[i]) / L(E[j]) - 1) > .1: continue
                P, Q = shapely.linestrings(E[i]['P']), shapely.linestrings(E[j]['P'])
                if max(shapely.distance(shapely.points(E[i]['P']), Q).max(), shapely.distance(shapely.points(E[j]['P']), P).max()) < 14: drop.add(j); print('kettős pálya törölve:', E[j]['name'], round(L(E[j])), 'm')
    near = {E[j][k] for j in drop for k in 'uv'}
    while True:
        deg = C.Counter(e[k] for i, e in enumerate(E) if i not in drop for k in 'uv'); more = [i for i, e in enumerate(E) if i not in drop and L(e) < 60 and any(e[k] in near and deg[e[k]] == 1 for k in 'uv')]
        if not more: break
        drop.update(more); near |= {E[i][k] for i in more for k in 'uv'}
    return [e for i, e in enumerate(E) if i not in drop]

def roads(D):
    E, pos, y = D['E'], D['pos'], D['y']; used = {e[k] for e in E for k in 'uv'}; pos = {n: p for n, p in pos.items() if n in used}; ids = {n: i for i, n in enumerate(pos)}; names = {'': 0}
    E.sort(key=lambda e: (int(e['P'][0][0] // 640), int(e['P'][0][1] // 640))); P = np.array([pos[n] for n in ids])
    X, Z, Y, F = [], [], [], []
    for e in E:
        q = np.round(e['P'] * 10).astype(int); a = np.diff(q, axis=0); a[1:] = a[1:] - a[:-1]; d = a[:-1]  # az utolsó pont a b csomópont
        X.append(d[:, 0]); Z.append(d[:, 1]); h = np.round(e['Y'] * 100).astype(int); Y.append(np.diff(h)); F.append(e['fl'])
    hal, lit = D['hal'], D['lit']; csop = C.defaultdict(list); [csop[hal.get(n, n)].append(n) for n in ids]; hid = {h: i + 1 for i, h in enumerate(h for h, l in csop.items() if len(l) > 1)}
    Z_ = [(i, min(65535, round(z * e['len'] * 10)), l) for i, e in enumerate(E) for z, l in sorted(e.get('zeb') or [])]; fill = [[ids[csop[h][0]], [[round(float(v), 1) for v in p] for p in q]] for h, q in D['fill'] if h in csop]
    b8 = lambda k, m=20: np.array([min(255, round(e[k] * m)) for e in E]).astype(np.uint8).tobytes()
    write('bp-utak', dict(fill=fill, nodes=len(ids), edges=len(E), samples=int(sum(e['n'] for e in E)), names=None, cls=CLS) | dict(names=[names.setdefault(e['name'], len(names)) for e in E] and list(names)), {
        'nx': np.round(P[:, 0] * 10).astype('<i4').tobytes(), 'nz': np.round(P[:, 1] * 10).astype('<i4').tobytes(), 'ny': np.array([round(y[n] * 100) for n in ids]).astype('<i4').tobytes(), 'nr': np.array([round(D['rnd'].get(n, 0) * 5) for n in ids]).astype(np.uint8).tobytes(),
        'h': b8('half'), 'w': b8('walk'), 'wl': b8('wl'), 'sv': b8('sav', 1), 'nh': np.array([hid.get(hal.get(n, n), 0) for n in ids]).astype('<u2').tobytes(), 'nl': np.array([hal.get(n, n) in lit for n in ids]).astype(np.uint8).tobytes(),
        'ze': np.array([z[0] for z in Z_]).astype('<u2').tobytes(), 'zs': np.array([z[1] for z in Z_]).astype('<u2').tobytes(), 'zl': np.array([z[2] for z in Z_]).astype(np.uint8).tobytes(),
        'u': np.array([ids[e['u']] for e in E]).astype('<u2').tobytes(), 'v': np.array([ids[e['v']] for e in E]).astype('<u2').tobytes(), 'nm': np.array([names[e['name']] for e in E]).astype('<u2').tobytes(), 'n': np.array([e['n'] for e in E]).astype('<u2').tobytes(),
        'k': np.array([CLS.index(e['k']) for e in E]).astype(np.uint8).tobytes(), 'c': np.array([e['cls'] for e in E]).astype(np.uint8).tobytes(), 'f': np.array([e['ow'] * 1 + bool(e.get('alagut')) * 2 + ('híd' in e['name'] and 1 in e['fl']) * 4 + (e['fl'] == 1).any() * 8 + bool(e.get('ring')) * 16 for e in E]).astype(np.uint8).tobytes(), 'sp': np.array([min(e['spd'] or 0, 130) for e in E]).astype(np.uint8).tobytes(),
        'x': split(np.concatenate(X)), 'z': split(np.concatenate(Z)), 'y': split(np.concatenate(Y)), 'fl': np.concatenate(F).astype(np.uint8).tobytes()})

def land(D):
    T, G = geo('cover', ['subtype']); code = dict(forest=2, crop=4, urban=1, grass=3, shrub=3, barren=1, wetland=3); A = raster(G, [code.get(r['subtype'], 0) for r in T], 40).copy()
    T, G = geo('landuse', ['subtype', 'class', 'names']); q = lambda r: 3 if r['subtype'] in ('park', 'recreation', 'golf', 'cemetery', 'managed') or r['class'] in ('meadow', 'allotments', 'orchard', 'cemetery') else 4 if r['subtype'] in ('agriculture',) else 5 if r['class'] in ('industrial', 'railway') else 1 if r['subtype'] in ('residential', 'developed') else 0
    k = [i for i in sorted(range(len(T)), key=lambda i: (q(T[i]) == 3, q(T[i]) == 5)) if q(T[i]) and G[i].geom_type != 'Point' and G[i].area > 900]; B = raster(G[k], [q(T[i]) for i in k], 40); A[B > 0] = B[B > 0]
    T2, G2 = geo('land', ['subtype', 'class']); k = [i for i, r in enumerate(T2) if r['subtype'] == 'forest' and G2[i].area > 1500]; B = raster(G2[k], [2] * len(k), 40); A[B > 0] = 2
    hos = [(r['names']['primary'], g.centroid.x, g.centroid.y, g.area) for r, g in zip(T, G) if r['class'] in ('hospital',) and r['names'] and g.geom_type != 'Point']; json.dump(sorted(hos, key=lambda h: -h[3]), open(sys.argv[1] + '/korhaz.json', 'w'), ensure_ascii=False)
    # beépítés 80 m-es mezőkben, a valódi alaprajzok mérete és sűrűsége alapján
    B = pq.read_table(sys.argv[1] + '/epulet.parquet'); b = B['bbox'].combine_chunks(); g = lambda k: b.field(k).to_numpy(); x0, z1 = xz(g('xmin'), g('ymin')); x1, z0 = xz(g('xmax'), g('ymax')); a = (x1 - x0) * (z1 - z0) * .72; fl = B['num_floors'].to_numpy(zero_copy_only=False).astype(float); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    ok = (a > 35) & (cx > W['minX']) & (cx < W['maxX']) & (cz > W['minZ']) & (cz < W['maxZ']); a, fl, cx, cz = a[ok], fl[ok], cx[ok], cz[ok]; n, m = GX // 80, GZ // 80; q = ((cz - W['minZ']) // 80).astype(int) * n + ((cx - W['minX']) // 80).astype(int); S = lambda w, s=1.1: nd.gaussian_filter(np.bincount(q, w, n * m).reshape(m, n).astype(float), s)
    N, A1, A2 = S(np.ones(len(a))), S(np.minimum(a, 4000)), S(np.minimum(a, 4000) ** 2); cov = A1 / 6400; big = A2 / np.maximum(A1, 1); f = ~np.isnan(fl); Fl = S(np.where(f, np.nan_to_num(fl), 0) * a) / np.maximum(S(f * a), 1e-9); Fl[S(f * 1.) < .15] = 0; ind = nd.zoom((A == 5).astype(float), (m / A.shape[0], n / A.shape[1]), order=1) > .45
    K = np.zeros((m, n), np.uint8); K[(N > .25)] = 3; K[(cov > .1) & (cov < .33) & (big > 420)] = 4; K[(cov >= .2) & (big > 330) & (Fl > 0) & (Fl < 5)] = 2; K[(cov > .33) & (big > 260)] = 2
    gx, gz = np.meshgrid(W['minX'] + 40 + 80 * np.arange(n), W['minZ'] + 40 + 80 * np.arange(m)); K[(cov > .4) & (big > 380) & (np.hypot(gx - 700, gz - 200) < 4300)] = 1; K[(K == 3) & (cov < .17) & (gx < -300) & (gz < 7500)] = 6; K[ind & (N > .1)] = 5
    print('beépítés', {k: int((K == k).sum()) for k in range(7)}, 'táj', {k: int((A == k).sum()) for k in range(6)}); return A.astype(np.uint8), K

def fuel(D, want=44):
    """Valódi benzinkutak helyei, egyenletesen szétosztva."""
    T = pq.read_table(sys.argv[1] + '/place.parquet', columns=['basic_category', 'geometry', 'confidence']).to_pylist(); T = [r for r in T if r['basic_category'] in ('gas_station', 'fueling_station') and r['confidence'] > .6]
    P = np.array([xz(*shapely.get_coordinates(shapely.from_wkb(r['geometry']))[0]) for r in T]); P = P[(P[:, 0] > W['minX'] + 400) & (P[:, 0] < W['maxX'] - 400) & (P[:, 1] > W['minZ'] + 400) & (P[:, 1] < W['maxZ'] - 400)]; w = 1 + np.hypot(P[:, 0], P[:, 1]) / 6000
    Q = [int(np.hypot(P[:, 0] - 2000, P[:, 1]).argmin())]
    while len(Q) < want: d = np.min([np.hypot(*(P - P[q]).T) for q in Q], axis=0) / w; Q.append(int(d.argmax()))
    return [[int(round(x)) for x in P[q]] for q in Q]

if __name__ == '__main__':
    D = pickle.load(open(sys.argv[1] + '/szint.pkl', 'rb')); D['E'] = kettos(D['E']); korhaz.utak(D, sys.argv[1]); roads(D); pickle.dump(dict(E=[{k: e[k] for k in ('P', 'half', 'walk', 'fl', 'k', 'tun', 'cls')} for e in D['E']], fill=[q for h, q in D['fill']]), open(sys.argv[1] + '/utak.pkl', 'wb')); A, K = land(D); T = np.round(D['T'] * 10).astype(int); d = np.diff(np.pad(T, ((0, 0), (1, 0))), axis=1); d[1:] = d[1:] - d[:-1]
    # magasan fekvő tavak nem a Duna szintjén vannak: a játék egyetlen vízszintjéhez csak a Duna és a sík vidék vizei tartoznak
    S = D['S'].copy(); lab, n = nd.label(S < 0); up = nd.zoom(D['T'], (S.shape[0] / D['T'].shape[0], S.shape[1] / D['T'].shape[1]), order=1); med = nd.median(up, lab, np.arange(1, n + 1)); bad = np.concatenate([[False], med > 9])[lab]; print('vizek', n, 'ebből magasan', int((med > 9).sum()))
    wet = (S < 0) & ~bad; far = nd.distance_transform_edt(~wet) * 20; S = np.where((S >= 0) | bad, np.where(far > 60, 63, np.where(bad, np.minimum(far, 63), S)), S); S = np.clip(np.round(S * 2), -127, 127).astype(np.int8)
    write('bp-terep', dict(world=W, fuel=fuel(D), h=[*T.shape, 40], shore=[*S.shape, 20], land=[*A.shape, 40], kind=[*K.shape, 80]), dict(h=split(d.ravel()), shore=S.tobytes(), land=A.tobytes(), kind=K.tobytes()))
