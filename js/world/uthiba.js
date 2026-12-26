// Az úttest egyenetlenségei: kátyúk az utakon és fekvőrendőrök a kis utcák egy részében.
// Helyük az út sorszámából számolódik, ezért minden indításkor ugyanott vannak.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { clamp, hash2 } from '../core/utils.js';

const HUMP_L = 0.45, HUMP_H = 0.06, WHITE = [1, 1, 1], YELLOW = rgb(0xe8b10c), BLACK = rgb(0x26272a), TAU = Math.PI * 2;
/** Milyen sűrűn van kátyú: esély 40 méterenként. Autópályán, gyorsforgalmi úton és felhajtón nincs. */
const RATE = { street: 0.2, one: 0.2, avenue: 0.1, tram: 0.1, one2: 0.1, country: 0.13 };

export class RoadFaults {
  constructor(world) { this.world = world; this.net = world.net; }

  /** Az él egyenetlenségei: { hump, s, lat, x, z, tx, tz, y, a, r, d } */
  list(e) {
    if (e.faults) return e.faults; const B = (e.faults = []), sp = e.spec, L0 = e.len - e.ta - e.tb; if (e.tunnel || e.bridge || L0 < 34 || RATE[e.cls] === undefined) return B;
    const net = this.net, put = (o) => { const p = net.pose(e, 1, o.s, o.lat); Object.assign(o, { x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz }); if (this._free(e, o)) B.push(o); };
    // fekvőrendőr: csendes, hosszabb lakóutcák nagyjából hatodában
    const quiet = sp.minor && sp.speed < 14.6 && (e.cls === 'street' || e.cls === 'one') && L0 > 76 && !e.rails && hash2(e.id * 3 + 1, 21) < 0.17;
    if (quiet) { const n = Math.max(1, Math.round(L0 / 105)); for (let k = 0; k < n; k++) put({ hump: true, s: e.ta + (L0 * (k + 0.5)) / n, lat: 0, a: HUMP_L, r: sp.half - 0.22, d: HUMP_H }); }
    for (let k = 0, n = Math.floor(L0 / 40); k < n; k++) {
      const h = hash2(e.id * 13 + k, 3); if (h > RATE[e.cls]) continue; const q = (i) => hash2(e.id * 7 + i, k * 11 + 5), o = sp.lanes[Math.floor(q(1) * sp.lanes.length)] ?? 0, dir = e.ow || q(2) < 0.5 ? 1 : -1, r = 0.36 + 0.34 * q(3), lim = sp.half - r - 0.25, lat = clamp(dir * o + (q(4) < 0.5 ? -0.8 : 0.8) + (q(5) - 0.5) * 0.5, -lim, lim), s = e.ta + 12 + (k + q(6)) * Math.max(0, (L0 - 24) / n);
      put({ s, lat, r, a: r * (1 + 0.5 * q(7)), d: 0.07 + 0.05 * q(8), seed: h * 1e4 }); if (q(9) < 0.3) put({ s: s + 1.2 + q(10), lat: clamp(lat + (q(11) - 0.5) * 0.9, -lim, lim), r: r * 0.6, a: r * 0.7, d: 0.04, seed: q(12) * 1e3 }); // néha kisebb társa is van
    }
    return B;
  }
  /** Szabad-e a hely: nem csomópont, zebra, vasúti átjáró, sín, kapubehajtó vagy más út burkolata. */
  _free(e, o) {
    const { net, world } = this, m = o.hump ? 9 : 5; if (o.s < e.ta + m || o.s > e.len - e.tb - m) return false; const f = Math.round(o.s / e.ds); for (let i = Math.max(0, f - 1); i <= Math.min(e.n, f + 1); i++) if (e.flag[i]) return false;
    if ((e.cross || []).some((c) => Math.abs(c.s - o.s) < 24) || (e.zeb || []).some((z) => Math.abs(z.s - o.s) < 7)) return false; if (o.hump && [1, -1].some((sd) => world.inGap(e, o.s, sd, 2))) return false;
    for (const l of o.hump ? [-o.r, -o.r / 2, 0, o.r / 2, o.r] : [0]) { const x = o.x - o.tz * l, z = o.z + o.tx * l; if (net.carriage(x, z, o.y, o.hump ? 0.1 : o.r, e, o.s)) return false; if (net.tram && net.tram.nearest(x, z, 1.1 + (o.hump ? 0.6 : o.r), o.y)) return false; if (net.rail && net.rail.nearest(x, z, 6)) return false; }
    return !e.faults.some((q) => Math.abs(q.s - o.s) < (o.hump || q.hump ? 4 : 0.9) && (o.hump || q.hump || Math.abs(q.lat - o.lat) < o.r + q.r));
  }

