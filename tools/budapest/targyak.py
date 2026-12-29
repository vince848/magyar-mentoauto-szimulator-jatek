"""Valódi városi tárgyak: fák, bokrok, lámpák, padok, kukák, megállók, kerítések, falak, sövények, villanyoszlopok és -vezetékek…
python targyak.py ADATMAPPA   (előtte: fak.py)   → data/var/{i}_{j}.js, data/var/lista.js
Források: OpenStreetMap / Overture (ODbL); Meta – WRI fakorona-magasságtérkép (CC BY 4.0, Taylor Geospatial Engine Labs kiadása), feldolgozva."""
import sys, os, json, zlib, base64, math, collections as C, time, numpy as np, shapely, pyarrow.parquet as pq
from scipy.spatial import cKDTree
from kozos import WORLD as W, xz
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../data/var'); TILE, CH, CELL = 320, 16, 16; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:5.0f}s', *a, flush=True)
# a sorrend a js/world/varos.js T és V felsorolásával egyezik
PT = ['fa', 'fenyo', 'oszlopos', 'nyir', 'bokor', 'lampa', 'parklampa', 'fuggolampa', 'pad', 'kuka', 'tuzcsap', 'megallo', 'varo', 'ivokut', 'poller', 'kapu', 'postalada', 'bringatarolo', 'villanyoszlop', 'tavvezetek', 'munkaoszlop', 'szobor', 'szokokut', 'kapcsoloszekreny', 'tolto', 'tabla', 'automata', 'jegyautomata', 'szelektiv', 'sorompo', 'bubi', 'telefon', 'ora', 'zaszlo', 'toronylampa', 'kiallo']; TI = {k: i for i, k in enumerate(PT)}
LN = ['racs', 'drot', 'beton', 'deszka', 'fal', 'sovony', 'tamfal', 'szalagkorlat', 'vezetek', 'nagyfesz', 'kotel']; LI = {k: i for i, k in enumerate(LN)}
def world(col):
    g = shapely.from_wkb(np.array(col.to_pylist(), dtype=object)); return shapely.transform(g, lambda c: np.column_stack(xz(c[:, 0], c[:, 1])))
tag = lambda v: dict(v) if v is not None else {}
def num(v, d=None):
    try: return float(str(v).replace(',', '.').replace('m', '').strip())
    except ValueError: return d
