"""Felületképek csomagolása: 4x4-es rács, img/felulet.jpg (szín × árnyékolás) és img/dombor.jpg (R,G: normál, B: érdesség).
Forrás: ambientCG, CC0. Használat: python3 csomagol.py <png-mappa> <img-mappa>"""
import sys, glob, os
import numpy as np
from PIL import Image

NEV = ['Asphalt022', 'Asphalt015', 'PavingStones038', 'PavingStones070', 'PavingStones015', 'Bricks008', 'Bricks075A', 'Bricks101',
       'RoofingTiles014B', 'RoofingTiles003', 'Plaster003', 'Concrete034', 'Gravel036S', 'Grass004', 'Ground103']
S = 512
be, ki = sys.argv[1], sys.argv[2]
szin, dom = Image.new('RGB', (4 * S, 4 * S), (128, 128, 128)), Image.new('RGB', (4 * S, 4 * S), (128, 128, 200))


def kep(n, k):
    f = glob.glob(f'{be}/{n}_*_{k}.png')
    return np.asarray(Image.open(f[0]).convert('RGB').resize((S, S), Image.LANCZOS)).astype(float) if f else None


for i, n in enumerate(NEV):
    x, y = i % 4 * S, i // 4 * S
    c, d, r, a = (kep(n, k) for k in ('Color', 'NormalGL', 'Roughness', 'AmbientOcclusion'))
    if a is not None:
        c = c * (0.35 + 0.65 * a / 255)
    szin.paste(Image.fromarray(c.clip(0, 255).astype('uint8')), (x, y))
    dom.paste(Image.fromarray(np.dstack([d[..., 0], d[..., 1], r[..., 0]]).astype('uint8')), (x, y))
    print(n, 'átlag', c.mean((0, 1)).round(), 'érdesség', r[..., 0].mean().round())
szin.save(f'{ki}/felulet.jpg', quality=84, optimize=True)
dom.save(f'{ki}/dombor.jpg', quality=84, subsampling=0, optimize=True)
