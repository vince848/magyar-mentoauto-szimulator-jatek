"""A talaj valódi burkolata: parkok, gyepek, gyalogutak, lépcsők, szerviz- és parkolóutak, terek, pályák, játszóterek, virágágyak, medencék, kifutópályák; parkolóhelyek.
python talaj.py ADATMAPPA   → data/talaj/{i}_{j}.js, lista.js.  Forrás: OpenStreetMap / Overture (ODbL)."""
import sys, os, json, zlib, base64, math, collections as C, time, concurrent.futures as cf, numpy as np, shapely, pyarrow.parquet as pq
from kozos import WORLD as W, xz
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/talaj'); TILE, CH = 320, 16; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:5.0f}s', *a, flush=True)
# a js/world/talaj.js ANYAG felsorolásával egyező sorrend
MAT = ['aszfalt', 'lapko', 'murva', 'gyep', 'gumi', 'homok', 'palya', 'virag', 'viz']; MI = {k: i for i, k in enumerate(MAT)}
# részletek: a közeli mezőkben épülő tárgyak
EX = ['foci', 'kosar', 'tenisz', 'roplabda', 'kezi', 'pingpong', 'jatszoter', 'hely', 'gorpark', 'fitnesz']; XI = {k: i for i, k in enumerate(EX)}
def world(col): return shapely.transform(shapely.from_wkb(np.array(col.to_pylist(), dtype=object)), lambda c: np.column_stack(xz(c[:, 0], c[:, 1])))
tag = lambda v: dict(v) if v is not None else {}
def num(v, d=None):
    try: return float(str(v).replace(',', '.').replace('m', '').strip())
    except ValueError: return d
SURF = {'asphalt': 'aszfalt', 'paved': 'aszfalt', 'concrete': 'aszfalt', 'concrete:plates': 'aszfalt', 'metal': 'aszfalt', 'wood': 'aszfalt', 'paving_stones': 'lapko', 'sett': 'lapko', 'cobblestone': 'lapko', 'unhewn_cobblestone': 'lapko', 'paving_stones:lanes': 'lapko', 'bricks': 'lapko', 'grass_paver': 'gyep', 'gravel': 'murva', 'fine_gravel': 'murva', 'unpaved': 'murva', 'dirt': 'murva', 'ground': 'murva', 'compacted': 'murva', 'pebblestone': 'murva', 'earth': 'murva', 'recreation_paved': 'aszfalt', 'recreation_grass': 'gyep', 'grass': 'gyep', 'artificial_turf': 'gyep', 'recreation_sand': 'homok', 'sand': 'homok', 'tartan': 'gumi', 'rubber': 'gumi', 'clay': 'gumi', 'acrylic': 'palya', 'woodchips': 'murva'}
I_, E_ = [], []  # (réteg, anyag, szélesség, alakzat), (fajta, x, z, irány, fél hossz, fél szélesség)
def poly(m, g, z): 
    for q in (g.geoms if hasattr(g, 'geoms') else [g]):
        if q.geom_type == 'Polygon' and q.area > 1.5: I_.append((z, MI[m], 0, q))
def line(m, g, w, z): I_.append((z, MI[m], max(3, min(255, round(w * 10))) if w < 25.5 else 255, g)) if g.length > .8 else None
def obb(g):
    r = shapely.minimum_rotated_rectangle(g); c = shapely.get_coordinates(r)
    if len(c) < 4: return None
    a, b = c[1] - c[0], c[2] - c[1]; la, lb = math.hypot(*a), math.hypot(*b); m = shapely.centroid(r)
    if la < lb: a, la, lb = b, lb, la
    return m.x, m.y, math.atan2(a[0], a[1]), la / 2, lb / 2
def extra(k, g):
    o = obb(g)
    if o: E_.append((XI[k], *o))