KI = pq.read_table(D + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry']); G = world(KI['geometry']); cl = np.array(KI['class'].to_pylist(), dtype=object); TG = [tag(v) for v in KI['source_tags'].to_pylist()]; ty = shapely.get_type_id(G); log('tárgyak', len(G))
SG = pq.read_table(D + '/seg.parquet', columns=['subtype', 'class', 'geometry']); sc = np.array(SG['class'].to_pylist(), dtype=object); ss = np.array(SG['subtype'].to_pylist(), dtype=object); S = world(SG['geometry']); WALK = {'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track', 'bridleway'}
road = S[(ss == 'road') & ~np.isin(sc, list(WALK))]; anyp = S[ss == 'road']; TR, TA = shapely.STRtree(road), shapely.STRtree(anyp)
def toward(x, z, tree, arr):
    """A legközelebbi út felé mutató irány (fok/256 egységben) és a távolság."""
    p = shapely.points(x, z); i = tree.nearest(p); q = shapely.get_coordinates(shapely.line_interpolate_point(arr[i], shapely.line_locate_point(arr[i], p))); dx, dz = q[:, 0] - x, q[:, 1] - z; return np.arctan2(dx, dz), np.hypot(dx, dz)
P = []  # (x, z, fajta, irány, jelző)
def add(k, x, z, a=None, h=None):
    n = len(x); P.append(np.c_[x, z, np.full(n, TI[k]), np.zeros(n) if a is None else a, np.zeros(n) if h is None else h])
hidden = np.array([t.get('indoor') == 'yes' or t.get('location') in ('underground', 'indoor') or str(t.get('level', '0'))[:1] == '-' or str(t.get('layer', '0'))[:1] == '-' or t.get('tunnel') == 'yes' for t in TG])
def pick(*k):
    i = np.flatnonzero(np.isin(cl, k) & ~hidden); c = shapely.centroid(G[i]); return i, shapely.get_x(c), shapely.get_y(c)
DIR = {'N': 0, 'NE': 45, 'E': 90, 'SE': 135, 'S': 180, 'SW': 225, 'W': 270, 'NW': 315}
def facing(i, a):  # a felvett irány erősebb; a játékban 0 = dél (z+), kelet = 90°
    for n, k in enumerate(i):
        v = str(TG[k].get('direction', '')).split(';')[0].split('-')[0]; v = DIR.get(v, num(v))
        if v is not None: r = math.radians(v); a[n] = math.atan2(math.sin(r), -math.cos(r))
    return a
# ── lámpák
i, x, z = pick('street_lamp'); a, d = toward(x, z, TR, road); hang = np.array([TG[k].get('support') == 'wire' or TG[k].get('lamp_mount') == 'suspended' for k in i]); mast = np.array([TG[k].get('lamp_mount') == 'high_mast' for k in i]); park = (d > 11) & ~hang & ~mast; hh = np.array([num(TG[k].get('height'), 0) or 0 for k in i]); a2, _ = toward(x, z, TA, anyp)
for k, m in (('fuggolampa', hang), ('toronylampa', mast), ('parklampa', park), ('lampa', ~(hang | mast | park))): add(k, x[m], z[m], np.where(park, a2, a)[m], np.clip(hh[m] * 4, 0, 255))
log('lámpa', len(i), 'ebből park', int(park.sum()), 'függő', int(hang.sum()))
for k, cs in dict(pad=['bench'], kuka=['waste_basket'], ivokut=['drinking_water'], postalada=['post_box'], bringatarolo=['bicycle_parking'], kapcsoloszekreny=['street_cabinet'], tolto=['charging_station'], szelektiv=['recycling'], bubi=['bicycle_rental'], tabla=['information'], szobor=['artwork'], szokokut=['fountain'], telefon=['telephone'], ora=['clock'], zaszlo=['flagpole'], poller=['bollard'], kapu=['gate'], sorompo=['lift_gate'], munkaoszlop=['catenary_mast'], tuzcsap=['fire_hydrant'], megallo=['bus_stop'], kiallo=['cycle_barrier']).items():
    i, x, z = pick(*cs); t = [TG[q] for q in i]; m = np.ones(len(i), bool); f = np.zeros(len(i)); road_ = k in ('postalada', 'kapcsoloszekreny', 'tolto', 'megallo', 'kapu', 'sorompo', 'munkaoszlop', 'bubi', 'telefon')
    if k == 'tuzcsap': m = np.array([q.get('fire_hydrant:type', 'pillar') == 'pillar' for q in t])
    if k == 'szobor': m = np.array([q.get('artwork_type') not in ('mural', 'relief', 'graffiti', 'mosaic', 'plaque') for q in t]); f = np.array([{'bust': 1, 'stone': 2, 'installation': 3}.get(q.get('artwork_type'), 0) for q in t])
    if k == 'tabla': m = np.array([q.get('information') in ('board', 'map', 'guidepost', 'terminal') for q in t]); f = np.array([q.get('information') == 'guidepost' for q in t])
    if k == 'bringatarolo': f = np.clip([num(q.get('capacity'), 6) or 6 for q in t], 2, 40)
    if k == 'bubi': f = np.clip([num(q.get('capacity'), 12) or 12 for q in t], 4, 40)
    if k == 'megallo': f = np.array([(q.get('shelter') == 'yes') + 2 * (q.get('bench') == 'yes') + 4 * (q.get('bin') == 'yes') for q in t])
    if k == 'pad': f = np.array([q.get('backrest') == 'no' for q in t])
    if k == 'szokokut': f = np.clip(np.sqrt(shapely.area(G[i]) / math.pi) * 4, 0, 120)
    if not len(i): continue
    a, d = toward(x, z, TR if road_ else TA, road if road_ else anyp); a = facing(i, a); add(k, x[m], z[m], a[m], np.asarray(f, float)[m]); log(k, int(m.sum()))
i, x, z = pick('vending_machine'); v = np.array([TG[k].get('vending', '') for k in i], dtype=object); a, d = toward(x, z, TR, road); m = v == 'parking_tickets'; add('jegyautomata', x[m], z[m], a[m]); m = np.isin(v, ['public_transport_tickets', 'drinks', 'coffee', 'sweets']); add('automata', x[m], z[m], a[m])
# ── villanyoszlopok a vezeték irányával
ln = np.flatnonzero(np.isin(cl, ['minor_line', 'power_line']) & (ty == 1)); PL = G[ln]; TP = shapely.STRtree(PL)
for k, cs in (('villanyoszlop', ['power_pole']), ('tavvezetek', ['power_tower'])):
    i, x, z = pick(*cs); p = shapely.points(x, z); j = TP.nearest(p); L = PL[j]; s = shapely.line_locate_point(L, p); u = shapely.get_coordinates(shapely.line_interpolate_point(L, np.maximum(0, s - 3))); w = shapely.get_coordinates(shapely.line_interpolate_point(L, s + 3)); add(k, x, z, np.arctan2(w[:, 0] - u[:, 0], w[:, 1] - u[:, 1]), np.clip([(num(TG[q].get('height'), 0) or 0) * 4 for q in i], 0, 255)); log(k, len(i))
# ── fák: magasságtérkép + felvett fák + fasorok
crown = np.load(D + '/chmfak.npz')['p'].astype(float); crown[:, 1] -= 1.8  # a két forrás közti, méréssel meghatározott eltolás
LT = pq.read_table(D + '/land.parquet', columns=['class', 'geometry', 'source_tags']); lc = np.array(LT['class'].to_pylist(), dtype=object); LG = world(LT['geometry']); LTG = [tag(v) for v in LT['source_tags'].to_pylist()]; lt = np.array([t.get('leaf_type', '') for t in LTG], dtype=object); lty = shapely.get_type_id(LG)
HG = world(pq.read_table(D + '/haz.parquet', columns=['geometry'])['geometry']); TH = shapely.STRtree(shapely.buffer(HG, -0.8, quad_segs=1)); bad = np.zeros(len(crown), bool); bad[np.unique(TH.query(shapely.points(crown[:, 0], crown[:, 1]), predicate='intersects')[0])] = True; crown = crown[~bad]; log('korona házon', int(bad.sum()), 'marad', len(crown))
# a tűlevelű erdőfoltok fái
nf = LG[np.isin(lc, ['forest', 'wood']) & (lt == 'needleleaved') & np.isin(lty, (3, 6))]; needle = np.zeros(len(crown), bool); needle[np.unique(shapely.STRtree(nf).query(shapely.points(crown[:, 0], crown[:, 1]), predicate='intersects')[0])] = True
it = np.flatnonzero((lc == 'tree') & (lty == 0)); ox, oz = shapely.get_x(LG[it]), shapely.get_y(LG[it]); CT = cKDTree(crown[:, :2]); Q = CT.query_ball_point(np.c_[ox, oz], 4.2); kill = np.zeros(len(crown), bool); oh = np.zeros(len(it))
for n, q in enumerate(Q):
    if q: kill[q] = True; oh[n] = crown[q, 2].max()
    h = num(LTG[it[n]].get('height'));
    if h and 1 < h < 45: oh[n] = h
def sort(t):
    s = ' '.join(str(t.get(k, '')) for k in ('species', 'genus', 'taxon', 'taxon:genus')).lower()
    if 'pyramid' in s or 'fastig' in s or 'populus' in s or 'jegenye' in s or 'cupress' in s: return 'oszlopos'
    if 'betula' in s: return 'nyir'
    return 'fenyo' if t.get('leaf_type') == 'needleleaved' or any(k in s for k in ('pinus', 'picea', 'abies', 'thuja', 'taxus', 'fenyő')) else 'fa'
sp = np.array([sort(LTG[k]) for k in it], dtype=object); rnd = np.random.default_rng(3); oh = np.where(oh < 2.5, 4.5 + rnd.random(len(it)) * 2.5, oh)
# fasor: a vonalhoz közeli koronák ráigazítva, a hosszú hézagok kitöltve
rows = LG[(lc == 'tree_row') & (lty == 1)]; TW = shapely.STRtree(rows); live = np.flatnonzero(~kill); p = shapely.points(crown[live, 0], crown[live, 1]); k, j = TW.query(p, predicate='dwithin', distance=3.2); u, f = np.unique(k, return_index=True); j = j[f]; q = shapely.get_coordinates(shapely.line_interpolate_point(rows[j], shapely.line_locate_point(rows[j], p[u]))); crown[live[u], 0] = q[:, 0]; crown[live[u], 1] = q[:, 1]
crown, needle = crown[~kill], needle[~kill]; ALL = cKDTree(np.r_[crown[:, :2], np.c_[ox, oz]]); fx, fz = [], []
for L in rows:
    n = int(L.length // 9); s = (np.arange(n + 1) + .5) * L.length / (n + 1); c = shapely.get_coordinates(shapely.line_interpolate_point(L, s)); m = ALL.query(c)[0] > 7; fx += c[m, 0].tolist(); fz += c[m, 1].tolist()
for k in np.unique(sp): m = sp == k; add(k, ox[m], oz[m], rnd.random(int(m.sum())) * 6.28 - 3.14, oh[m] * 4)
add('fa', np.array(fx), np.array(fz), rnd.random(len(fx)) * 6.28 - 3.14, (5 + rnd.random(len(fx)) * 3) * 4); i = np.flatnonzero((lc == 'shrub') & (lty == 0)); add('bokor', shapely.get_x(LG[i]), shapely.get_y(LG[i])); log('korona', len(crown), 'tűlevelű', int(needle.sum()), 'felvett fa', len(it), 'fasorhoz igazítva', len(u), 'hézagba', len(fx), 'bokor', len(i))
# ── vonalak
SEG = C.defaultdict(list); tot = C.Counter()
def lines(k, g, h):
    for L in (g.geoms if hasattr(g, 'geoms') else [g]):
        L = L.exterior if L.geom_type == 'Polygon' else L
        wire = k in ('vezetek', 'nagyfesz'); c = shapely.get_coordinates(L if wire else shapely.simplify(L, .12)); run, last = [], None
        if not wire:  # legfeljebb 40 m-es szakaszok
            o = [c[0]]
            for a, b in zip(c[:-1], c[1:]): n = max(1, math.ceil(math.hypot(*(b - a)) / 40)); o += [a + (b - a) * t / n for t in range(1, n + 1)]
            c = np.array(o)
        for a, b in zip(c[:-1], c[1:]):
            m = (a + b) / 2; t = (int((m[0] - W['minX']) // TILE), int((m[1] - W['minZ']) // TILE))
            if t != last or len(run) > 250:
                if len(run) > 1: SEG[last].append((LI[k], h, run))
                run, last = [a], t
            run.append(b)
        if len(run) > 1: SEG[last].append((LI[k], h, run))
        tot[k] += L.length / 1000
FT = {'railing': 'racs', 'metal': 'racs', 'bars': 'racs', 'chain_link': 'drot', 'wire': 'drot', 'net': 'drot', 'concrete': 'beton', 'wood': 'deszka', 'slatted': 'deszka'}
for i in np.flatnonzero(np.isin(cl, ['fence', 'wall', 'hedge', 'retaining_wall', 'guard_rail', 'minor_line', 'power_line', 'city_wall']) & ~hidden & (ty != 0)):
    t, c = TG[i], cl[i]; h = num(t.get('height'), 0) or 0
    if c == 'fence': k = FT.get(t.get('fence_type') or t.get('material'), 'drot' if G[i].length > 260 else 'racs')
    else: k = {'wall': 'fal', 'city_wall': 'fal', 'hedge': 'sovony', 'retaining_wall': 'tamfal', 'guard_rail': 'szalagkorlat', 'minor_line': 'vezetek', 'power_line': 'nagyfesz'}[c]
    lines(k, G[i], min(255, round(h * 10)) if 0 < h < 9 else 0)
log('vonalak, km', {k: round(v) for k, v in tot.items()})
# ── csomagolás
P = np.concatenate(P); P = P[(P[:, 0] >= W['minX']) & (P[:, 0] < W['maxX']) & (P[:, 1] >= W['minZ']) & (P[:, 1] < W['maxZ'])]; ang = np.round((P[:, 3] % (2 * math.pi)) / (2 * math.pi) * 256).astype(int) % 256
def zz(v):
    v = np.asarray(v, int); v = np.where(v >= 0, v * 2, -v * 2 - 1); o = bytearray()
    for q in v.tolist():
        while q > 127: o.append(q & 127 | 128); q >>= 7
        o.append(q)
    return bytes(o)
def tiles(x, z): return ((x - W['minX']) // TILE).astype(int), ((z - W['minZ']) // TILE).astype(int)
split = lambda v: (lambda b: (b & 255).astype(np.uint8).tobytes() + (b >> 8).astype(np.uint8).tobytes())(np.asarray(v).astype(np.uint16))
pi, pj = tiles(P[:, 0], P[:, 1]); ci, cj = tiles(crown[:, 0], crown[:, 1]); ok = (crown[:, 0] >= W['minX']) & (crown[:, 1] >= W['minZ']) & (crown[:, 0] < W['maxX']) & (crown[:, 1] < W['maxZ']); crown, needle, ci, cj = crown[ok], needle[ok], ci[ok], cj[ok]
qx, qz = ((crown[:, 0] - W['minX'] - ci * TILE) * 2).astype(int), ((crown[:, 1] - W['minZ'] - cj * TILE) * 2).astype(int); N = TILE // CELL; cell = (qz // 32) * N + qx // 32; hq = np.clip(np.round((crown[:, 2] - 3) / 2), 0, 15).astype(int); wide = crown[:, 3] > 1.1 + crown[:, 2] * .17; code = qx % 32 | (qz % 32) << 5 | hq << 10 | wide.astype(int) << 14 | needle.astype(int) << 15
os.makedirs(OUT, exist_ok=True); [os.remove(f'{OUT}/{f}') for f in os.listdir(OUT)]; NOTE = '// Előállította: tools/budapest. Adatok: © OpenStreetMap közreműködők (ODbL), Overture Maps Foundation; fák: Meta/WRI Canopy Height Map v2, Taylor Geospatial Engine Labs (CC BY 4.0), feldolgozva.\n'; big, names = [], []
tk, pk_ = (ci // CH) * 100 + cj // CH, (pi // CH) * 100 + pj // CH
for k in sorted(set(np.unique(tk)) | set(np.unique(pk_))):
    a, b = k // 100, k % 100; I = np.flatnonzero(tk == k); t = (cj[I] - b * CH) * CH + ci[I] - a * CH; o = np.lexsort((code[I], cell[I], t)); I, t = I[o], t[o]; cnt = np.bincount(t * N * N + cell[I], minlength=CH * CH * N * N).astype(np.uint8)
    J = np.flatnonzero(pk_ == k); t = (pj[J] - b * CH) * CH + pi[J] - a * CH; o = np.lexsort((P[J, 0], P[J, 2], t)); J, t = J[o], t[o]; ln_, lk, lh, lv, lx, lz = np.zeros(CH * CH, int), [], [], [], [], []
    for tj in range(CH):
        for ti in range(CH):
            q = SEG.get((a * CH + ti, b * CH + tj), []); ln_[tj * CH + ti] = len(q); X, Z = W['minX'] + (a * CH + ti) * TILE, W['minZ'] + (b * CH + tj) * TILE
            for kind, h, r in q: v = np.round((np.array(r) - [X, Z]) * 10).astype(int); lk.append(kind); lh.append(h); lv.append(len(v)); d_ = np.diff(v, axis=0, prepend=[[0, 0]]); lx += d_[:, 0].tolist(); lz += d_[:, 1].tolist()
    parts = dict(tc=cnt.tobytes(), tr=split(code[I]), pn=split(np.bincount(t, minlength=CH * CH)), pt=P[J, 2].astype(np.uint8).tobytes(), px=split(np.round((P[J, 0] - W['minX'] - pi[J] * TILE) * 10)), pz=split(np.round((P[J, 1] - W['minZ'] - pj[J] * TILE) * 10)), pa=ang[J].astype(np.uint8).tobytes(), ph=np.clip(np.round(P[J, 4]), 0, 255).astype(np.uint8).tobytes(), ln=split(ln_), lk=bytes(lk), lh=bytes(lh), lv=bytes(lv), lx=zz(lx), lz=zz(lz)); raw = b''; meta = dict(i=int(a * CH), j=int(b * CH), parts={})
    for n, v in parts.items(): meta['parts'][n] = [len(raw), len(v)]; raw += v
    names.append(f'{a}_{b}'); s = f"{NOTE}export const meta = {json.dumps(meta, separators=(',', ':'))};\nexport const data = '{base64.b64encode(zlib.compress(raw, 9)).decode()}';\n"; open(f'{OUT}/{names[-1]}.js', 'w').write(s); big.append(len(s))
open(f'{OUT}/lista.js', 'w').write(f'{NOTE}export const CHUNK = {CH}, FILES = new Set({json.dumps(names)});\n'); log(len(names), 'adatfájl', sum(big) // 1024, 'kB, legnagyobb', max(big) // 1024, 'kB; pontok', len(P))
# a stop- és elsőbbségadás-táblák valódi helye (a játék a kereszteződés karjaihoz köti)
i, x, z = pick('stop', 'give_way'); o = [[int(cl[k] == 'stop'), round(a), round(b)] for k, a, b in zip(i, x, z)]; open(os.path.join(OUT, '../bp-tablak.js'), 'w').write(NOTE + 'export const TABLAK = ' + json.dumps([[q[1:] for q in o if q[0]], [q[1:] for q in o if not q[0]]], separators=(',', ':')) + ';\n'); log('táblák', len(o))
