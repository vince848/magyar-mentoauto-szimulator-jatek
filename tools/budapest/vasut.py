"""MÁV- és HÉV-vágányok, peronok a valódi helyükön.  python vasut.py ADATMAPPA  → ADATMAPPA/vasut.json (a magasságot vasut.mjs adja hozzá)"""
import sys, json, math, collections as C, numpy as np, pyarrow.parquet as pq, shapely, shapely.ops
from shapely import STRtree
from shapely.geometry import LineString, box
from kozos import *
d = sys.argv[1]; W = WORLD; KERET = box(W['minX'] + 3, W['minZ'] + 3, W['maxX'] - 3, W['maxZ'] - 3)
FAJ = {'standard_gauge': 0, 'light_rail': 1, 'narrow_gauge': 2, 'subway': 3, 'unknown': 4}  # 4: használaton kívüli vágány
R = [r for r in pq.read_table(d + '/seg.parquet', columns=['subtype', 'class', 'connectors', 'level_rules', 'rail_flags', 'geometry'], filters=[('subtype', '=', 'rail')]).to_pylist() if r['class'] in FAJ]
E = []; c = C.Counter()
for r in R:
    q = np.column_stack(xz(*shapely.get_coordinates(shapely.from_wkb(r['geometry'])).T)); L = LineString(q)
    if not L.intersects(KERET): continue
    con = {round(x['at'], 9): x['connector_id'] for x in r['connectors']}; lv = [(x['value'], x['between'] or [0, 1]) for x in r['level_rules'] or []]; fl = [(set(x['values']), x['between'] or [0, 1]) for x in r['rail_flags'] or []]
    cut = sorted(set(con) | {round(v, 9) for _, b in lv + fl for v in b} | {0., 1.})
    for a, b in zip(cut, cut[1:]):
        if b - a < 1e-6: continue
        m = (a + b) / 2; F = set().union(*[f for f, (s, t) in fl if s <= m <= t]) if fl else set(); l = next((x for x, (s, t) in lv if s <= m <= t), 0); k = FAJ[r['class']]
        if F & {'is_abandoned', 'is_under_construction', 'is_razed'}: c['nincs meg'] += 1; continue
        if 'is_tunnel' in F: c['alagút'] += 1; continue
        if k == 4 and 'is_disused' not in F: continue
        if 'is_disused' in F: k = 4
        if l < 0 and 'is_bridge' not in F: l = -1
        hid = 'is_bridge' in F; p = shapely.ops.substring(L, a, b, normalized=True).intersection(KERET)
        for g in getattr(p, 'geoms', [p]):
            if g.geom_type != 'LineString' or g.length < .3: continue
            P = shapely.get_coordinates(g); key = lambda v: (round(float(v[0]), 1), round(float(v[1]), 1)); E.append([key(P[0]), key(P[-1]), P, (l, hid, k, 'is_passenger' in F or k == 1)])
def chain(E):
    I = C.defaultdict(list); [I[k].append(i) for i, e in enumerate(E) for k in (e[0], e[1])]; dead = set()
    for n, l in list(I.items()):
        l = [i for i in l if i not in dead]
        if len(l) != 2 or l[0] == l[1]: continue
        a, b = E[l[0]], E[l[1]]
        if a[3] != b[3]: continue
        if a[1] != n: a = [a[1], a[0], a[2][::-1], a[3]]
        if b[0] != n: b = [b[1], b[0], b[2][::-1], b[3]]
        if a[1] != n or b[0] != n or a[0] == b[1]: continue
        E[l[0]] = [a[0], b[1], np.vstack([a[2], b[2][1:]]), a[3]]; dead.add(l[1]); I[b[1]] = [l[0] if i == l[1] else i for i in I[b[1]]]; I[n] = []
    return [e for i, e in enumerate(E) if i not in dead]
E = chain(E); out = []
for u, v, p, (l, h, k, s) in E:
    L = LineString(p); n = max(1, math.ceil(L.length / 10)); q = shapely.get_coordinates(shapely.line_interpolate_point(L, np.linspace(0, 1, n + 1), normalized=True))
    if n > 3: q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25
    out.append(dict(l=l, h=int(h), k=k, s=int(s), p=np.round(q, 2).tolist())); c[k] += L.length / 1000
# peronok: a vonalas adatból 3,4 m széles sáv, a vágányoktól szabadon hagyott űrszelvénnyel
TR = [LineString(e['p']) for e in out]; T = STRtree(TR); per = []
for r in pq.read_table(d + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry'], filters=[('class', '=', 'platform')]).to_pylist():
    t = dict(r['source_tags'] or [])
    if t.get('tram') == 'yes' or t.get('bus') == 'yes' or t.get('subway') == 'yes' or t.get('location') == 'underground' or not (t.get('train') == 'yes' or t.get('light_rail') == 'yes' or t.get('railway') == 'platform'): continue
    g = shapely.from_wkb(r['geometry']); g = shapely.transform(g, lambda q: np.column_stack(xz(*q.T)))
    if g.geom_type == 'Point' or not g.within(KERET): continue
    near = T.query(g, predicate='dwithin', distance=9)
    if not len(near): continue
    if g.geom_type == 'LineString': g = g.buffer(1.7, cap_style='flat', join_style='mitre')
    g = g.difference(shapely.union_all([TR[i].buffer(1.62) for i in near])).simplify(.08)
    for q in getattr(g, 'geoms', [g]):
        if q.geom_type == 'Polygon' and q.area > 12: per.append(dict(r=[np.round(shapely.get_coordinates(x)[:-1], 2).tolist() for x in (q.exterior, *q.interiors)], v=[int(near[0]), 1], hev=int(all(out[i]['k'] == 1 for i in near))))
print('vágánydarab', len(out), dict(c), 'peron', len(per)); json.dump(dict(vagany=out, peron=per), open(d + '/vasut.json', 'w'))
