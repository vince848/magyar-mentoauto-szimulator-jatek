"""3. lépés: önellenőrzés.  python ellenoriz.py ADATMAPPA"""
import sys, pickle, math, random, heapq, collections as C, numpy as np, shapely
from shapely import STRtree
from shapely.geometry import LineString
from szintek import SLOPE, CLEAR, log
D = pickle.load(open(sys.argv[1] + '/szint.pkl', 'rb')); E, pos, y = D['E'], D['pos'], D['y']; hiba = 0
def show(name, L, f, lim=0):
    global hiba; ok = len(L) <= lim; hiba += not ok; print(('  rendben ' if ok else '  HIBA    ') + f'{name}: {len(L)}' + ('  | ' + ' | '.join(f(x) for x in L[:5]) if L else ''))
at = lambda p: f'({p[0]:.0f},{p[1]:.0f})'
out = C.defaultdict(list); deg = C.Counter()
for e in E: out[e['u']].append((e['v'], e['len'])); deg[e['u']] += 1; deg[e['v']] += 1; e['ow'] or out[e['v']].append((e['u'], e['len']))
print('GRÁF'); b = lambda n: [k for k in ('x',)]
def dist(O, s, lim=1e9, tgt=None):
    q = {s: 0}; H = [(0, s)]; T = set(tgt or ())
    while H and (tgt is None or T):
        d, n = heapq.heappop(H)
        if d > q[n]: continue
        T.discard(n)
        for m, l in O[n]:
            if d + l < q.get(m, 1e18): q[m] = d + l; heapq.heappush(H, (d + l, m))
    return q
