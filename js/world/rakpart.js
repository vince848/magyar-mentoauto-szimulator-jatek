// Városi folyópart: kőburkolatú, lejtős partfal fedkővel és a mögötte futó kövezett sávval.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { TILE } from '../config.js';

const EDGE = -1, STEP = 10, WALL = rgb(0xb3a894), CAP = rgb(0xd2cabb), PAVE = rgb(0xb9b2a6);

/** A partvonal egy pontjának adatai: befelé mutató irány, a sáv szélessége és a tető magassága. */
function point(world, x, z) {
  const { geo, net } = world, g = geo.shoreDir(x, z); if (!g || !(geo.quay(x + g[0] * 6, z + g[1] * 6))) return null;
  const y = geo.deckTop(x, z), near = (d) => { const q = net.nearest(x + g[0] * d, z + g[1] * d, 16, y); return q && !q.flag && Math.abs(q.y - y) < 3 && Math.abs(q.lat) < q.e.spec.half + q.e.spec.walk + 0.15; };
  if (y === null || y < 2.2) return null;
  if (near(0.4)) { let s = 0; while (s < 9 && near(0.4 - s)) s += 0.4; const q = net.nearest(x + g[0] * 0.4, z + g[1] * 0.4, 16, y); return s < 9 ? { x: x - g[0] * s, z: z - g[1] * s, nx: g[0], nz: g[1], y: q.y + 0.1, w: 0.75 } : null; } // az út a part széléig ér: a fal az út mellé húzódik
  let w = 14; for (let d = 1.2; d < 14; d += 0.7) if (near(d)) { w = d - 0.3; break; }
  return { x, z, nx: g[0], nz: g[1], y: y + 0.05, w };
}
export function emitQuay(gb, world, t) {
  const { geo } = world, x0 = t.cx - TILE / 2, z0 = t.cz - TILE / 2, N = TILE / STEP, F = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) F.push(geo.shoreAt(x0 + i * STEP, z0 + j * STEP) - EDGE);
  const memo = new Map(), at = (x, z) => { const k = x.toFixed(2) + ',' + z.toFixed(2); if (!memo.has(k)) memo.set(k, point(world, x, z)); return memo.get(k); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = j * (N + 1) + i, c = [[i, j, F[q]], [i + 1, j, F[q + 1]], [i + 1, j + 1, F[q + N + 2]], [i, j + 1, F[q + N + 1]]], P = [];
    if (c.every((v) => v[2] > 0) || c.every((v) => v[2] <= 0)) continue;
    for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; if (a[2] > 0 === b[2] > 0) continue; const f = a[2] / (a[2] - b[2]); P.push([x0 + (a[0] + (b[0] - a[0]) * f) * STEP, z0 + (a[1] + (b[1] - a[1]) * f) * STEP]); }
    for (let k = 0; k + 1 < P.length; k += 2) {
      let a = at(...P[k]), b = at(...P[k + 1]); if (!a || !b || Math.abs(a.y - b.y) > 2.5) continue; const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.05) continue;
      if ((b.x - a.x) * a.nz - (b.z - a.z) * a.nx > 0) [a, b] = [b, a]; // a fal a víz felé nézzen
      const p = (v, d, y) => [v.x + v.nx * d, y, v.z + v.nz * d], u = (v) => (v.x * Math.abs(a.nz) + v.z * Math.abs(a.nx)) / 4, ua = u(a), ub = ua + (Math.sign(u(b) - ua) || 1) * (l / 4), h = (a.y + 1.6) / 4;
      gb.quad(p(a, -2.7, -1.6), p(b, -2.7, -1.6), p(b, 0, b.y), p(a, 0, a.y), L.STONE, WALL, [ua, 0, ub, h]); // rézsűs kőfal
      gb.quad(p(a, -0.18, a.y - 0.12), p(b, -0.18, b.y - 0.12), p(b, -0.18, b.y + 0.24), p(a, -0.18, a.y + 0.24), L.PLAIN, CAP);
      gb.quad(p(a, -0.18, a.y + 0.24), p(b, -0.18, b.y + 0.24), p(b, 0.5, b.y + 0.24), p(a, 0.5, a.y + 0.24), L.PLAIN, CAP);
      gb.quad(p(b, 0.5, b.y), p(a, 0.5, a.y), p(a, 0.5, a.y + 0.24), p(b, 0.5, b.y + 0.24), L.PLAIN, CAP);
      const A = p(a, 0.5, a.y), B = p(b, 0.5, b.y), C = p(b, b.w, b.y - (b.w > 13 ? 0.12 : 0)), D = p(a, a.w, a.y - (a.w > 13 ? 0.12 : 0)), uv = (v) => [v[0] / 4, v[2] / 4]; gb.poly([A, B, C, D], [A, B, C, D].map(uv), L.PAVER, PAVE);
    }
  }
}
