// Templomok: sárga, egytornyú barokk falusi templom; kéttornyú barokk; kéttornyú neogótikus, rózsaablakkal.
// A homlokzat a +f irányba néz; u keresztben, y felfelé (lásd pen.js).
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';
import { Pen } from './pen.js';

const WHITE = rgb(0xfffdf6), COPPER = rgb(0x7fa595), GOLD = rgb(0xe0b040), DARK = rgb(0x3d3f46), GREY = rgb(0x8e979c), FOOT = rgb(0xc98a64);
const len = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1]);

/** Hasáb négy fala; ops: a négy oldalon ismétlődő nyílások (c: középtől mért eltérés). */
function shaft(p, u0, u1, f0, f1, y0, y1, lay, col, ops = [], skip = '') { for (const [k, A, B] of [['F', [u0, f1], [u1, f1]], ['R', [u1, f1], [u1, f0]], ['B', [u1, f0], [u0, f0]], ['L', [u0, f0], [u0, f1]]]) if (!skip.includes(k)) p.wall(A, B, y0, y1, lay, col, ops.filter((o) => !o.only || o.only.includes(k)).map((o) => ({ ...o, t: len(A, B) / 2 + (o.c || 0) })), { back: 0.6 }); }
/** Körbefutó, kétlépcsős párkány. */
function cornice(p, u0, u1, f0, f1, y, col = WHITE, d = 0.3, h = 0.5) { p.box(u0 - d * 0.5, u1 + d * 0.5, f0 - d * 0.5, f1 + d * 0.5, y, y + h * 0.5, L.PLASTER, col, { bottom: true }); p.box(u0 - d, u1 + d, f0 - d, f1 + d, y + h * 0.5, y + h, L.PLASTER, col, { bottom: true }); }
/** Falpillérek a hasáb sarkain. */
function corners(p, u0, u1, f0, f1, y0, y1, col = WHITE, w = 0.75, d = 0.1) { for (const [a, b] of [[u0 - d, u0 + w], [u1 - w, u1 + d]]) for (const [c, e] of [[f0 - d, f0 + w], [f1 - w, f1 + d]]) p.box(a, b, c, e, y0, y1, L.PLASTER, col, { noTop: true }); }
function cross(p, u, f, y, s = 1, col = GOLD) { p.beam([u, f, y], [u, f, y + 1.9 * s], 0.07 * s, col); p.beam([u - 0.5 * s, f, y + 1.3 * s], [u + 0.5 * s, f, y + 1.3 * s], 0.07 * s, col); }
/** Íves keretezés egy homlokzati nyílás körül. */
function hood(p, A, B, t, w, y, h, col, gothic = false) {
  const N = 8, r = w / 2 + 0.16, rise = gothic ? r * 1.55 : r, top = y + h - (gothic ? (w / 2) * 1.55 : w / 2), pt = (i) => { const q = i / N; if (gothic) { const s = q < 0.5 ? -1 : 1, g = q < 0.5 ? q * 2 : 2 - q * 2, an = g * 1.0472; return [s * (r - 2 * r * (1 - Math.cos(an))), (Math.sin(an) / 0.866) * rise]; } const a = Math.PI * (1 - q); return [Math.cos(a) * r, Math.sin(a) * r]; };
  p.trim(A, B, t - w / 2 - 0.26, t - w / 2 - 0.02, y, top, 0, 0.09, L.PLASTER, col); p.trim(A, B, t + w / 2 + 0.02, t + w / 2 + 0.26, y, top, 0, 0.09, L.PLASTER, col); const du = (B[0] - A[0]) / len(A, B), df = (B[1] - A[1]) / len(A, B), P = (x, v) => [A[0] + du * (t + x) - df * 0.05, A[1] + df * (t + x) + du * 0.05, top + v]; for (let i = 0; i < N; i++) { const a = pt(i), b = pt(i + 1); p.beam(P(a[0], a[1]), P(b[0], b[1]), 0.12, col, L.PLASTER); }
}
/** Hajó oldalsó ablakokkal, falpillérekkel, nyeregtetővel, szentéllyel. */
function nave(p, o) {
  const { hw = 6.2, f0 = -12, f1 = 9, H = 9.5, col, trim = WHITE, roof = { layer: L.TILE, col: WHITE }, rh = 6, arch = 'round', foot = FOOT, buttress = false, lay = L.PLASTER } = o, n = 4, w = 1.5, h = H * 0.46, y = H * 0.36, ops = Array.from({ length: n }, (_, i) => ({ t: ((i + 0.5) * (f1 - f0)) / n, w, y, h, k: W.CHURCH, arch, dep: 0.35 }));
  for (const [A, B] of [[[hw, f1], [hw, f0]], [[-hw, f0], [-hw, f1]]]) { p.wall(A, B, 0, H, lay, col, ops, { back: 0.8 }); p.trim(A, B, 0, f1 - f0, 0, 0.9, 0, 0.12, L.PLASTER, foot); for (const q of ops) hood(p, A, B, q.t, w, y, h, trim, arch === 'gothic'); for (let i = 0; i <= n; i++) { const t = Math.min(f1 - f0 - 0.5, Math.max(0.5, (i * (f1 - f0)) / n)); if (buttress) { p.trim(A, B, t - 0.42, t + 0.42, 0, H * 0.62, 0, 1.05, lay, col); p.trim(A, B, t - 0.42, t + 0.42, H * 0.62, H * 0.86, 0, 0.55, lay, col); } else p.trim(A, B, t - 0.42, t + 0.42, 0.9, H - 0.5, 0, 0.1, L.PLASTER, trim); } p.trim(A, B, 0, f1 - f0, H - 0.5, H - 0.2, 0, 0.2, L.PLASTER, trim); p.trim(A, B, 0, f1 - f0, H - 0.2, H, 0, 0.36, L.PLASTER, trim); }
  p.wall([hw, f0], [-hw, f0], 0, H, lay, col); p.gable(-hw, hw, f0, f1, H, rh, { ...roof, axis: 'f', over: 0.5, rake: 0.15, wall: lay, wallCol: col, fascia: trim });
  const a = hw * 0.62; shaft(p, -a, a, f0 - 4, f0, 0, H * 0.86, lay, col, [{ w: 1.3, y, h: h * 0.9, k: W.CHURCH, arch, dep: 0.3, only: 'RLB' }], 'F'); p.hip(-a, a, f0 - 4, f0 + 1, H * 0.86, rh * 0.62, { ...roof, axis: 'f', over: 0.45, fascia: trim }); p.box(-hw - 0.1, hw + 0.1, f0 - 0.1, f1, -4.5, 0.02, L.STONE, rgb(0xd8cbb4), { noTop: true }); p.box(-a - 0.1, a + 0.1, f0 - 4.1, f0, -4.5, 0.02, L.STONE, rgb(0xd8cbb4), { noTop: true });
}
/** Ívelt barokk oromfal: a közép felé felfutó csigavonal. */
function volute(p, u0, u1, f, y, h, col, trim) {
  const g = p.g, N = 9, d = 0.55; if (!g) return; const at = (q) => { const x = q * q * (3 - 2 * q); return y + h * (0.12 + 0.88 * x * x); }; // u0: a külső szél, u1: a belső
  for (let i = 0; i < N; i++) { const a = u0 + ((u1 - u0) * i) / N, b = u0 + ((u1 - u0) * (i + 1)) / N, ya = at(i / N), yb = at((i + 1) / N), s = u1 > u0; const F = (ff, rev) => { const q = [p.P(a, ff, y), p.P(b, ff, y), p.P(b, ff, yb), p.P(a, ff, ya)], v = [[a / 4, y / 4], [b / 4, y / 4], [b / 4, yb / 4], [a / 4, ya / 4]]; if (rev) { q.reverse(); v.reverse(); } g.poly(q, v, L.PLASTER, col); }; F(f, !s); F(f - d, s); p.beam([a, f - d / 2, ya + 0.05], [b, f - d / 2, yb + 0.05], 0.34, trim, L.PLASTER); }
}
const door = (w, h, c = 0) => ({ c, w, y: 0.02, h, k: W.GATE, dep: 0.5, only: 'F' });
const steps = (p, hw, f, y) => { for (let i = 0; i < 4; i++) p.box(-hw - 0.35 * (3 - i), hw + 0.35 * (3 - i), f, f + 0.4 + 0.38 * (3 - i), -4.5, y - 0.16 * (3 - i), L.STONE, rgb(0xd9d2c4), { noBack: true }); };

