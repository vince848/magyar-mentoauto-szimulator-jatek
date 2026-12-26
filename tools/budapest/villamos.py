"""Villamosvágányok a valódi helyükön: vágánydarabok és a járatok útja.  python villamos.py ADATMAPPA  → ADATMAPPA/vagany.json (a magasságot villamos.mjs adja hozzá)"""
import sys, json, math, heapq, collections as C, numpy as np, pyarrow.parquet as pq, shapely
import shapely.ops
from shapely import STRtree
from shapely.geometry import LineString
from kozos import *
d = sys.argv[1]; R = [r for r in pq.read_table(d + '/seg.parquet', columns=['subtype', 'class', 'connectors', 'level_rules', 'geometry']).to_pylist() if r['subtype'] == 'rail' and r['class'] == 'tram']
E = []; pos = {}; W = WORLD
for r in R:
    q = np.column_stack(xz(*shapely.get_coordinates(shapely.from_wkb(r['geometry'])).T)); L = LineString(q); con = sorted((c['at'], c['connector_id']) for c in r['connectors']); lv = [(x['value'], x['between'] or [0, 1]) for x in r['level_rules'] or []]
    for (a, u), (b, v) in zip(con, con[1:]):
        if b - a < 1e-6: continue
        p = shapely.get_coordinates(shapely.ops.substring(L, a, b, normalized=True)) if hasattr(shapely, 'ops') else None; m = (a + b) / 2; l = next((x for x, (s, t) in lv if s <= m <= t), 0); pos[u], pos[v] = p[0], p[-1]; E.append([u, v, p, l])
E = [e for e in E if W['minX'] + 150 < e[2][:, 0].min() and e[2][:, 0].max() < W['maxX'] - 150 and W['minZ'] + 150 < e[2][:, 1].min() and e[2][:, 1].max() < W['maxZ'] - 150]
def chain(E):
    I = C.defaultdict(list); [I[k].append(i) for i, e in enumerate(E) for k in (e[0], e[1])]; dead = set()
    for n, l in I.items():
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
for u, v, p, l in E:
    L = LineString(p); n = max(1, math.ceil(L.length / 5)); q = shapely.get_coordinates(shapely.line_interpolate_point(L, np.linspace(0, 1, n + 1), normalized=True))
    for _ in range(2): q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25
    out.append(dict(u=u, v=v, p=q, l=l, len=float(np.hypot(*np.diff(q, axis=0).T).sum())))