  /** Mennyivel áll odébb a kerék az úttest síkjától (m): a fekvőrendőrön pozitív, a kátyúban negatív. */
  at(e, x, z) {
    let h = 0; for (const o of this.list(e)) {
      const dx = x - o.x, dz = z - o.z, u = Math.abs(dx * o.tx + dz * o.tz); if (u > o.a) continue; const v = Math.abs(dz * o.tx - dx * o.tz); if (v > o.r) continue;
      if (o.hump) { const c = Math.cos((u / o.a) * 1.5708); h += o.d * c * c; } else { const q = (u / o.a) ** 2 + (v / o.r) ** 2; if (q < 1) h -= o.d * (1 - q * q); }
    } return h;
  }

  emit(gb, e, o) { if (o.hump) this._hump(gb, e, o); else this._hole(gb, e, o); }
  /** Sárga-fekete gumiküszöb a teljes úttesten, a két szélén lekerekítve. */
  _hump(gb, e, o) {
    const n = Math.max(4, Math.round((2 * o.r) / 0.5)), w = (2 * o.r) / n, U = [-1, -0.6, -0.22, 0.22, 0.6, 1], P = (u, l) => { const p = this.net.pose(e, 1, clamp(o.s + u * o.a, 0, e.len), l, {}), c = Math.cos(u * 1.5708); return [p.x, p.y + 0.012 + o.d * c * c, p.z]; };
    for (let k = 0; k < n; k++) { const a = -o.r + k * w, b = a + w; for (let i = 0; i < U.length - 1; i++) gb.quad(P(U[i], a), P(U[i], b), P(U[i + 1], b), P(U[i + 1], a), L.PLAIN, k % 2 ? YELLOW : BLACK); }
    for (const s of [1, -1]) for (let i = 0; i < U.length - 1; i++) { const a = P(U[i], s * o.r), b = P(U[i + 1], s * o.r), c = [b[0], b[1] - 0.09, b[2]], d = [a[0], a[1] - 0.09, a[2]]; if (s > 0) gb.quad(d, c, b, a, L.PLAIN, BLACK); else gb.quad(c, d, a, b, L.PLAIN, BLACK); }
  }
  /** Szabálytalan szélű gödör: töredezett perem, árnyékos, törmelékes alj. */
  _hole(gb, e, o) {
    const N = 18, k = Math.floor(o.seed) % 4, cu = (k % 2) * 0.5 + 0.25, cv = (k >> 1) * 0.5 + 0.25, pts = [], uv = []; for (let i = 0; i < N; i++) {
      const a = (-i / N) * TAU, R = 0.95 + 0.2 * Math.sin(a * 3 + o.seed) * Math.sin(a * 2 + o.seed * 0.7) + 0.09 * (hash2(o.seed, i) - 0.5), u = Math.cos(a) * R * o.a * 1.08, v = Math.sin(a) * R * o.r * 1.08, p = this.net.pose(e, 1, clamp(o.s + u, 0, e.len), o.lat + v, {}); pts.push([p.x, p.y + 0.018, p.z]); uv.push([cu + Math.cos(a) * 0.235, cv + Math.sin(a) * 0.235]);
    } gb.poly(pts, uv, L.HIBA, WHITE);
  }
}

/** A kátyúk mintája: 2×2 változat. */
export function holeSheet(g, r) {
  const S = 512, H = 256; g.fillStyle = '#4c4d4e'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 4; k++) {
    const cx = (k % 2) * H + 128, cy = (k >> 1) * H + 128, blob = (rad, f, w, dx = 0, dy = 0, sd = k) => { g.fillStyle = f; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, q = rad * (1 + w * Math.sin(a * 5 + sd) * Math.sin(a * 3 + sd * 2.1) + w * 0.6 * Math.sin(a * 11 + sd * 1.3)); g[i ? 'lineTo' : 'moveTo'](cx + dx + Math.cos(a) * q, cy + dy + Math.sin(a) * q); } g.fill(); };
    g.save(); g.beginPath(); g.rect(cx - 128, cy - 128, H, H); g.clip();
    for (let i = 0; i < 900; i++) { const v = r.int(50, 120); g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(cx - 128 + r() * H, cy - 128 + r() * H, 3, 3); }
    g.strokeStyle = 'rgba(18,18,19,.8)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = r() * TAU; g.beginPath(); g.moveTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80); g.lineTo(cx + Math.cos(a + 0.14) * 100, cy + Math.sin(a + 0.14) * 100); g.lineTo(cx + Math.cos(a) * 122, cy + Math.sin(a) * 122); g.stroke(); }
    blob(103, '#7b7a77', 0.06); blob(98, '#1b1a1a', 0.06); blob(90, '#2c2a28', 0.07, 4, 5); blob(76, '#47423b', 0.08, 8, 9); blob(56, '#5a5349', 0.1, 12, 13); // a peremhez közel sötét, a túloldalon világosabb: mélynek látszik
    for (let i = 0; i < 260; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 84, v = r.int(-26, 40), z = r.range(2, 8); g.fillStyle = `rgba(${84 + v},${78 + v},${70 + v},${0.35 + 0.5 * r()})`; g.beginPath(); g.ellipse(cx + 5 + Math.cos(a) * d, cy + 6 + Math.sin(a) * d, z, z * 0.7, r() * 3, 0, 7); g.fill(); }
    g.restore();
  }
}
