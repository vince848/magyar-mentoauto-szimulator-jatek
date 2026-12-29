"""Valódi fák: a Meta/WRI 1 m-es fakorona-magasságtérképéből (CC BY 4.0) a koronák csúcsai.
python fak.py ADATMAPPA [folyamat]   → ADATMAPPA/chmfak.npz: x, z (m), h (m), r (koronasugár, m); az OSM fáival targyak.py egyesíti"""
import os, sys, math, time, urllib.request, concurrent.futures as cf, numpy as np
from kozos import WORLD, xz, lonlat
R = 6378137.0; BASE = 'https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/tge-labs/meta-chm-v2/chm/'
def mx(lon): return np.radians(lon) * R
def my(lat): return np.log(np.tan(math.pi / 4 + np.radians(lat) / 2)) * R
def quads(z=10):
    n = 2 ** z; lo = lonlat(np.array([WORLD['minX'], WORLD['maxX']]), np.array([WORLD['minZ'], WORLD['maxZ']])); o = {}
    f = lambda v: int((v / (math.pi * R) + 1) / 2 * n); X = [f(mx(v)) for v in lo[0]]; Y = [n - 1 - f(my(v)) for v in lo[1]]
    for x in range(X[0], X[1] + 1):
        for y in range(min(Y), max(Y) + 1): o[(x, y)] = ''.join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(z - 1, -1, -1))
    return o
def fetch(d):
    os.makedirs(d, exist_ok=True)
    for q in quads().values():
        if not os.path.exists(f'{d}/{q}.tif'): urllib.request.urlretrieve(BASE + q + '.tif', f'{d}/{q}.tif')
PX = 1.194328566955889; ORG = math.pi * R
_c = {}
def window(d, x0, y0, w, h):
    """Kivágás a teljes, egybefüggő Mercator-rácsból (oszlop, sor a világ bal felső sarkától)."""
    import tifffile
    out = np.zeros((h, w), np.uint8); Q = quads(); N = 32768
    for (qx, qy), q in Q.items():
        a, b = qx * N, qy * N; u0, u1, v0, v1 = max(x0, a), min(x0 + w, a + N), max(y0, b), min(y0 + h, b + N)
        if u0 >= u1 or v0 >= v1: continue
        if q not in _c: _c[q] = tifffile.TiffFile(f'{d}/{q}.tif')
        p = _c[q].pages[0]; f = _c[q].filehandle; T = 512
        for tj in range((v0 - b) // T, (v1 - b - 1) // T + 1):
            for ti in range((u0 - a) // T, (u1 - a - 1) // T + 1):
                k = tj * (N // T) + ti; n = p.databytecounts[k]
                if not n: continue
                f.seek(p.dataoffsets[k]); B = p.decode(f.read(n), k)[0]
                if B is None: continue
                B = B.reshape(T, T); gx, gy = a + ti * T, b + tj * T; i0, i1, j0, j1 = max(u0, gx), min(u1, gx + T), max(v0, gy), min(v1, gy + T); out[j0 - y0:j1 - y0, i0 - x0:i1 - x0] = B[j0 - gy:j1 - gy, i0 - gx:i1 - gx]
    return out
def block(a):
    from scipy import ndimage as nd
    d, X0, Z0, S = a; M = 24; lon, lat = lonlat(np.array([X0 - M, X0 + S + M]), np.array([Z0 - M, Z0 + S + M]))
    c0, c1 = [int((mx(v) + ORG) / PX) for v in lon]; r0, r1 = [int((ORG - my(v)) / PX) for v in lat]; A = window(d, c0, r0, c1 - c0, r1 - r0)
    A = np.where(A > 45, 0, A).astype(np.float32); g = nd.gaussian_filter(A, 1.3) + A * 0.02; k = 7; pk = (g == nd.maximum_filter(g, size=k)) & (A >= 3); j, i = np.nonzero(pk); H = A[j, i]
    mxs = (c0 + i + .5) * PX - ORG; mys = ORG - (r0 + j + .5) * PX; lon = np.degrees(mxs / R); lat = np.degrees(2 * np.arctan(np.exp(mys / R)) - math.pi / 2); x, z = xz(lon, lat)
    # nagy fák körül ritkítás: a magasabb koronacsúcs elnyomja a közelében lévő alacsonyabbat
    from scipy.spatial import cKDTree
    o = np.argsort(-H); x, z, H = x[o], z[o], H[o]; keep = np.ones(len(x), bool); rad = np.clip(1.7 + H * 0.2, 2.6, 6.5)
    if len(x):
        T = cKDTree(np.c_[x, z])
        for n, nb in enumerate(T.query_ball_point(np.c_[x, z], rad)):
            if keep[n]:
                for m in nb:
                    if m > n: keep[m] = False
    # koronasugár: a legközelebbi megmaradt szomszéd és a foltméret adja
    x, z, H = x[keep], z[keep], H[keep]; frac = nd.uniform_filter((A >= 2.5).astype(np.float32), 9)[j[o][keep], i[o][keep]]
    nn = cKDTree(np.c_[x, z]).query(np.c_[x, z], k=2)[0][:, 1] if len(x) > 1 else np.full(len(x), 9.); r = np.clip(np.minimum(nn * 0.62, 1.2 + H * 0.26) * (0.55 + 0.5 * frac), 1.1, 7.5)
    m = (x >= X0) & (x < X0 + S) & (z >= Z0) & (z < Z0 + S); return np.c_[x, z, H, r][m].astype(np.float32)
if __name__ == '__main__':
    D = sys.argv[1]; t = time.time(); fetch(D + '/chm'); S = 1280; J = [(D + '/chm', x, z, S) for x in range(WORLD['minX'], WORLD['maxX'], S) for z in range(WORLD['minZ'], WORLD['maxZ'], S)]
    with cf.ProcessPoolExecutor(int(sys.argv[2]) if len(sys.argv) > 2 else 4) as ex: P = np.concatenate(list(ex.map(block, J, chunksize=4)))
    np.savez_compressed(D + '/chmfak.npz', p=P); print(len(P), 'korona', f'{time.time() - t:.0f} s')