# irány: a jobb oldali vágányon jár (a szembejövő a bal oldalon)
G = [LineString(e['p']) for e in out]; T = STRtree(G); cost = []
for i, e in enumerate(out):
    c = [0, 0]; P = e['p']; m = 0
    for k in range(0, len(P) - 1, max(1, len(P) // 24)):
        t = P[k + 1] - P[k]; t = t / (np.hypot(*t) or 1); m += 1
        for s in (1, -1):  # s=1: jobbra
            o = P[k] + np.array([-t[1], t[0]]) * s * 3.4; j = [x for x in T.query(shapely.Point(o), predicate='dwithin', distance=1.6) if x != i]
            c[0 if s == 1 else 1] += bool(j)
    r, b = c[0] / m, c[1] / m; cost.append((1 + 12 * max(0, r - b), 1 + 12 * max(0, b - r)))  # előre / hátra menet
S = C.defaultdict(list)
for i, e in enumerate(out): S[e['u']].append((i, 1)); S[e['v']].append((i, -1))
end = lambda i, s: out[i]['v' if s == 1 else 'u']; head = lambda i, s, last: (lambda P: (lambda t: t / (np.hypot(*t) or 1))(P[-1] - P[-2] if last else P[1] - P[0]))(out[i]['p'][::s])
def route(Q):
    """A megadott pontok közelében sorban elhaladó legolcsóbb út a vágányokon; megfordulni csak hurokvágányon lehet."""
    near = []
    for q in Q:
        a = [float(np.hypot(*(e['p'] - q).T).min()) for e in out]; m = min(a); near.append({i for i, x in enumerate(a) if x < max(m + 10, 130)})
    D = {}; P = {}; H = []
    def put(i, s, k):
        while k < len(Q) and i in near[k]: k += 1
        return k
    for i in near[0]:
        for s in (1, -1): k = put(i, s, 0); D[i, s, k] = w = out[i]['len'] * cost[i][0 if s == 1 else 1]; heapq.heappush(H, (w, i, s, k))
    while H:
        w, i, s, k = heapq.heappop(H)
        if w > D[i, s, k]: continue
        if k == len(Q):
            L = [(i, s, k)]
            while L[0] in P: L.insert(0, P[L[0]])
            return [x[:2] for x in L]
        h = head(i, s, True)
        for j, t in S[end(i, s)]:
            if j == i or h @ head(j, t, False) < .75: continue
            c = w + out[j]['len'] * cost[j][0 if t == 1 else 1]; q = (j, t, put(j, t, k))
            if c < D.get(q, 1e18): D[q] = c; P[q] = (i, s, k); heapq.heappush(H, (c, *q))
ll = lambda la, lo: (float(la), float(lo)) if abs(la) > 90 or abs(lo) > 90 else tuple(float(v) for v in xz(lo, la))
LINES = [('4-6', 9, [(47.5075, 19.0245), (47.5128, 19.0478), (47.5100, 19.0560), (47.4966, 19.0702), (47.4797, 19.0665), (47.4773, 19.0470)]),  # (szélesség, hosszúság) vagy játékbeli méter
    ('1', 9, [(-1285, -5457), (1242, -3919), (4737, 382), (3070, 3339), (382, 3306), (-1769, 4091)]), ('2', 5, [(47.5134, 19.0480), (47.4960, 19.0480), (2199, 3554)]), ('47', 5, [(47.4978, 19.0545), (47.4893, 19.0610), (47.4838, 19.0530), (47.4773, 19.0470), (47.4560, 19.0370)]),
    ('19', 6, [(-1285, -5457), (-608, -1876), (-446, 81), (543, 1780), (81, 2511), (-1833, 3801)]), ('61', 6, [(47.5420, 18.9640), (47.5075, 19.0245), (47.4870, 19.0220), (47.4773, 19.0470)]), ('3', 5, [(47.5400, 19.1290), (47.5150, 19.1330), (47.4920, 19.1360)]),
    ('14', 5, [(1263, -1801), (3050, -4400), (3500, -5747)]), ('50', 4, [(47.4620, 19.1490), (47.4400, 19.1830)]), ('17', 4, [(47.5075, 19.0245), (47.5190, 19.0380), (47.5410, 19.0290)]), ('28', 5, [(1995, 575), (3231, 919), (5543, 1941), (7102, 1070)])]
res = []
for no, cnt, P in LINES:
    o = []
    for Q in (P, P[::-1]):
        path = route([ll(*q) for q in Q]) or []; gap = sum(end(*x) != out[y[0]]['u' if y[1] == 1 else 'v'] for x, y in zip(path, path[1:])); o.append(path); print(no, 'darab', len(path), 'hossz', round(sum(out[i]['len'] for i, _ in path)), 'm, szakadás', gap)
    res.append(dict(no=no, count=cnt, ut=[[[i, s] for i, s in p] for p in o]))
stops = [ll(0, 0)][:0]
for r in pq.read_table(d + '/koz/infrastructure.parquet', columns=['class', 'source_tags', 'geometry']).to_pylist():
    t = dict(r['source_tags'] or [])
    if t.get('railway') == 'tram_stop' or r['class'] == 'platform' and t.get('tram') == 'yes': c = shapely.from_wkb(r['geometry']).centroid; stops.append([round(float(v), 1) for v in xz(c.x, c.y)])
print('vágánydarab', len(out), 'km', round(sum(e['len'] for e in out) / 1000), 'megálló', len(stops))
json.dump(dict(vagany=[dict(l=e['l'], p=[[round(float(v), 2) for v in q] for q in e['p']]) for e in out], jarat=res, megallo=stops), open(d + '/vagany.json', 'w'))