const STYLE = {
  /** Sárga falusi barokk templom egy toronnyal, fehér falpillérekkel, rézsisakkal. */
  falusi(p, o) {
    const { col, h } = o, H = 9, f = 13, t = 2.75, y1 = H + 0.2, y2 = Math.max(16, h * 0.62), y3 = y2 + Math.max(5.5, h * 0.2);
    nave(p, { hw: 6.1, f1: 9.4, H, col, rh: 5.6 }); p.wall([-6.1, 9.45], [6.1, 9.45], 0, H, L.PLASTER, col); p.trim([-6.1, 9.45], [6.1, 9.45], 0, 12.2, 0, 0.9, 0, 0.12, L.PLASTER, FOOT); for (const u of [-5.7, 5.7]) p.box(u - 0.45, u + 0.45, 9.4, 9.58, 0.9, H, L.PLASTER, WHITE); p.box(-6.5, 6.5, 9.1, 9.85, H - 0.1, H + 0.35, L.PLASTER, WHITE, { bottom: true }); for (const s of [-1, 1]) volute(p, s * 6.0, s * 2.6, 9.7, H + 0.35, 4.6, col, WHITE);
    shaft(p, -t, t, f - 5.5, f, -4.5, y1, L.PLASTER, col, [door(1.9, 3.1), { w: 1.7, y: 4.4, h: 3.1, k: W.CHURCH, arch: 'round', dep: 0.35, only: 'F' }]); p.trim([-t, f], [t, f], 0, 2 * t, 0, 0.9, 0, 0.06, L.PLASTER, FOOT); hood(p, [-t, f], [t, f], t, 1.7, 4.4, 3.1, WHITE); corners(p, -t, t, f - 5.5, f, 0.9, y1); cornice(p, -t, t, f - 5.5, f, y1, WHITE, 0.45, 0.7);
    shaft(p, -t, t, f - 5.5, f, y1 + 0.7, y2, L.PLASTER, col, [{ w: 1.35, y: (y1 + y2) / 2 - 0.5, h: 1.25, k: 0, lay: L.LOUVER, dep: 0.2 }]); corners(p, -t, t, f - 5.5, f, y1 + 0.7, y2); p.trim([-t, f], [t, f], t - 0.85, t + 0.85, (y1 + y2) / 2 + 0.8, (y1 + y2) / 2 + 1, 0, 0.1, L.PLASTER, WHITE); cornice(p, -t, t, f - 5.5, f, y2, WHITE, 0.2, 0.4);
    shaft(p, -t, t, f - 5.5, f, y2 + 0.4, y3, L.PLASTER, col, [{ w: 1.5, y: y2 + 1.1, h: 2.9, k: 0, lay: L.LOUVER, arch: 'round', dep: 0.25 }]); corners(p, -t, t, f - 5.5, f, y2 + 0.4, y3); for (const [A, B] of [[[-t, f], [t, f]], [[t, f], [t, f - 5.5]], [[-t, f - 5.5], [-t, f]]]) hood(p, A, B, t, 1.5, y2 + 1.1, 2.9, WHITE); cornice(p, -t, t, f - 5.5, f, y3, WHITE, 0.45, 0.75);
    cap(p, 0, f - 2.75, y3 + 0.75, t + 0.25, o.tip === 'cone' ? h * 0.3 : 0); steps(p, 1.5, f, 0);
  },
  /** Kéttornyú barokk templom ívelt oromzattal, órákkal, karcsú sisakokkal. */
  barokk(p, o) {
    const { col, h } = o, H = 11, f = 12.5, c = 5, t = 2, y2 = Math.max(16.5, h * 0.5), y3 = y2 + 5.4, fc = f - 0.7;
    nave(p, { hw: 6.3, f1: 9.5, H, col, rh: 6, foot: rgb(0xc9bda8) });
    shaft(p, -3.1, 3.1, 8.9, fc, -4.5, H, L.PLASTER, col, [door(2, 3.4), { w: 2, y: 5, h: 4.4, k: W.CHURCH, arch: 'round', dep: 0.4, only: 'F' }], 'BRL'); for (const u of [-2.75, -1.75, 1.75, 2.75]) p.box(u - 0.3, u + 0.3, fc, fc + 0.16, 0, H - 0.3, L.PLASTER, WHITE); hood(p, [-3.1, fc], [3.1, fc], 3.1, 2, 5, 4.4, WHITE); hood(p, [-3.1, fc], [3.1, fc], 3.1, 2, 0.02, 3.6, WHITE); cornice(p, -3.05, 3.05, 9.2, fc + 0.1, H - 0.3, WHITE, 0.3, 0.7);
    shaft(p, -1.75, 1.75, fc - 0.62, fc - 0.05, H + 0.4, H + 5.2, L.PLASTER, col, [{ w: 1.3, y: H + 1.3, h: 2.3, k: W.CHURCH, arch: 'round', dep: 0.2, only: 'F' }]); for (const s of [-1, 1]) volute(p, s * 3.1, s * 1.7, fc - 0.05, H + 0.4, 3.6, col, WHITE); for (const s of [-1, 1]) p.beam([s * 2.1, fc - 0.32, H + 5.15], [0, fc - 0.32, H + 6.5], 0.38, WHITE, L.PLASTER); if (p.g) p.g.poly([p.P(-1.8, fc - 0.05, H + 5.15), p.P(1.8, fc - 0.05, H + 5.15), p.P(0, fc - 0.05, H + 6.4)], [[0, 0], [0.9, 0], [0.45, 0.3]], L.PLASTER, col); cross(p, 0, fc - 0.3, H + 6.7, 0.8);
    for (const s of [-1, 1]) { const a = s * c - t, b = s * c + t; shaft(p, a, b, f - 4, f, -4.5, H, L.PLASTER, col, [{ w: 1, y: 2, h: 1.5, k: W.TALL, dep: 0.25, only: 'FRL' }, { w: 1.1, y: 0, h: 0, k: 0 }]); p.box(a - 0.12, b + 0.12, f - 4.1, f + 0.12, -4.5, 0.9, L.STONE, rgb(0xd9cfbd)); corners(p, a, b, f - 4, f, 0.9, H, WHITE, 0.6); p.trim([a, f], [b, f], t - 0.55, t + 0.55, 6, 8.2, 0, 0.07, L.PLASTER, WHITE); cornice(p, a, b, f - 4, f, H, WHITE, 0.35, 0.65);
      shaft(p, a, b, f - 4, f, H + 0.65, y2, L.PLASTER, col, [{ w: 1.25, y: (H + y2) / 2 - 0.3, h: 1.25, k: W.ROSE, arch: 'circle', dep: 0.12 }]); corners(p, a, b, f - 4, f, H + 0.65, y2, WHITE, 0.5); cornice(p, a, b, f - 4, f, y2, WHITE, 0.25, 0.45);
      shaft(p, a, b, f - 4, f, y2 + 0.45, y3, L.PLASTER, col, [{ w: 1.35, y: y2 + 0.9, h: 2.7, k: 0, lay: L.LOUVER, arch: 'round', dep: 0.25 }]); corners(p, a, b, f - 4, f, y2 + 0.45, y3, WHITE, 0.45); for (const [A, B] of [[[a, f], [b, f]], [[b, f], [b, f - 4]], [[a, f - 4], [a, f]]]) { hood(p, A, B, t, 1.35, y2 + 0.9, 2.7, WHITE); clock(p, A, B, t, y3 - 0.65); } cornice(p, a, b, f - 4, f, y3 + 0.1, WHITE, 0.32, 0.55);
      if (o.tip === 'dome') cap(p, s * c, f - 2, y3 + 0.65, t + 0.2, 0); else { p.cyl(s * c, f - 2, y3 + 0.6, y3 + 1.6, t + 0.15, t * 0.78, 8, L.SLATE, GREY); p.cyl(s * c, f - 2, y3 + 1.6, Math.max(y3 + 9, h), t * 0.78, 0.05, 8, L.SLATE, GREY); p.cyl(s * c, f - 2, h - 0.2, h + 0.4, 0.26, 0.26, 8, L.PLAIN, GOLD); cross(p, s * c, f - 2, Math.max(y3 + 9, h) + 0.3, 0.9); } }
    steps(p, 1.9, fc, 0);
  },
  /** Neogótikus templom: csúcsívek, rózsaablak, meredek sötét sisakok, fiatornyok. */
  gotika(p, o) {
    const { col, h, lay = L.STONE } = o, H = 11.5, f = 12.5, c = 5, t = 2, y2 = Math.max(17, h * 0.46), y3 = y2 + 6, fc = f - 0.9, TR = o.trim || rgb(0xf0ebdf), sl = { layer: L.SLATE, col: rgb(0xb4b0b0) };
    nave(p, { hw: 6.3, f1: 9.5, H, col, lay, rh: 8.2, arch: 'gothic', trim: TR, roof: sl, foot: rgb(0xb9ae9b), buttress: true });
    shaft(p, -3.1, 3.1, 8.9, fc, -4.5, H + 0.4, lay, col, [door(2.1, 3.9), { w: 3.3, y: 6.3, h: 3.3, k: W.ROSE, arch: 'circle', dep: 0.35, only: 'F' }], 'BRL'); if (p.g) { p.g.poly([p.P(-3.1, fc, H + 0.4), p.P(3.1, fc, H + 0.4), p.P(0, fc, H + 6.2)], [[0, 0], [0.78, 0], [0.39, 0.72]], lay, col); } for (const s of [-1, 1]) p.beam([s * 3.2, fc - 0.1, H + 0.4], [0, fc - 0.1, H + 6.4], 0.28, TR, L.PLASTER); cross(p, 0, fc - 0.1, H + 6.6, 0.8, TR); p.wall([-0.6, fc + 0.06], [0.6, fc + 0.06], H + 1.2, H + 3.6, lay, col, [{ t: 0.6, w: 0.75, y: H + 1.3, h: 2, k: W.CHURCH, arch: 'gothic', dep: 0.05 }], { back: 0.05 });
    // kapuzat: egymásba ölelkező csúcsívek, felettük oromzat
    for (const d of [0, 0.3, 0.6]) hood(p, [-3.1, fc + 0.1 + d * 0.4], [3.1, fc + 0.1 + d * 0.4], 3.1, 2.1 + d * 1.5, 0.02, 4.1 + d * 1.3, TR, true); for (const s of [-1, 1]) p.beam([s * 2.3, fc + 0.4, 3.2], [0, fc + 0.4, 6.1], 0.2, TR, L.PLASTER); p.trim([-3.1, fc], [3.1, fc], 0, 6.2, H - 0.1, H + 0.35, 0, 0.18, L.PLASTER, TR);
    for (const s of [-1, 1]) { const a = s * c - t, b = s * c + t, op = (y, hh, w = 1.05) => ({ w, y, h: hh, k: 0, lay: L.LOUVER, arch: 'gothic', dep: 0.3 }); shaft(p, a, b, f - 4, f, -4.5, H, lay, col, [{ w: 0.9, y: 4.4, h: 4, k: W.CHURCH, arch: 'gothic', dep: 0.3, only: 'FRL' }]); p.box(a - 0.15, b + 0.15, f - 4.1, f + 0.15, -4.5, 1.1, L.STONE, rgb(0xc4b9a6)); corners(p, a, b, f - 4, f, 0, H, col, 0.62, 0.28); cornice(p, a, b, f - 4, f, H, TR, 0.3, 0.4);
      shaft(p, a, b, f - 4, f, H + 0.4, y2, lay, col, [{ w: 0.55, y: (H + y2) / 2 - 0.9, h: 2.1, k: W.CHURCH, arch: 'gothic', dep: 0.25 }]); corners(p, a, b, f - 4, f, H + 0.4, y2, col, 0.5, 0.18); cornice(p, a, b, f - 4, f, y2, TR, 0.25, 0.35);
      shaft(p, a, b, f - 4, f, y2 + 0.35, y3, lay, col, [op(y2 + 0.7, 3.7)]); corners(p, a, b, f - 4, f, y2 + 0.35, y3 + 0.5, col, 0.42, 0.1); for (const [A, B] of [[[a, f], [b, f]], [[b, f], [b, f - 4]], [[a, f - 4], [a, f]]]) { hood(p, A, B, t, 1.05, y2 + 0.7, 3.7, TR, true); clock(p, A, B, t, y3 - 0.75); } for (const [A, B] of [[[a, f + 0.02], [b, f + 0.02]], [[b + 0.02, f], [b + 0.02, f - 4]], [[b, f - 4.02], [a, f - 4.02]], [[a - 0.02, f - 4], [a - 0.02, f]]]) if (p.g) { const du = B[0] - A[0], df = B[1] - A[1]; p.g.poly([p.P(A[0], A[1], y3), p.P(B[0], B[1], y3), p.P(A[0] + du / 2, A[1] + df / 2, y3 + 2.6)], [[0, 0], [1, 0], [0.5, 0.65]], lay, col); }
      for (const [x, z] of [[a, f], [b, f], [a, f - 4], [b, f - 4]]) { p.box(x - 0.3, x + 0.3, z - 0.3, z + 0.3, y3 - 0.4, y3 + 1.4, lay, col); p.cyl(x, z, y3 + 1.4, y3 + 3.8, 0.4, 0.03, 4, L.PLASTER, TR); } p.box(a, b, f - 4, f, y3 - 0.15, y3 + 0.05, L.PLASTER, TR); p.cyl(s * c, f - 2, y3 + 0.05, h, t * 0.97, 0.05, 8, L.SLATE, DARK); cross(p, s * c, f - 2, h - 0.1, 1); }
    steps(p, 2.1, fc + 0.3, 0);
  },
};
/** Rézsisak (hagyma) vagy csúcsos toronysisak kereszttel. */
function cap(p, u, f, y, r, spire) {
  if (spire) { p.cyl(u, f, y, y + 1.2, r * 1.12, r * 0.72, 8, L.SLATE, GREY); p.cyl(u, f, y + 1.2, y + spire, r * 0.72, 0.05, 8, L.SLATE, GREY); cross(p, u, f, y + spire - 0.1, 0.9); return; }
  const S = [[0, 1.16], [0.35, 1.02], [0.7, 0.86], [1.3, 0.84], [1.9, 0.74], [2.4, 0.55], [2.7, 0.3], [2.85, 0.12]]; for (let i = 0; i < S.length - 1; i++) p.cyl(u, f, y + S[i][0] * r * 0.42, y + S[i + 1][0] * r * 0.42, r * S[i][1], r * S[i + 1][1], 14, L.PLAIN, COPPER); const t = y + 2.85 * r * 0.42; p.cyl(u, f, t, t + 0.6, 0.22, 0.22, 8, L.PLAIN, GOLD); cross(p, u, f, t + 0.5, 0.95);
}
function clock(p, A, B, t, y) { const l = len(A, B), du = (B[0] - A[0]) / l, df = (B[1] - A[1]) / l, r = 0.62, P = (x) => [A[0] + du * (t + x) - df * 0.1, A[1] + df * (t + x) + du * 0.1]; p.wall(P(-r), P(r), y - r, y + r, L.PLASTER, WHITE, [{ t: r, w: 2 * r, y: y - r, h: 2 * r, k: W.CLOCK, dep: 0 }], { back: 0.05 }); }

export function emitChurch(gb, o) { STYLE[o.st](new Pen(gb, o.x, o.z, o.y + 0.7, Math.cos(o.rot), Math.sin(o.rot), 5), o); }
