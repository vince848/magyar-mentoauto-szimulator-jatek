"""Nyílt térképadatok letöltése (Overture Maps, Terrain Tiles).  python letolt.py CÉLMAPPA
Kell hozzá: pip install pyarrow numpy shapely pillow"""
import os, sys, time, concurrent.futures as cf, urllib.request
from urllib.parse import urlparse
import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq
from kozos import BOX, DEMZ, dem_tiles

VERSION = '2026-12-16.0'
LAYERS = [('transportation', 'segment', 'seg'), ('base', 'water', 'water'), ('base', 'land_use', 'landuse'), ('base', 'land_cover', 'cover'), ('base', 'land', 'land'), ('divisions', 'division_area', 'div'), ('places', 'place', 'place')]

def s3():
    kw = {}
    if os.environ.get('HTTPS_PROXY'):
        u = urlparse(os.environ['HTTPS_PROXY']); kw['proxy_options'] = {'scheme': u.scheme, 'host': u.hostname, 'port': u.port}
    if os.environ.get('SSL_CERT_FILE'): kw['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    return fs.S3FileSystem(anonymous=True, region='us-west-2', **kw)

def layer(out, th, ty, name):
    p = f'{out}/{name}.parquet'
    if os.path.exists(p): return f'{name}: megvan'
    t = time.time(); x0, y0, x1, y1 = BOX; b = lambda k: pc.field('bbox', k)
    T = ds.dataset(f'overturemaps-us-west-2/release/{VERSION}/theme={th}/type={ty}/', filesystem=s3(), format='parquet').to_table(filter=(b('xmin') < x1) & (b('xmax') > x0) & (b('ymin') < y1) & (b('ymax') > y0))
    pq.write_table(T, p); return f'{name}: {T.num_rows} sor, {time.time() - t:.0f} s'

def tile(out, x, y):
    p = f'{out}/dem/{x}_{y}.png'
    if not os.path.exists(p):
        d = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{DEMZ}/{x}/{y}.png', timeout=30).read(); open(p, 'wb').write(d)

def buildings(out):
    """Épületek: csak befoglaló téglalap, magasság, szintszám."""
    p = f'{out}/epulet.parquet'
    if os.path.exists(p): return 'epulet: megvan'
    x0, y0, x1, y1 = BOX; b = lambda k: pc.field('bbox', k)
    T = ds.dataset(f'overturemaps-us-west-2/release/{VERSION}/theme=buildings/type=building/', filesystem=s3(), format='parquet').to_table(columns=['bbox', 'height', 'num_floors', 'subtype', 'class'], filter=(b('xmin') < x1) & (b('xmax') > x0) & (b('ymin') < y1) & (b('ymax') > y0))
    pq.write_table(T, p); return f'epulet: {T.num_rows}'

HAZ = ['id', 'geometry', 'height', 'min_height', 'num_floors', 'min_floor', 'subtype', 'class', 'names', 'roof_shape', 'roof_height', 'roof_color', 'roof_material', 'roof_direction', 'roof_orientation', 'facade_color', 'facade_material', 'has_parts', 'is_underground', 'building_id', 'level']
def houses(out, ty, name):
    """Épületek alaprajzzal, szintszámmal és tetőformával (hazak.py)."""
    p = f'{out}/{name}.parquet'
    if os.path.exists(p): return f'{name}: megvan'
    x0, y0, x1, y1 = BOX; b = lambda k: pc.field('bbox', k); S = ds.dataset(f'overturemaps-us-west-2/release/{VERSION}/theme=buildings/type={ty}/', filesystem=s3(), format='parquet')
    T = S.to_table(columns=[c for c in HAZ if c in S.schema.names], filter=(b('xmin') < x1) & (b('xmax') > x0) & (b('ymin') < y1) & (b('ymax') > y0)); pq.write_table(T, p); return f'{name}: {T.num_rows}'

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out + '/dem', exist_ok=True)
    with cf.ThreadPoolExecutor(6) as ex:
        T = [ex.submit(tile, out, x, y) for x, y in dem_tiles()]; J = [ex.submit(layer, out, *l) for l in LAYERS] + [ex.submit(buildings, out), ex.submit(houses, out, 'building', 'haz'), ex.submit(houses, out, 'building_part', 'hazresz')]
        for f in cf.as_completed(J): print(f.result(), flush=True)
        for f in T: f.result()
    print('domborzat:', len(T), 'csempe')