# ── területek
LU = pq.read_table(D + '/landuse.parquet', columns=['class', 'surface', 'geometry', 'source_tags']); G = world(LU['geometry'])
GREEN = {'park': 0, 'village_green': 0, 'recreation_ground': 0, 'golf_course': 0, 'cemetery': 0, 'grave_yard': 0, 'meadow': 0, 'dog_park': 1, 'garden': 1, 'grass': 2, 'fairway': 1, 'green': 2, 'tee': 2, 'rough': 1, 'camp_site': 0, 'greenfield': 0, 'downhill': 0, 'orchard': 0, 'allotments': 0, 'driving_range': 0}
for c, s, g, t in zip(LU['class'].to_pylist(), LU['surface'].to_pylist(), G, LU['source_tags'].to_pylist()):
    t = tag(t); s = t.get('surface') or s; sp = t.get('sport') or ''; A = g.area
    if g.geom_type in ('LineString', 'MultiLineString'):
        if c == 'track' and sp in ('running', 'athletics', 'running;athletics', 'cycling', 'bmx'): line(SURF.get(s, 'gumi' if sp != 'bmx' else 'murva'), g, num(t.get('width'), None) or (6 if g.length > 250 else 2.2), 4)
        continue
    if g.geom_type not in ('Polygon', 'MultiPolygon'): continue
    if c in GREEN: poly('gyep', g, GREEN[c])
    elif c == 'flowerbed': poly('virag', g, 7)
    elif c == 'bunker': poly('homok', g, 4)
    elif c in ('construction', 'brownfield', 'quarry', 'landfill'): poly('murva', g, 0)
    elif c == 'playground': poly(SURF.get(s, 'murva'), g, 4); extra('jatszoter', g)
    elif c in ('pedestrian', 'plaza', 'schoolyard'): poly(SURF.get(s, 'lapko'), g, 3)
    elif c == 'track': poly(SURF.get(s, 'gumi' if sp in ('running', 'athletics') else 'murva'), g, 3)
    elif c == 'pitch':
        k = 'tenisz' if 'tennis' in sp and 'table' not in sp else 'pingpong' if 'table_tennis' in sp else 'kosar' if sp.startswith(('basketball', 'streetball')) else 'roplabda' if 'volleyball' in sp else 'foci' if sp.startswith(('soccer', 'futsal')) else 'kezi' if sp.startswith(('handball', 'multi')) else 'gorpark' if sp in ('skateboard', 'bmx') else 'fitnesz' if sp in ('fitness', 'gymnastics', 'calisthenics') else None
        m = SURF.get(s) or {'tenisz': 'gumi', 'foci': 'gyep' if A > 1300 else 'palya', 'kosar': 'palya', 'kezi': 'palya', 'roplabda': 'homok' if 'beach' in sp else 'palya', 'pingpong': 'lapko', 'gorpark': 'aszfalt', 'fitnesz': 'gumi'}.get(k, 'murva' if sp == 'equestrian' else 'gyep' if A > 900 else 'aszfalt'); poly(m, g, 5)
        if k: extra(k, g)
LN = pq.read_table(D + '/land.parquet', columns=['class', 'geometry'])
for c, g in zip(LN['class'].to_pylist(), world(LN['geometry'])):
    if g.geom_type not in ('Polygon', 'MultiPolygon'): continue
    if c in ('grassland', 'grass', 'fell', 'heath', 'scrub', 'shrubbery'): poly('gyep', g, 0)
    elif c in ('sand', 'beach'): poly('homok', g, 3)
    elif c in ('bare_rock', 'scree', 'shingle'): poly('murva', g, 2)
WT = pq.read_table(D + '/water.parquet', columns=['class', 'geometry'])
for c, g in zip(WT['class'].to_pylist(), world(WT['geometry'])):
    if g.geom_type in ('Polygon', 'MultiPolygon') and c in ('swimming_pool', 'pond', 'reflecting_pool', 'basin', 'reservoir', 'wastewater', 'lake', 'water') and g.area < 9000: poly('viz', g, 8)
    elif c == 'stream' and g.geom_type == 'LineString': line('viz', g, 1.8, 2)
