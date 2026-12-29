"""Út–vasút keresztezések a felmérésből: melyik van felül.  python keresztezes.py ADATMAPPA  → ADATMAPPA/keresztezes.json  [x, z, r, irány x, irány z, név, osztály, vágány szintje, híd]; r: 1 az út van felül, -1 a vasút, 0 szintbeni"""
import sys, json, collections as C, numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
from shapely.geometry import LineString, box
from kozos import *
d = sys.argv[1]; W = WORLD; KERET = box(W['minX'] + 3, W['minZ'] + 3, W['maxX'] - 3, W['maxZ'] - 3)
S = [(LineString(e['p']), e['l'], e['h'], i) for i, e in enumerate(json.load(open(d + '/vasut.json'))['vagany'])]; T = STRtree([s[0] for s in S])
R = pq.read_table(d + '/seg.parquet', columns=['subtype', 'class', 'names', 'level_rules', 'road_flags', 'geometry'], filters=[('subtype', '=', 'road')]).to_pylist(); out = []; c = C.Counter()
GYALOG = {'footway', 'steps', 'path', 'cycleway', 'pedestrian', 'track', 'bridleway', 'corridor'}
at = lambda L, m, z: next((x for x, b in L if (b or [0, 1])[0] <= m <= (b or [0, 1])[1]), z)
for r in R:
    if r['class'] in GYALOG: continue
    g = shapely.from_wkb(r['geometry']); g = LineString(np.column_stack(xz(*shapely.get_coordinates(g).T)))
    if not g.intersects(KERET): continue
    lv = [(x['value'], x['between']) for x in r['level_rules'] or []]; fl = [(set(x['values']), x['between']) for x in r['road_flags'] or []]
    for j in T.query(g, predicate='intersects'):
        rail, l, h, i = S[j]
        for p in shapely.get_coordinates(shapely.intersection(g, rail)):
            m = g.project(shapely.Point(p), normalized=True); q = g.length and 2 / g.length; a, b = g.interpolate(max(0, m - q), normalized=True), g.interpolate(min(1, m + q), normalized=True); u = np.array([b.x - a.x, b.y - a.y]); u = u / (np.hypot(*u) or 1)
            F = set().union(*[f for f, (s, t) in [(f, b or [0, 1]) for f, b in fl] if s <= m <= t]) if fl else set(); rl = at(lv, m, 0); br = 'is_bridge' in F; tu = 'is_tunnel' in F
            a_, b_ = (rl or (1 if br else -1 if tu else 0)), (l or (1 if h else 0)); s = int(np.sign(a_ - b_)); c[s] += 1
            if s == 0 and (br or h): c['bizonytalan'] += 1; s = 1 if br and not h else -1 if h and not br else 0
            out.append([round(float(p[0]), 1), round(float(p[1]), 1), s, round(float(u[0]), 3), round(float(u[1]), 3), (r['names'] or {}).get('primary') or '', r['class'], i, int(br)])
print('út–vasút keresztezés', len(out), dict(c)); json.dump(out, open(d + '/keresztezes.json', 'w'))
