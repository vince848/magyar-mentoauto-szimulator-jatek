// Térképrajzoló: kistérkép, fedélzeti navigáció képernyője és a nagy országtérkép.
import { WORLD, TOWNS, BORDER } from '../world/mapdata.js';
import { NX, NZ } from '../world/geography.js';
import { clamp } from '../core/utils.js';
import { BP_PLACES, at } from '../world/bpadat.js';

/** Nappali (világos) és éjszakai színek; utak: [szín, szélesség m]. */
const W = { street: 10, country: 12, main: 13, ramp: 9, avenue: 16, one2: 10, tram: 21, half: 13, highway: 23 };
const THEME = {
  day: { land: [235, 232, 224], wood: [201, 224, 187], water: [160, 207, 238], out: 0.86, base: '#d9d6cd', casing: '#c3beb2', road: { street: '#ffffff', country: '#ffffff', main: '#fff9e4', ramp: '#f9cf94', half: '#f7b35a', avenue: '#fdf3cf', one2: '#fdf3cf', tram: '#fbe08f', highway: '#f7b35a' }, ink: '#2a3338', halo: 'rgba(255,255,255,.92)', rail: ['#8b9196', '#f7f7f5'], edge: 'rgba(120,100,140,.7)' },
  night: { land: [40, 46, 58], wood: [36, 54, 50], water: [30, 62, 98], out: 0.55, base: '#1a1f29', casing: '#1a1f29', road: { street: '#5b6577', country: '#6a7488', main: '#788196', ramp: '#a5783f', half: '#c58a3e', avenue: '#8b93a5', one2: '#8b93a5', tram: '#b09a5e', highway: '#c58a3e' }, ink: '#eef2f7', halo: 'rgba(16,20,28,.9)', rail: ['#12161d', '#aab2be'], edge: 'rgba(200,190,220,.5)' },
};
const ROUTE = '#6a4df5';
const ORDER = ['street', 'country', 'main', 'ramp', 'avenue', 'one2', 'tram', 'half', 'highway'], CELL = 640;
/** A valódi budapesti útosztály megjelenítése a térképen. */
const look = (e) => (e.spec.minor ? (e.c >= 3 ? 'main' : 'street') : e.cls);
const FONT = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif';

