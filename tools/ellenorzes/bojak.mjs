// A bójasorok, korlátok és szigetek ellenőrzése az egész városban: belelóg-e valami a sávokba vagy a kanyarodó ívekbe, kilátszik-e a terep.  node bojak.mjs rész/összes [proba x,z,sugár]
import { build } from './vilag.mjs';
const J = (f) => import(new URL('../../js/' + f, import.meta.url).href), { LaneGraph, bezS } = await J('traffic/paths.js'), { TILE } = await J('config.js'), { WORLD } = await J('world/mapdata.js'), { SpatialHash } = await J('core/utils.js');
const [part, all] = (process.argv[2] || '0/1').split('/').map(Number), { net, geo, islands: I } = await build(), LG = new LaneGraph(net), T0 = Date.now(), R = { csempe: 0, sor: 0, korlat: 0, savban: 0, ivben: 0, terep: 0, nan: 0 }, W = { savban: [], ivben: [], terep: [] }, note = (k, v, x, z, t) => { R[k]++; W[k].push([+v.toFixed(2), Math.round(x), Math.round(z), t]); };
const PC = new Map(), ways = (n) => { let L = PC.get(n.id); if (L) return L; PC.set(n.id, (L = [])); for (const r of n.arms) if (!(r.e.ow && r.dir === 1)) for (let i = 0; i < r.e.spec.lanes.length; i++) for (const x of LG.exits(LG.lane(r.e, -r.dir, i))) { const c = x.conn || x; if (c.a.e === c.b.e) continue; for (let s = 0; s <= c.len; s += 0.7) L.push(bezS(c.bz, s, {})); } return L; };
let c = 0; for (const [, m] of I.index) {
  if (c++ % all !== part) continue; const [ix, iz] = m, cx = WORLD.minX + (ix + 0.5) * TILE, cz = WORLD.minZ + (iz + 0.5) * TILE, T = I.tile(ix, iz); R.csempe++;
  const H = new SpatialHash(4), D = TILE / 2 + 30; for (const n of net.nodes) if (n && Math.abs(n.x - cx) < D && Math.abs(n.z - cz) < D) for (const p of ways(n)) H.insert(p, p.x, p.z, p.x, p.z);
  for (const { k, P } of T.lines) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), q = Math.max(1, Math.ceil(l)); R[k ? 'korlat' : 'sor'] += l; if (!(l < 1e5)) { R.nan++; continue; }
    for (let j = 0; j < q; j++) {
      const t = (j + 0.5) / q, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t; let w = 9, wn = ''; net.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e, i: g }) => {
        const dx = e.X[g + 1] - e.X[g], dz = e.Z[g + 1] - e.Z[g], u = ((x - e.X[g]) * dx + (z - e.Z[g]) * dz) / (dx * dx + dz * dz), s = (g + u) * e.ds; if (u < 0 || u > 1 || s < e.ta || s > e.len - e.tb || Math.abs(e.Y[g] - y) > 2 || e.cls === 'drive') return; const lat = ((z - e.Z[g]) * dx - (x - e.X[g]) * dz) / Math.hypot(dx, dz); for (const o of e.spec.lanes) for (const d of e.ow ? [1] : [1, -1]) if (Math.abs(lat - o * d) < w) { w = Math.abs(lat - o * d); wn = e.name; }
      }); if (w < 1.15) note('savban', w, x, z, wn); let v = 9; H.query(x - 1, z - 1, x + 1, z + 1, (p) => { if (Math.abs(p.y - y) < 2) v = Math.min(v, Math.hypot(p.x - x, p.z - z)); }); if (v < 0.95) note('ivben', v, x, z, k ? 'korlát' : 'bója');
    }
  }
  for (const o of T.polys) for (let i = 0; i < o.I.length; i += 3) { const [a, b, d] = [0, 1, 2].map((j) => o.V[o.I[i + j]]), x = (a[0] + b[0] + d[0]) / 3, z = (a[2] + b[2] + d[2]) / 3, y = (a[1] + b[1] + d[1]) / 3, g = geo.groundAt(x, z); if (!(Math.abs(y) < 900)) R.nan++; else if (g > y + 0.01 && Math.abs((b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0])) > 1) note('terep', g - y, x, z, 'k' + o.k); }
}
R.sor |= 0; R.korlat |= 0; R.ido = Date.now() - T0; console.log(JSON.stringify(R)); for (const k in W) { W[k].sort((a, b) => (k === 'terep' ? b[0] - a[0] : a[0] - b[0])); const seen = [], L = W[k].filter((w) => { if (seen.some((s) => Math.hypot(s[0] - w[1], s[1] - w[2]) < 40)) return false; seen.push([w[1], w[2]]); return true; }); console.log(k, 'hely', L.length, JSON.stringify(L.slice(0, 14))); }
