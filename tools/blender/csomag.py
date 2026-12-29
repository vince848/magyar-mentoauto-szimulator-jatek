"""A Blenderben készült növényzet becsomagolása a játékba. Használat: python csomag.py FAMAPPA GYEP.npz JÁTÉKMAPPA [NYILASMAPPA]
→ img/noveny.jpg (felül szín, alul átlátszóság), img/noveny-n.jpg (normálok), img/fakep.jpg, img/fakep-n.jpg, img/gyep.jpg, img/gyep-n.jpg, img/epulet*, data/novenyek.js"""
import base64
import os
import sys
import numpy as np
from PIL import Image

fa, gyep, ki = sys.argv[1:4]
for n in ('noveny', 'fakep'):
    p = f'{fa}/{n}-szin.png'
    if not os.path.exists(p):
        continue
    a = np.asarray(Image.open(p)).copy()
    q = a[..., :3].astype(float)
    sarga = np.clip((q[..., 0] / np.maximum(q[..., 1], 1) - 0.86) / 0.1, 0, 1) * (q[..., 1] > q[..., 2] * 1.45)
    if n == 'noveny':  # nyáron alig van sárga levél: a túl sokat zöldre fogjuk (a kérget és a füvet nem)
        sarga[512:1024, 1536:] = 0
        sarga[1024:] = 0
    q[..., 0] *= 1 - 0.32 * sarga
    q[..., 1] *= 1 - 0.1 * sarga
    a[..., :3] = q.astype(np.uint8)
    Image.fromarray(np.vstack([a[..., :3], np.repeat(a[..., 3:], 3, 2)])).save(f'{ki}/img/{n}.jpg', quality=86, subsampling=2)
    Image.open(f'{fa}/{n}-normal.png').resize((1024, 1024), Image.BOX).save(f'{ki}/img/{n}-n.jpg', quality=88, subsampling=0)
if os.path.exists(gyep):
    q = np.load(gyep)
    c = np.clip(q['c'] * (0.35 + 0.65 * q['ao'].reshape(*q['c'].shape[:2], 1)), 0, 1)
    kozep = c.mean((0, 1))
    print('gyep átlaga (js/world/materials.js GYEP):', kozep.round(4))
    c = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    Image.fromarray((c * 255 + 0.5).astype('uint8')).save(f'{ki}/img/gyep.jpg', quality=84, subsampling=0)
    Image.fromarray((q['n'] * 127.5 + 128).clip(0, 255).astype('uint8')).save(f'{ki}/img/gyep-n.jpg', quality=82, subsampling=0)
ny = sys.argv[4] if len(sys.argv) > 4 else ''
if ny:  # nyílászárók (4 réteg, rétegenként 2×2) és tetőfedések (4 réteg): 4×2 mező, mezőnként 1024 képpont
    from nyilas import CELLAK
    L = 1024
    K, A, N = np.zeros((2 * L, 4 * L, 3), np.uint8), np.full((L, 4 * L), 255, np.uint8), np.zeros((2 * L, 4 * L, 3), np.uint8)
    s8 = lambda c: (np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - 0.055) * 255 + 0.5).clip(0, 255).astype(np.uint8)
    kis = lambda a: np.asarray(Image.fromarray(a).resize((L // 2, L // 2), Image.LANCZOS))
    for i, n in enumerate(CELLAK):
        q = np.load(f'{ny}/{n}.npz')
        x, y = i // 4 * L + i % 2 * L // 2, i % 4 // 2 * L // 2
        K[y:y + L // 2, x:x + L // 2] = kis(s8(q['c'])[..., :3])
        A[y:y + L // 2, x:x + L // 2] = kis((q['a'] * 255).astype(np.uint8))
        N[y:y + L // 2, x:x + L // 2] = kis((q['n'] * 127.5 + 128).clip(0, 255).astype(np.uint8))
    for i, n in enumerate(('hod', 'hullam', 'pala', 'hullam')):
        q = np.load(f'{ny}/{n}.npz')
        c = q['c']
        if i == 3:  # szürke alap, amelyet a játék színez
            g = c.mean(2, keepdims=True)
            c = np.repeat(np.clip(g / g.mean() * 0.42, 0, 1), 3, 2)
        K[L:, i * L:(i + 1) * L] = s8(c)
        N[L:, i * L:(i + 1) * L] = (q['n'] * 127.5 + 128).clip(0, 255).astype(np.uint8)
    Image.fromarray(K).save(f'{ki}/img/epulet.jpg', quality=86, subsampling=0)
    Image.fromarray(A).save(f'{ki}/img/epulet-a.jpg', quality=93)
    Image.fromarray(N).resize((2 * L, L), Image.BOX).save(f'{ki}/img/epulet-n.jpg', quality=88, subsampling=0)
z = np.load(f'{fa}/fak.npz')
db = sum(1 for k in z.files if k[0] == 'P')
sor, fej, hely = [], [], 0
for i in range(db):
    P, N, U, K, C, F = (z[f'{k}{i}'] for k in 'PNUKCF')
    P, N = (np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1) for v in (P, N))  # a játékban y a felfelé
    lep = np.abs(P).max() / 32767
    b = b''.join([np.round(P / lep).astype('<i2').tobytes(), F.astype('<u2').tobytes(), np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9) * 127).astype('i1').tobytes(),
                  np.round(np.clip(U, 0, 1) * 255).astype('u1').tobytes(), K.astype('u1').tobytes(), np.round(np.clip(C / 1.5, 0, 1) * 255).astype('u1').tobytes()])
    b += b'\0' * (-len(b) % 4)
    fej.append(f'[{hely}, {len(P)}, {len(F)}, {lep:.9f}]')
    sor.append(b)
    hely += len(b)
open(f'{ki}/data/novenyek.js', 'w').write('// Fák Blenderben készült alakja (tools/blender/fak.py). Fajonként: kezdet, pontok, háromszögek, lépték;\n// az adat sorrendje: hely i16×3, index u16×3, normál i8×3, minta u8×2, mező u8, árnyalat u8×3.\n'
                                          f"export const FAK = [{', '.join(fej)}];\nexport const ADAT = '{base64.b64encode(b''.join(sor)).decode()}';\n")
for n in ('img/noveny.jpg', 'img/noveny-n.jpg', 'img/fakep.jpg', 'img/fakep-n.jpg', 'img/gyep.jpg', 'img/gyep-n.jpg', 'img/epulet.jpg', 'img/epulet-a.jpg', 'img/epulet-n.jpg', 'data/novenyek.js'):
    if os.path.exists(f'{ki}/{n}'):
        print(n, os.path.getsize(f'{ki}/{n}') // 1024, 'KB')