export class MapView {
  constructor(world) {
    this.world = world; const { geo, net } = world;
    this.bg = {}; this.real = !!net.spans; if (this.real) this._cells();
    this.edges = this.real ? [] : net.edges.map((e) => {
      const p = new Path2D(), k = Math.max(1, Math.round(18 / e.ds)); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let i = 0; i <= e.n; i = i === e.n ? e.n + 1 : Math.min(e.n, i + k)) { if (i) p.lineTo(e.X[i], e.Z[i]); else p.moveTo(e.X[i], e.Z[i]); x0 = Math.min(x0, e.X[i]); x1 = Math.max(x1, e.X[i]); z0 = Math.min(z0, e.Z[i]); z1 = Math.max(z1, e.Z[i]); }
      return { p, cls: e.cls, tun: e.tunnel, x0, z0, x1, z1 };
    });
    this.rails = world.rail.lines.map((l) => { const p = new Path2D(); for (let i = 0; i <= l.n; i = i === l.n ? l.n + 1 : Math.min(l.n, i + 2)) if (i) p.lineTo(l.X[i], l.Z[i]); else p.moveTo(l.X[i], l.Z[i]); return p; });
    this.border = new Path2D(); BORDER.forEach(([x, z], i) => (i ? this.border.lineTo(x, z) : this.border.moveTo(x, z))); this.border.closePath();
  }
  /** A valódi hálózat 640 méteres mezőkben, útosztályonként összevonva; a vonalak az első megjelenítéskor készülnek el. */
  _cells() {
    const M = new Map(); for (const e of this.world.net.edges) { const i = Math.floor((e.x0 + e.x1) / 2 / CELL), j = Math.floor((e.z0 + e.z1) / 2 / CELL), k = i * 4096 + j, cls = look(e) + (e.tunnel ? ':t' : ''); let c = M.get(k); if (!c) M.set(k, (c = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, L: {}, P: {} })); c.x0 = Math.min(c.x0, e.x0); c.x1 = Math.max(c.x1, e.x1); c.z0 = Math.min(c.z0, e.z0); c.z1 = Math.max(c.z1, e.z1); (c.L[cls] ||= []).push(e); }
    this.cells = [...M.values()];
  }
  _path(c, k) { if (c.P[k] || !c.L[k]) return c.P[k]; const p = (c.P[k] = new Path2D()); for (const e of c.L[k]) { const st = Math.max(1, Math.round(16 / e.ds)); p.moveTo(e.X[0], e.Z[0]); for (let i = st; i < e.n; i += st) p.lineTo(e.X[i], e.Z[i]); p.lineTo(e.X[e.n], e.Z[e.n]); } return p; }
  _bgReal(name) {
    const { geo } = this.world, T = THEME[name], w = geo.sw, h = geo.sh, c = (this.bg[name] = document.createElement('canvas')); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, night = name === 'night', PARK = night ? [38, 56, 48] : [214, 232, 198], FIELD = night ? [44, 49, 56] : [240, 236, 220], WORKS = night ? [46, 49, 62] : [228, 224, 222];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i, x = WORLD.minX + i * 20, z = WORLD.minZ + j * 20, wet = geo.S[q] < 0, l = wet ? 0 : geo.landAt(x, z), C = wet ? T.water : [T.land, T.land, T.wood, PARK, FIELD, WORKS][l] || T.land, a = Math.min(geo.th - 2, j >> 1) * geo.tw + Math.min(geo.tw - 2, i >> 1), e = wet ? 0 : geo.T[a + 1] - geo.T[a] + geo.T[a + geo.tw] - geo.T[a], k = clamp(1 - e * 0.012, 0.84, 1.07);
      d[q * 4] = Math.min(255, C[0] * k); d[q * 4 + 1] = Math.min(255, C[1] * k); d[q * 4 + 2] = Math.min(255, C[2] * k); d[q * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  /** Háttérkép: domborzat enyhe árnyékolással, erdő, víz. */
  _bg(name) {
    if (this.bg[name]) return this.bg[name]; if (this.real) return this._bgReal(name); const { geo } = this.world, T = THEME[name];
    const c = (this.bg[name] = document.createElement('canvas')); c.width = NX; c.height = NZ;
    const g = c.getContext('2d'), im = g.createImageData(NX, NZ), d = im.data, H = geo.height;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const q = j * NX + i, h = H[q], x = WORLD.minX + i * WORLD.cell, z = WORLD.minZ + j * WORLD.cell, wet = h < -0.3, C = wet ? T.water : geo.forest[q] > 90 ? T.wood : T.land;
      const e = wet ? 0 : H[j * NX + Math.min(NX - 1, i + 1)] - H[j * NX + Math.max(0, i - 1)] + H[Math.min(NZ - 1, j + 1) * NX + i] - H[Math.max(0, j - 1) * NX + i], k = clamp(1 - e * 0.009, 0.84, 1.07) * (geo.borderDist(x, z) < 0 ? T.out : 1);
      d[q * 4] = Math.min(255, C[0] * k); d[q * 4 + 1] = Math.min(255, C[1] * k); d[q * 4 + 2] = Math.min(255, C[2] * k); d[q * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }

  /** o: {cx, cz, scale (px/m), rot, ax, ay (a középpont helye 0..1), route, color, player, labels, big} */
  draw(g, w, h, o) {
    const T = THEME[o.night ? 'night' : 'day'], s = o.scale, ax = w * (o.ax ?? 0.5), ay = h * (o.ay ?? 0.5), rot = o.rot || 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = T.base; g.fillRect(0, 0, w, h);
    const base = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.translate(ax, ay); g.rotate(rot); g.scale(s, s); g.translate(-o.cx, -o.cz); };
    base(); g.imageSmoothingEnabled = true;
    const c = this.real ? 20 : WORLD.cell, bg = this._bg(o.night ? 'night' : 'day'); g.drawImage(bg, WORLD.minX - c / 2, WORLD.minZ - c / 2, bg.width * c, bg.height * c);
    const R = Math.hypot(Math.max(ax, w - ax), Math.max(ay, h - ay)) / s, vis = (this.real ? this.cells : this.edges).filter((e) => e.x1 > o.cx - R && e.x0 < o.cx + R && e.z1 > o.cz - R && e.z0 < o.cz + R);
    g.lineCap = g.lineJoin = 'round';
    if (o.big) { g.strokeStyle = T.edge; g.lineWidth = 2 / s; g.setLineDash([9 / s, 5 / s]); g.stroke(this.border); g.setLineDash([]); }
    const zm = s / (o.unit || 1), min = o.big ? (this.real ? clamp(zm * 9, 0.55, 1) * (o.unit || 1) : 1.0) : 2.4, width = (k) => Math.max(W[k], min / s) * (o.big ? 1 : 1.12), wide = !o.big || zm > 0.16;
    if (this.real) this._roads(g, T, vis, width, wide, !o.big || zm > 0.075, !o.big || zm > 0.045, s); else {
    if (wide) { g.strokeStyle = T.casing; for (const k of ORDER) { g.lineWidth = width(k) + 2.6 / s; for (const e of vis) if (e.cls === k) g.stroke(e.p); } }
    for (const k of ORDER) {
      g.strokeStyle = T.road[k]; g.lineWidth = width(k);
      for (const e of vis) if (e.cls === k) { if (e.tun) g.setLineDash([12, 12]); g.stroke(e.p); if (e.tun) g.setLineDash([]); }
    }
    }
    // vasutak: fekete-fehér szaggatott vonal
    const rw = Math.max(5, (o.big ? 1.3 : 2.2) / s); g.lineCap = 'butt'; for (const p of this.rails) { g.strokeStyle = T.rail[0]; g.lineWidth = rw * 1.5; g.stroke(p); g.strokeStyle = T.rail[1]; g.lineWidth = rw * 0.8; g.setLineDash([rw * 3, rw * 3]); g.stroke(p); g.setLineDash([]); } g.lineCap = 'round';
    if (o.route) {
      const P = o.route.pts, i0 = Math.max(0, o.routeI || 0); g.beginPath(); g.moveTo(P[i0].x, P[i0].z);
      for (let i = i0 + 1; i < P.length; i += o.big ? 3 : 1) g.lineTo(P[i].x, P[i].z); g.lineTo(P[P.length - 1].x, P[P.length - 1].z);
      g.strokeStyle = '#ffffff'; g.lineWidth = (o.big ? 7 : 12) * (o.unit || 1) / s; g.stroke(); g.strokeStyle = ROUTE; g.lineWidth = (o.big ? 4.4 : 8) * (o.unit || 1) / s; g.stroke();
    }
    // jelölők képernyőtérben
    const cr = Math.cos(rot), sr = Math.sin(rot), P = (x, z) => { const dx = (x - o.cx) * s, dz = (z - o.cz) * s; return [ax + dx * cr - dz * sr, ay + dx * sr + dz * cr]; };
    g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    const u = o.unit || 1, m = 11 * u;
    const edge = (p, keep) => { if (!keep) return p[0] > -m && p[1] > -m && p[0] < w + m && p[1] < h + m ? p : null; const x = clamp(p[0], m + 3, w - m - 3), y = clamp(p[1], m + 3, h - m - 3); return [x, y]; };
    if (o.labels) {
      // helységnevek: a főváros elsőbbséget élvez, a kisebbek csak nagyítva, ütközés nélkül jelennek meg
      const put = [], name = (t, x, z, size, bold) => {
        const p = P(x, z); if (p[0] < -60 || p[1] < -30 || p[0] > w + 60 || p[1] > h + 30) return; g.font = `${bold} ${size * u}px ${FONT}`; const tw = g.measureText(t).width / 2 + 4 * u, th = size * 0.62 * u;
        for (const dy of size > 15 ? [2] : [15, -11]) { const y = p[1] + dy * u; if (put.some((b) => Math.abs(b[0] - p[0]) < b[2] + tw && Math.abs(b[1] - y) < b[3] + th)) continue; put.push([p[0], y, tw, th]); g.lineWidth = 3.5 * u; g.strokeStyle = T.halo; g.fillStyle = T.ink; g.strokeText(t, p[0], y); g.fillText(t, p[0], y); return; }
      };
      const zoom = s / u; if (!this.real || zoom < 0.05) name('Budapest', ...(this.real ? [1400, -300] : [0, 0]), 19, 700);
      if (this.real) for (const lv of [1, 2]) if (lv === 1 ? zoom > 0.028 : zoom > 0.07) for (const p of this.places ||= BP_PLACES.map(([n, a, b, l]) => [n, ...at(a, b), l])) if (p[3] === lv) name(p[0], p[1], p[2], lv === 1 ? 13 : 12, 600);
      for (const [zone, lim, size] of [[undefined, 0, 13], ['near', 0.09, 12.5], ['bp', 0.2, 12.5]]) if (zoom >= lim) for (const t of TOWNS) if (t.zone === zone) name(t.name, t.c[0], t.c[1], size, 600);
    }
    if (this.real && o.big && s / u > 0.13) this._names(g, T, vis, P, s, u, w, h);
    if (this.posts) for (const l of this.posts) { const p = edge(P(l.x, l.z), false); if (p) this._shield(g, p[0], p[1], (o.big ? 8 : 9) * u); }
    else for (const l of this.world.hospitals) {
      const p = edge(P(l.zx, l.zz), false); if (!p) continue; const q = (o.big ? 7.5 : 8.5) * u;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(p[0] - q, p[1] - q, q * 2, q * 2, 4 * u); g.fill(); g.fillStyle = '#d6232b'; g.fillRect(p[0] - q * 0.2, p[1] - q * 0.68, q * 0.4, q * 1.36); g.fillRect(p[0] - q * 0.68, p[1] - q * 0.2, q * 1.36, q * 0.4);
    }
    if (!o.big || s / u > 0.11) for (const l of this.services ||= this.world.lots.filter((q) => q.type === 'service')) { const p = edge(P(l.zx, l.zz), false); if (p) this._pin(g, p[0], p[1], (o.big ? 7 : 8.5) * u, '#f08a1d', 'kut'); }
    for (const a of o.alerts || []) { const p = edge(P(a.x, a.z), false); if (p) this._pin(g, p[0], p[1] - 4 * u, 11 * u, { dugo: '#e5352d', boja: '#f59a1b', sav: '#f59a1b', baleset: '#c4161f', defekt: '#f59a1b', lezaras: '#c4161f', vonat: '#33405a' }[a.kind], a.kind, true); }
    const st = this.world.station, sp = this.posts ? null : edge(P(st.zx, st.zz), false);
    for (const a of o.marks || []) { const p = edge(P(a.x, a.z), a.keep); if (!p) continue; g.fillStyle = a.col; g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(p[0], p[1], 6 * u, 0, 7); g.fill(); g.stroke(); }
    if (sp) { const q = 8.5 * u; g.fillStyle = '#1fa45b'; g.beginPath(); g.roundRect(sp[0] - q, sp[1] - q, q * 2, q * 2, 4 * u); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(sp[0], sp[1] - q * 0.7); g.lineTo(sp[0] + q * 0.7, sp[1]); g.lineTo(sp[0] + q * 0.45, sp[1]); g.lineTo(sp[0] + q * 0.45, sp[1] + q * 0.62); g.lineTo(sp[0] - q * 0.45, sp[1] + q * 0.62); g.lineTo(sp[0] - q * 0.45, sp[1]); g.lineTo(sp[0] - q * 0.7, sp[1]); g.fill(); }
    if (o.target) {
      const p = edge(P(o.target.x, o.target.z), true), r = (6 + Math.sin(performance.now() / 260) * 1.6) * u;
      g.fillStyle = o.color; g.strokeStyle = '#0a0f11'; g.lineWidth = 2.5 * u; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.stroke(); g.strokeStyle = o.color; g.lineWidth = 1.6 * u; g.beginPath(); g.arc(p[0], p[1], r + 4 * u, 0, 7); g.stroke();
    }
    if (o.player) {
      // saját kocsi: kék korong fehér nyíllal
      const p = P(o.player.x, o.player.z), a = rot + Math.PI - o.player.h, q = (o.big ? 9 : 12.5) * u; // h=0 → dél felé (lefelé) néz
      g.translate(p[0], p[1]); g.fillStyle = 'rgba(30,110,240,.2)'; g.beginPath(); g.arc(0, 0, q * 1.75, 0, 7); g.fill(); g.rotate(a); g.beginPath(); g.moveTo(0, -q * 1.2); g.lineTo(q * 0.9, q * 0.9); g.lineTo(0, q * 0.45); g.lineTo(-q * 0.9, q * 0.9); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 5 * u; g.strokeStyle = '#ffffff'; g.stroke(); g.fillStyle = '#1e6ef0'; g.fill(); g.setTransform(1, 0, 0, 1, 0, 0);
    }
    return P;
  }
  /** Utak rajza mezőnként; kis nagyításnál a mellékutcák elmaradnak. */
  _roads(g, T, vis, width, wide, minor, main, s) {
    const far = !wide && T === THEME.day ? { avenue: '#efc65c', one2: '#efc65c', tram: '#efb03a', half: '#ea8f2a', highway: '#ea8f2a', main: '#e9dfc0' } : {};
    const K = ORDER.filter((k) => (k !== 'street' || minor) && ((k !== 'main' && k !== 'ramp') || main));
    if (wide) { g.strokeStyle = T.casing; for (const k of K) { g.lineWidth = width(k) + 2.6 / s; for (const c of vis) { const p = this._path(c, k); if (p) g.stroke(p); } } }
    for (const k of K) { g.strokeStyle = far[k] || T.road[k]; g.lineWidth = width(k) * (far[k] && k !== 'main' ? 1.7 : 1); for (const c of vis) { const p = this._path(c, k); if (p) g.stroke(p); } g.setLineDash([12, 12]); for (const c of vis) { const p = this._path(c, k + ':t'); if (p) g.stroke(p); } g.setLineDash([]); }
  }
  /** Utcanevek az utak mentén: a nagyobb utaké előbb, a mellékutcáké csak erős nagyításnál; egymást nem takarják. */
  _names(g, T, vis, P, s, u, w, h) {
    const zoom = s / u, put = [], L = []; for (const c of vis) for (const k in c.L) for (const e of c.L[k]) if (e.name && e.len * s > 40 * u && (e.c >= 4 || (e.c === 3 && zoom > 0.25) || zoom > 0.5)) L.push(e);
    L.sort((a, b) => b.c - a.c || b.len - a.len); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * u; g.strokeStyle = T.halo; g.fillStyle = T.ink; g.lineJoin = 'round'; let n = 0;
    for (const e of L) {
      const i = e.n >> 1, p = P(e.X[i], e.Z[i]); if (p[0] < 0 || p[1] < 0 || p[0] > w || p[1] > h) continue; const px = (e.c >= 4 ? 12.5 : 11) * u; g.font = `600 ${px}px ${FONT}`; const tw = g.measureText(e.name).width; if (tw > e.len * s * 1.7) continue;
      if (put.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < (q[3] === e.name ? 420 * u : (q[2] + tw) * 0.5 + 6 * u))) continue; put.push([p[0], p[1], tw, e.name]); let a = Math.atan2(e.TZ[i], e.TX[i]); if (Math.abs(a) > Math.PI / 2) a += Math.PI;
      g.save(); g.translate(p[0], p[1]); g.rotate(a); g.strokeText(e.name, 0, 0); g.fillText(e.name, 0, 0); g.restore(); if (++n > 130) break;
    }
  }
  /** Kapitányság: kék pajzs. */
  _shield(g, x, y, r) { for (const [k, c] of [[1.22, '#fff'], [1, '#1b56b5']]) { const q = r * k; g.fillStyle = c; g.beginPath(); g.moveTo(x - q, y - q * 0.85); g.quadraticCurveTo(x, y - q * 1.25, x + q, y - q * 0.85); g.quadraticCurveTo(x + q, y + q * 0.6, x, y + q * 1.2); g.quadraticCurveTo(x - q, y + q * 0.6, x - q, y - q * 0.85); g.fill(); } g.fillStyle = '#fff'; g.font = `800 ${r * 1.25}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('R', x, y + r * 0.02); }
  /** Kerek jelölő egyszerű ábrával. */
  _pin(g, x, y, r, col, kind, tail) {
    g.save(); g.translate(x, y); g.fillStyle = '#fff'; if (tail) { g.beginPath(); g.moveTo(-r * 0.6, r * 0.75); g.lineTo(0, r * 1.75); g.lineTo(r * 0.6, r * 0.75); g.fill(); } g.beginPath(); g.arc(0, 0, r * 1.18, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = r * 0.17; g.lineJoin = g.lineCap = 'round'; const k = r / 10; g.scale(k, k); g.lineWidth = 1.7;
    if (kind === 'kut') { g.fillRect(-4.6, -5, 6, 10); g.fillStyle = col; g.fillRect(-3.4, -3.6, 3.6, 3); g.beginPath(); g.moveTo(1.4, -1); g.lineTo(3.4, 0); g.lineTo(3.4, 3.4); g.lineTo(5.2, 3.4); g.lineTo(5.2, -2.4); g.lineTo(3.2, -4.6); g.stroke(); }
    if (kind === 'dugo') for (const dy of [-3.6, 2.2]) { g.beginPath(); g.roundRect(-5, dy - 0.6, 10, 3.4, 1.2); g.fill(); g.beginPath(); g.roundRect(-3, dy - 2.8, 6, 3.4, 1.4); g.fill(); }
    if (kind === 'boja' || kind === 'sav') { g.beginPath(); g.moveTo(-1, -5.6); g.lineTo(1, -5.6); g.lineTo(3.6, 4); g.lineTo(-3.6, 4); g.fill(); g.fillRect(-5.4, 4, 10.8, 1.8); g.fillStyle = col; g.fillRect(-2.1, -1.8, 4.2, 2); }
    if (kind === 'baleset' || kind === 'defekt') { g.beginPath(); g.roundRect(-1.3, -5.6, 2.6, 7.2, 1.2); g.fill(); g.beginPath(); g.arc(0, 4.3, 1.6, 0, 7); g.fill(); }
    if (kind === 'lezaras') g.fillRect(-5.4, -1.6, 10.8, 3.2);
    if (kind === 'vonat') { g.beginPath(); g.moveTo(-5, -5); g.lineTo(5, 5); g.moveTo(5, -5); g.lineTo(-5, 5); g.stroke(); }
    g.restore();
  }
}