log('területek', len(I_))
KI = pq.read_table(D + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry']); K = KI['class'].to_pylist(); KG = world(KI['geometry']); KT = [tag(v) for v in KI['source_tags'].to_pylist()]; lots, spaces = [], []
for c, g, t in zip(K, KG, KT):
    if t.get('indoor') == 'yes' or str(t.get('layer', '0'))[:1] == '-' or str(t.get('level', '0'))[:1] == '-': continue
    s = t.get('surface'); P = g.geom_type in ('Polygon', 'MultiPolygon')
    if c == 'runway' and s != 'grass': line('aszfalt', g, 25.5, 5); [line('aszfalt', shapely.offset_curve(g, o), 25.5, 5) for o in (-18, 18)]
    elif c == 'taxiway' and s != 'grass' and not P: line('aszfalt', g, 23, 5)
    elif c in ('apron', 'helipad') and P and s != 'grass': poly('aszfalt', g, 4)
    elif c == 'parking' and P and t.get('parking', 'surface') in ('surface', 'street_side', 'lane', 'layby'): poly(SURF.get(s, 'aszfalt'), g, 4); lots.append((g, t))
    elif c == 'parking_space' and P: poly(SURF.get(s, 'aszfalt'), g, 5); spaces.append(g)
    elif c == 'platform' and P: poly('lapko', g, 5)
# ── gyalog-, kerékpár- és szervizutak
SG = pq.read_table(D + '/seg.parquet', columns=['subtype', 'class', 'subclass', 'road_surface', 'road_flags', 'width_rules', 'geometry']); S = world(SG['geometry']); sc, sb = SG['class'].to_pylist(), SG['subclass'].to_pylist()
MOT = {'residential', 'living_street', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'}; MR = [g for g, c in zip(S, sc) if c in MOT]; TM = shapely.STRtree(MR); WID = dict(footway=2.2, path=1.3, track=2.8, cycleway=2.3, pedestrian=5, steps=2.4, service=4.2, unknown=4, bridleway=1.6); aisles, serv = [], []; near = np.array([shapely.distance(shapely.line_interpolate_point(g, .5, normalized=True), MR[TM.nearest(shapely.line_interpolate_point(g, .5, normalized=True))]) if b == 'sidewalk' else 99 for g, b in zip(S, sb)])
for n, (sub, c, b, g) in enumerate(zip(SG['subtype'].to_pylist(), sc, sb, S)):
    if sub != 'road' or c not in WID or b in ('crosswalk', 'cycle_crossing') or near[n] < 9: continue
    fl = {v for q in SG['road_flags'][n].as_py() or [] for v in q['values']}
    if fl & {'is_tunnel', 'is_indoor', 'is_bridge', 'is_under_construction'}: continue
    wr = SG['width_rules'][n].as_py(); w = (wr[0]['value'] if wr else 0) or {'driveway': 3.2, 'parking_aisle': 5.6, 'alley': 3}.get(b, WID[c]); s = SG['road_surface'][n].as_py(); s = s[0]['value'] if s else None
    m = SURF.get(s) or dict(footway='aszfalt', path='murva', track='murva', cycleway='aszfalt', pedestrian='lapko', steps='lapko', service='aszfalt', unknown='aszfalt', bridleway='murva')[c]; line(m, g, min(w, 12), 6)
    if c == 'steps': I_.append((9, 15, max(10, min(80, round(w * 10))), g))
    if c == 'service': serv.append(g); aisles += [g] if b == 'parking_aisle' else []
log('utakkal', len(I_))
# ── parkolóhelyek: a felvettek, a többi parkolóban az állások közötti utak mentén vagy a hosszabbik szélen
SPT = shapely.STRtree(spaces); TA, TS = shapely.STRtree(aisles), shapely.STRtree(serv); H = shapely.STRtree(world(pq.read_table(D + '/haz.parquet', columns=['geometry'])['geometry'])); cap = 0
for g in spaces:
    if 7 < g.area < 26: extra('hely', g)
def spot(x, z, a, area, used, block):
    dx, dz = math.sin(a), math.cos(a); c = [(x + dx * u - dz * v, z + dz * u + dx * v) for u, v in ((2.3, 1.1), (2.3, -1.1), (-2.3, -1.1), (-2.3, 1.1))]; q = shapely.Polygon(c)
    if not area.contains(q) or block.intersects(q) or any((x - u[0]) ** 2 + (z - u[1]) ** 2 < 5.2 or q.intersects(u[2]) for u in used): return
    used.append((x, z, q)); E_.append((XI['hely'], x, z, a, 2.5, 1.25))
for g, t in lots:
    if g.area < 25 or len(SPT.query(g, predicate='intersects')) > 2: continue
    used = []; ar = g.buffer(.35); ways = [serv[i] for i in TS.query(g, predicate='intersects')]; hz = H.query(g, predicate='intersects'); block = shapely.union_all([w.buffer(2.1) for w in ways] + [H.geometries[i] for i in hz]) if len(ways) or len(hz) else shapely.Point(1e7, 1e7); shapely.prepare(ar); shapely.prepare(block); o = t.get('orientation')
    side = t.get('parking') in ('street_side', 'lane', 'layby'); r = obb(g)
    if ways and not side:
        for w in ways:
            w = shapely.intersection(w, g)
            for l in (w.geoms if hasattr(w, 'geoms') else [w]):
                if l.geom_type != 'LineString' or l.length < 5: continue
                for k in range(int(l.length / 2.55)):
                    s = 1.3 + k * 2.55; p, q = l.interpolate(max(0, s - .5)), l.interpolate(s + .5); m = l.interpolate(s); a = math.atan2(q.x - p.x, q.y - p.y)
                    for sd in (-1, 1): b = a + sd * math.pi / 2; spot(m.x + math.sin(b) * 5.2, m.y + math.cos(b) * 5.2, b, ar, used, block)
    if len(used) < 2 and r:
        x, z, a, hl, hw = r; par = o == 'parallel' or hw < 1.9; st = 5.8 if par else 2.55
        rowsv = [0] if hw < 4.6 else [-(hw - 2.6), hw - 2.6] if hw < 9.5 else [v for k in range(int((hw * 2) // 16) + 1) for v in (-hw + 2.6 + k * 16, -hw + 13.4 + k * 16) if v < hw - 2]
        for v in rowsv:
            for k in range(int(hl * 2 / st)):
                u = -hl + st / 2 + k * st; spot(x + math.sin(a) * u - math.cos(a) * v, z + math.cos(a) * u + math.sin(a) * v, a if par else a + math.pi / 2, ar, used, block)
    cap += len(used)
log('parkolóhely', sum(e[0] == XI['hely'] for e in E_), 'ebből számított', cap, 'pályák, játszóterek', len(E_))
# ── csempékre vágás
GG = np.array([q[3] for q in I_], dtype=object); GG = shapely.make_valid(shapely.set_precision(shapely.simplify(GG, .25), 0)); TR = shapely.STRtree(GG); META = [(q[0], q[1], q[2]) for q in I_]; AREA = shapely.area(GG)
def zz(v):
    o = bytearray()
    for q in v:
        q = q * 2 if q >= 0 else -q * 2 - 1
        while q > 127: o.append(q & 127 | 128); q >>= 7
        o.append(q)
    return bytes(o)
split = lambda v: (lambda b: (b & 255).astype(np.uint8).tobytes() + (b >> 8).astype(np.uint8).tobytes())(np.asarray(v, int).astype(np.uint16))
EA = np.array(E_, float); ei, ej = ((EA[:, 1] - W['minX']) // TILE).astype(int), ((EA[:, 2] - W['minZ']) // TILE).astype(int); ED = C.defaultdict(list)
for n in range(len(EA)): ED[ei[n], ej[n]].append(n)
NOTE = '// Előállította: tools/budapest. Adatok: © OpenStreetMap közreműködők (ODbL), Overture Maps Foundation.\n'
def chunk(ab):
    a, b = ab; gn, gk, gw, gr, gv, gx, gz, en, ek, ex, ez, ea, el, ew = [[] for _ in range(14)]
    for tj in range(CH):
        for ti in range(CH):
            i, j = a * CH + ti, b * CH + tj; X, Z = W['minX'] + i * TILE, W['minZ'] + j * TILE; q = TR.query(shapely.box(X - 3, Z - 3, X + TILE + 3, Z + TILE + 3), predicate='intersects'); q = sorted(q.tolist(), key=lambda k: (META[k][0], -AREA[k], k)); n0 = 0
            if len(q):
                CL = shapely.clip_by_rect(GG[q], X - 6, Z - 6, X + TILE + 6, Z + TILE + 6)
                for k, g in zip(q, CL):
                    for p in shapely.get_parts(g):
                        w = META[k][2]
                        if w and p.geom_type == 'LineString': R = [shapely.get_coordinates(p)]
                        elif not w and p.geom_type == 'Polygon' and p.area > 1: R = [shapely.get_coordinates(r)[:-1] for r in [p.exterior, *p.interiors] if shapely.Polygon(r).area > 1]
                        else: continue
                        R = [np.round((r - [X, Z]) * 5).astype(int) for r in R]; R = [r[np.r_[True, np.any(np.diff(r, axis=0) != 0, axis=1)]] for r in R]
                        if len(R[0]) < (2 if w else 3): continue
                        n0 += 1; gk.append(META[k][1]); gw.append(w); gr.append(min(255, len(R))); px = pz = 0
                        for r in R[:255]:
                            gv.append(len(r))
                            for x, z in r.tolist(): gx.append(x - px); gz.append(z - pz); px, pz = x, z
            gn.append(n0); L = ED.get((i, j), []); en.append(len(L))
            for n in L: e = EA[n]; ek.append(int(e[0])); ex.append(round((e[1] - X) * 10)); ez.append(round((e[2] - Z) * 10)); ea.append(round((e[3] % math.pi) / math.pi * 256) % 256); el.append(min(255, round(e[4] * (10 if e[0] == XI['hely'] else 2)))); ew.append(min(255, round(e[5] * (10 if e[0] == XI['hely'] else 2))))
    if not gk and not ek: return None
    parts = dict(gn=split(gn), gk=bytes(gk), gw=bytes(gw), gr=bytes(gr), gv=zz(gv), gx=zz(gx), gz=zz(gz), en=split(en), ek=bytes(ek), ex=split(ex), ez=split(ez), ea=bytes(ea), el=bytes(el), ew=bytes(ew)); raw = b''; meta = dict(i=a * CH, j=b * CH, parts={})
    for n, v in parts.items(): meta['parts'][n] = [len(raw), len(v)]; raw += v
    s = f"{NOTE}export const meta = {json.dumps(meta, separators=(',', ':'))};\nexport const data = '{base64.b64encode(zlib.compress(raw, 9)).decode()}';\n"; open(f'{OUT}/{a}_{b}.js', 'w').write(s); return f'{a}_{b}', len(s)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); [os.remove(f'{OUT}/{f}') for f in os.listdir(OUT)]; nx, nz = math.ceil((W['maxX'] - W['minX']) / TILE / CH), math.ceil((W['maxZ'] - W['minZ']) / TILE / CH)
    import multiprocessing as mp
    with cf.ProcessPoolExecutor(4, mp_context=mp.get_context('fork')) as ex: r = [q for q in ex.map(chunk, [(a, b) for a in range(nx) for b in range(nz)]) if q]
    open(f'{OUT}/lista.js', 'w').write(f'{NOTE}export const CHUNK = {CH}, FILES = new Set({json.dumps([q[0] for q in r])});\n'); log(len(r), 'adatfájl', sum(q[1] for q in r) // 1024, 'kB, legnagyobb', max(q[1] for q in r) // 1024, 'kB')