s = max(deg, key=deg.get); f = dist(out, s); R = C.defaultdict(list); [R[v].append((u, l)) for u in out for v, l in out[u]]; r = dist(R, s)
show('nem elérhető csomópont', [n for n in pos if n not in f or n not in r], lambda n: at(pos[n]))
show('nagyon rövid él (<8 m)', [e for e in E if e['len'] < 8], lambda e: at(e['P'][0]), 60)
show('túlzsúfolt csomópont (>6 ág)', [n for n in deg if deg[n] > 6], lambda n: at(pos[n]) + str(deg[n]), 5)
# lefedettség: a nyers főutak minden pontja legyen közel a játék hálózatához
T = STRtree([LineString(e['P']) for e in E]); lost = C.Counter(); tot = C.Counter(); bad = []
for p, c, link, ow, u, v, nm, lv in D['raw']:
    if link: continue
    L = LineString(p); n = max(1, int(L.length / 15)); q = shapely.line_interpolate_point(L, (np.arange(n) + .5) / n, normalized=True); i = T.query(q, predicate='dwithin', distance=26)[0]; h = len(np.unique(i)); tot[c] += L.length; lost[c] += L.length * (1 - h / n)
    if c >= 3 and h < n and L.length * (1 - h / n) > 40: bad.append((L.length * (1 - h / n), nm, p[len(p) // 2]))
print('LEFEDETTSÉG  ' + '  '.join(f'{k}: {100 - 100 * lost[k] / tot[k]:.1f}%' for k in sorted(tot))); show('hiányzó főút-darab', sorted(bad, key=lambda x: -x[0]), lambda b: f'{b[1]} {b[0]:.0f} m {at(b[2])}', 4)
# útvonalak: valódi és játékbeli hossz
raw = C.defaultdict(list)
for p, c, link, ow, u, v, nm, lv in D['raw']: l = float(np.hypot(*np.diff(p, axis=0).T).sum()); raw[u].append((v, l)); ow or raw[v].append((u, l))
random.seed(5); RP = D['rawpos']; kn = np.array(list(pos)); KP = np.array([pos[n] for n in kn]); rn = [n for n in raw if n in RP and np.hypot(*RP[n]) < 13000]; ratio = []; worst = []
for _ in range(14):
    a = random.choice(rn); B = random.sample(rn, 40); A2 = kn[np.argmin(np.hypot(*(KP - RP[a]).T))]; B2 = [kn[np.argmin(np.hypot(*(KP - RP[b]).T))] for b in B]; d1 = dist(raw, a, tgt=B); d2 = dist(out, A2, tgt=B2)
    for b, c in zip(B, B2):
        if b in d1 and d1[b] > 1500 and c in d2: ratio.append(d2[c] / d1[b]); worst.append((ratio[-1], RP[a], RP[b]))
ratio = np.array(ratio); worst.sort(key=lambda w: -w[0]); print(f'ÚTVONALAK  {len(ratio)} pár, hosszarány: közép {np.median(ratio):.3f}, 5% {np.percentile(ratio, 5):.3f}, 95% {np.percentile(ratio, 95):.3f}, legrosszabb {ratio.max():.2f}')
show('nagy kerülő (>25%)', [w for w in worst if w[0] > 1.25], lambda w: f'{w[0]:.2f} {at(w[1])}→{at(w[2])}', 6)
print('SZINTEK'); ids = D['ids']; cl = []
for a, b, p, m in D['over']:
    e, f = E[ids[a]], E[ids[b]]; h = [np.interp(np.argmin(np.hypot(*(w['P'] - p).T)), np.arange(w['n'] + 1), w['Y']) for w in (e, f)]; cl.append((h[0] - h[1], p, e['name'], f['name']))
show(f'kevés hely a felüljáró alatt (<5,2 m) a {len(cl)} keresztezésből', sorted([c for c in cl if c[0] < 5.2], key=lambda c: c[0]), lambda c: f'{c[0]:.1f} m {c[2]} / {c[3]} {at(c[1])}', 3)
gr = [(abs(np.diff(e['Y'])).max() / e['ds'], e) for e in E]; show('meredekebb 24%-nál', sorted([g for g in gr if g[0] > .24], key=lambda g: -g[0]), lambda g: f"{g[0]:.2f} {g[1]['name']} {at(g[1]['P'][0])}", 25)
show('főúton meredekebb 9%-nál', sorted([g for g in gr if g[0] > .09 and g[1]['k'] in ('avenue', 'tram', 'highway', 'half')], key=lambda g: -g[0]), lambda g: f"{g[0]:.2f} {g[1]['name']} {at(g[1]['P'][0])}", 6)
show('a tereptől nagyon eltérő út (>9 m, híd nélkül)', sorted([(float(np.abs(e['Y'] - e['g'])[e['fl'] == 0].max()), e) for e in E if (e['fl'] == 0).any() and np.abs(e['Y'] - e['g'])[e['fl'] == 0].max() > 9], key=lambda q: -q[0]), lambda q: f"{q[0]:.0f} m {q[1]['name']} {at(q[1]['P'][0])}", 10)
print('HIDAK')
for nm in ('Megyeri híd', 'Árpád híd', 'Margit híd', 'Széchenyi lánchíd', 'Erzsébet híd', 'Szabadság híd', 'Petőfi híd', 'Rákóczi híd', 'Deák Ferenc híd', 'Budavári alagút'):
    L = [e for e in E if e['name'] == nm or (nm == 'Megyeri híd' and 'Megyeri' in e['name'] and 1 in e['fl'])]; w = sum((e['fl'] == (2 if 'alag' in nm else 1)).sum() * e['ds'] for e in L); print(f"  {'rendben ' if w > 60 else 'HIBA    '}{nm}: {len(L)} él, {sum(e['len'] for e in L):.0f} m, ebből {'alagút' if 'alag' in nm else 'híd'} {w:.0f} m, osztály {sorted({e['k'] for e in L})}, csúcs {max([e['Y'].max() for e in L] or [0]):.1f}"); hiba += w <= 60
W = STRtree([LineString(e['P']) for e in E]); print('ÁTFEDÉS'); ov = []
for i, e in enumerate(E):
    if e['len'] < 30: continue
    m = e['P'][e['n'] // 4: max(e['n'] * 3 // 4, e['n'] // 4 + 1)]; ym = e['Y'][e['n'] // 4: max(e['n'] * 3 // 4, e['n'] // 4 + 1)]; q = shapely.points(m); a, b = W.query(q, predicate='dwithin', distance=22)
    for j in set(b.tolist()) - {i}:
        f = E[j]
        if j < i: continue
        t = a[b == j]; d = shapely.distance(W.geometries[j], q[t]); s = d < e['half'] + f['half']; s &= np.abs(ym[t] - np.interp(shapely.line_locate_point(W.geometries[j], q[t]) / f['ds'], np.arange(f['n'] + 1), f['Y'])) < 4
        if s.sum() * e['ds'] > 24: ov.append((float(s.sum() * e['ds']), e, f, m[t[s][0]]))
show('úttestek egymásba lógnak (>24 m)', sorted(ov, key=lambda o: -o[0]), lambda o: f"{o[0]:.0f} m {o[1]['name'] or o[1]['k']}/{o[2]['name'] or o[2]['k']} {at(o[3])}", 40)
print('ÖSSZESEN HIBÁS SZEMPONT:', hiba)
