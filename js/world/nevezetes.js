// Budapest híres épületei, valódi méretben (méterben), saját rajzolással.
// Az épületrajzoló (pen.js) tengelyei: u a homlokzat mentén, f a homlokzat felé, y felfelé.
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';
import { Pen } from './pen.js';

const WHITE = [1, 1, 1], GOLD = rgb(0xe0b040), DARK = rgb(0x3a352e), len = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1]);

/** Forgástest: prof = [[sugár, magasság], …]; ribs: kiálló bordák száma. */
function lathe(p, u, f, prof, seg, layer, col, ribs = 0, ribCol = WHITE, rr = 0.3) {
  for (let i = 1; i < prof.length; i++) p.cyl(u, f, prof[i - 1][1], prof[i][1], prof[i - 1][0], Math.max(0.01, prof[i][0]), seg, layer, col, { ur: Math.max(2, Math.round(prof[0][0])), vr: Math.abs(prof[i][1] - prof[i - 1][1]) / 4 });
  for (let k = 0; k < ribs; k++) { const a = (k / ribs) * 6.2832, c = Math.cos(a), s = Math.sin(a); for (let i = 1; i < prof.length; i++) p.beam([u + c * prof[i - 1][0], f + s * prof[i - 1][0], prof[i - 1][1]], [u + c * prof[i][0], f + s * prof[i][0], prof[i][1]], rr, ribCol, L.PLASTER); }
}
/** Tömb négy fala szabályos ablaktengelyekkel. rows: [{y, h, w, k, arch}]; pil: falpillér a tengelyek közt; pin: fiatorony a pillérek fölött. */
function block(p, u0, u1, f0, f1, y0, y1, col, o = {}) {
  const { bay = 4.6, rows = [], pil = 0, pin = 0, trim = WHITE, lay = L.PLASTER, skip = '', cor = 0.7, bands = [], dep = 0.35 } = o;
  for (const [k, A, B] of [['F', [u0, f1], [u1, f1]], ['R', [u1, f1], [u1, f0]], ['B', [u1, f0], [u0, f0]], ['L', [u0, f0], [u0, f1]]]) {
    if (skip.includes(k)) continue; const l = len(A, B), n = Math.max(1, Math.round((l - 1) / bay)), b = l / n, ops = [], du = (B[0] - A[0]) / l, df = (B[1] - A[1]) / l;
    for (const r of rows) if (!r.only || r.only.includes(k)) for (let i = 0; i < n; i++) ops.push({ dep, ...r, t: (i + 0.5) * b, w: Math.min(r.w, b * 0.72) });
    p.wall(A, B, y0, y1, lay, col, ops, { back: Math.max(0.7, ...ops.map((q) => q.dep + 0.15)) }); for (const y of bands) p.trim(A, B, 0, l, y, y + 0.35, 0, 0.18, L.PLASTER, trim);
    if (pil) for (let i = 0; i <= n; i++) { const t = Math.min(l - pil / 2, Math.max(pil / 2, i * b)); p.trim(A, B, t - pil / 2, t + pil / 2, y0, y1, 0, pil * 0.55, L.PLASTER, trim); if (pin) { const u = A[0] + du * t - df * pil * 0.2, f = A[1] + df * t + du * pil * 0.2; p.cyl(u, f, y1, y1 + pin * 0.42, pil * 0.42, pil * 0.4, 4, L.PLASTER, trim); p.cyl(u, f, y1 + pin * 0.42, y1 + pin, pil * 0.55, 0.02, 4, L.PLASTER, trim); } }
    if (cor) { p.trim(A, B, -0.2, l + 0.2, y1 - cor, y1 - cor * 0.4, 0, cor * 0.45, L.PLASTER, trim); p.trim(A, B, -0.35, l + 0.35, y1 - cor * 0.4, y1, 0, cor * 0.8, L.PLASTER, trim); }
  }
  }
/** Nyolcszögű torony ablakokkal, párkánnyal, fiatornyokkal és hegyes sisakkal. */
function turret(p, u, f, r, y0, y1, h, col, tip, o = {}) {
  p.cyl(u, f, y0, y1, r, r, 8, L.PLASTER, col); const a = r * 0.924 + 0.17;
  for (let q = 0; q < 8; q++) { const t = (q + 0.5) * 0.7854, c = Math.cos(t), s = Math.sin(t), A = [u + c * a + s * 0.5 * r * 0.75, f + s * a - c * 0.5 * r * 0.75], B = [u + c * a - s * 0.5 * r * 0.75, f + s * a + c * 0.5 * r * 0.75]; for (const [y, hh] of o.win || []) p.wall(B, A, y, y + hh, L.PLASTER, col, [{ t: r * 0.375, w: r * 0.36, y: y + 0.2, h: hh - 0.4, k: W.CHURCH, arch: 'gothic', dep: 0.14 }], { back: 0.16 }); }
  p.cyl(u, f, y1, y1 + 0.5, r * 1.14, r * 1.18, 8, L.PLASTER, WHITE, { cap: true }); if (o.pins !== false) for (let q = 0; q < 8; q++) { const t = q * 0.7854, c = u + Math.cos(t) * r * 1.02, s = f + Math.sin(t) * r * 1.02; p.cyl(c, s, y1 + 0.5, y1 + h * 0.13, r * 0.11, r * 0.11, 4, L.PLASTER, WHITE); p.cyl(c, s, y1 + h * 0.13, y1 + h * 0.27, r * 0.15, 0.02, 4, L.PLASTER, WHITE); }
  p.cyl(u, f, y1 + 0.5, y1 + h * 0.16, r * 0.98, r * 0.66, 8, L.SLATE, tip); p.cyl(u, f, y1 + h * 0.16, y1 + h, r * 0.66, 0.04, 8, L.SLATE, tip); p.beam([u, f, y1 + h - 0.2], [u, f, y1 + h + 1.3], 0.07, GOLD);
}
const front = (gb, o, dir) => { const c = Math.cos(o.rot), s = Math.sin(o.rot), [fx, fz] = { '+v': [-s, c], '-v': [s, -c], '+u': [c, s], '-u': [-c, -s] }[dir]; return new Pen(gb, o.x, o.z, o.y, fx, fz, 7); };
const cross = (p, u, f, y, s = 1) => { p.beam([u, f, y], [u, f, y + 2.4 * s], 0.11 * s, GOLD); p.beam([u - 0.7 * s, f, y + 1.6 * s], [u + 0.7 * s, f, y + 1.6 * s], 0.11 * s, GOLD); };

export const NEVEZETES = {
  /** Országház: 260 m hosszú neogótikus palota, 96 m magas bordás kupolával; f a Duna felé. */
  parliament(gb, o) {
    const p = front(gb, o, '+v'), S = rgb(0xe8dfca), T = rgb(0xf3ecdc), R = rgb(0x8f8078), D = rgb(0x6d5f5c), g = 'gothic', C = W.CHURCH;
    const rows = (b = 0) => [{ y: 1.4 + b, h: 4.3, w: 2.5, k: C, arch: g }, { y: 7.6 + b, h: 4.6, w: 2.1, k: C, arch: g }, { y: 13.8 + b, h: 4.4, w: 2.1, k: C, arch: g }];
    const roof = (u0, u1, f0, f1, y, h, inset) => p.hip(u0, u1, f0, f1, y, h, { layer: L.TILE, col: R, fascia: T, over: 0.3, inset });
    p.box(-131, 131, -30, 31, -8, 0.05, L.STONE, S); // lábazat a rakpart felé
    for (const s of [-1, 1]) {
      const a = (x, y) => (s > 0 ? [x, y] : [-y, -x]), B = (x, y, f0, f1, H, op) => block(p, ...a(x, y), f0, f1, 0, H, S, { bay: 4.4, pil: 0.9, pin: 4.2, trim: T, bands: [6.6, 12.8], rows: rows(), ...op });
      B(20, 46, -15, 17, 20.5); roof(...a(20, 46), -15, 17, 20.5, 11, 4); // összekötő szárny
      B(46, 78, -21, 21, 27, { rows: [...rows(), { y: 19.8, h: 5, w: 2.2, k: C, arch: g }], bands: [6.6, 12.8, 19] }); roof(...a(46, 78), -21, 21, 27, 15, 13); // ülésterem
      B(78, 112, -15, 17, 20.5); roof(...a(78, 112), -15, 17, 20.5, 11, 4);
      B(112, 131, -22, 24, 22.5); roof(...a(112, 131), -22, 24, 22.5, 11.5, 9);
      for (const u of [46, 78]) for (const f of [-21, 21]) turret(p, s * u, f, 2.5, 0, 31, 18, S, D, { win: [[20, 4.6], [25.4, 4.6]] });
      for (const f of [-22, 24]) turret(p, s * 131, f, 2.7, 0, 27, 19, S, D, { win: [[14, 5], [21, 5]] });
      for (const u of [30, 95]) for (const f of [-15, 17]) { p.box(s * u - 1.6, s * u + 1.6, f - 0.6 * Math.sign(f), f + 0.5 * Math.sign(f) + 0.01, 20.5, 25, L.PLASTER, S); p.cyl(s * u, f, 25, 30, 1.9, 0.03, 4, L.SLATE, D); }
      p.beam([s * 62, 0, 41.5], [s * 62, 0, 52], 0.5, T, L.PLASTER); p.cyl(s * 62, 0, 41, 45.5, 1.5, 1.5, 8, L.PLASTER, T); p.cyl(s * 62, 0, 45.5, 55, 1.8, 0.03, 8, L.SLATE, D);
      for (const f of [-29, 31]) turret(p, s * 20, f, 3.1, 0, 36, 24, S, D, { win: [[16, 5], [23, 5.5], [30, 5]] }); // a főhomlokzat két-két magas tornya
    }
    block(p, -20, 20, -29, 31, 0, 27, S, { bay: 4.4, pil: 0.9, pin: 4.6, trim: T, bands: [6.6, 12.8, 19], rows: [...rows(), { y: 19.8, h: 5.2, w: 2.3, k: C, arch: g }] }); for (const [f0, f1] of [[-29, -10], [10, 31]]) p.hip(-20, 20, f0, f1, 27, 13, { axis: 'f', layer: L.TILE, col: R, fascia: T, over: 0.3, inset: 9 });
    p.box(-20, 20, -12, 12, 26, 27.6, L.SLATE, R); for (const [f, s] of [[-29.6, -1], [31.6, 1]]) for (let i = -2; i <= 2; i++) p.box(i * 5.2 - 0.5, i * 5.2 + 0.5, Math.min(f, f + s * 3), Math.max(f, f + s * 3), -8, 7, L.PLASTER, T); // kapuelőépítmény
    p.box(-12, 12, -33.5, -29, 6.6, 7.6, L.PLASTER, T); p.box(-12, 12, 31, 35.5, 6.6, 7.6, L.PLASTER, T); p.stairs(-9, 9, -33.5 + 0, 0, 0);
    // kupoladob tizenhat oldallal, támpillérekkel és fiatornyokkal
    p.cyl(0, 0, 27, 32, 17.5, 16.5, 16, L.PLASTER, S, { cap: true }); p.cyl(0, 0, 32, 47, 12.6, 12.6, 16, L.PLASTER, S);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.2832, b = a + 0.19635, c = Math.cos(a), s = Math.sin(a), n = 12.6 * 0.981 + 0.15, C2 = Math.cos(b), S2 = Math.sin(b), A = [C2 * n + S2 * 1.9, S2 * n - C2 * 1.9], B = [C2 * n - S2 * 1.9, S2 * n + C2 * 1.9]; p.wall(B, A, 33, 46, L.PLASTER, S, [{ t: 1.9, w: 2.1, y: 34.5, h: 9.5, k: C, arch: g, dep: 0.12 }], { back: 0.14 });
      p.beam([c * 12.9, s * 12.9, 30], [c * 12.9, s * 12.9, 48], 0.62, T, L.PLASTER); p.beam([c * 16.4, s * 16.4, 31], [c * 16.4, s * 16.4, 41], 0.6, T, L.PLASTER); p.beam([c * 16.4, s * 16.4, 40], [c * 13, s * 13, 45], 0.35, T, L.PLASTER); p.cyl(c * 16.4, s * 16.4, 41, 46.5, 0.8, 0.03, 4, L.PLASTER, T); p.cyl(c * 12.9, s * 12.9, 48, 54.5, 0.85, 0.03, 4, L.PLASTER, T);
    }
    p.cyl(0, 0, 47, 48.2, 13.3, 13.3, 16, L.PLASTER, T, { cap: true });
    lathe(p, 0, 0, [[12.2, 48.2], [12, 51.5], [11.2, 55.5], [9.8, 60], [7.7, 64.5], [5.1, 68.5], [2.7, 71.5]], 16, L.TILE, R, 16, T, 0.26);
    p.cyl(0, 0, 71.3, 77, 2.3, 2.1, 8, L.PLASTER, T); for (let k = 0; k < 8; k++) { const a = k * 0.7854; p.cyl(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 71.5, 79.5, 0.32, 0.03, 4, L.PLASTER, T); } p.cyl(0, 0, 77, 78, 2.7, 2.7, 8, L.PLASTER, T, { cap: true }); p.cyl(0, 0, 78, 94.5, 2.1, 0.05, 8, L.SLATE, D); p.beam([0, 0, 94], [0, 0, 97], 0.14, GOLD);
  },

  /** Szent István-bazilika: két harangtorony, oszlopos homlokzat, 96 m magas kupola; f a tér felé. */
  basilica(gb, o) {
    const p = front(gb, o, '+u'), S = rgb(0xd3c5a6), T = rgb(0xe6dbc3), G = rgb(0x7f958a), ro = 'round', C = W.CHURCH, tall = [{ y: 3, h: 7.5, w: 2.6, k: C, arch: ro }, { y: 14.5, h: 6, w: 2.4, k: C, arch: ro }];
    p.box(-27, 27, -42, 40, -4, 0.6, L.STONE, S); block(p, -14, 14, -40, 30, 0, 27, S, { bay: 8, rows: tall, pil: 1.2, trim: T, bands: [12.6], cor: 1.3 }); block(p, -26, 26, -14, 14, 0, 27, S, { bay: 8, rows: tall, pil: 1.2, trim: T, bands: [12.6], cor: 1.3 });
    p.gable(-14, 14, -40, 30, 27, 6.5, { axis: 'f', layer: L.PLAIN, col: G, over: 0.5, rake: 0.2, wall: L.PLASTER, wallCol: S, fascia: T }); p.gable(-26, 26, -14, 14, 27, 6.5, { axis: 'u', layer: L.PLAIN, col: G, over: 0.5, rake: 0.2, wall: L.PLASTER, wallCol: S, fascia: T });
    for (const [u, f] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) block(p, u - 6.5, u + 6.5, f - 7, f + 7, 0, 21, S, { bay: 6.5, rows: tall.map((q) => ({ ...q, h: q.h * 0.8 })), pil: 0.9, trim: T, bands: [12.6], cor: 1 });
    p.cyl(0, -40, 0, 20, 9, 9, 16, L.PLASTER, S); p.cyl(0, -40, 20, 21, 9.6, 9.6, 16, L.PLASTER, T, { cap: true }); lathe(p, 0, -40, [[9.2, 21], [7.6, 25], [4.4, 27.6], [0, 28.6]], 16, L.PLAIN, G); // szentély
    // homlokzat: nagy diadalív, oszlopok, timpanon
    block(p, -13, 13, 30, 37, 0, 27.5, S, { skip: 'B', bay: 26, rows: [{ y: 0.6, h: 16.5, w: 9.5, k: C, arch: ro, only: 'F', dep: 1.6 }], trim: T, cor: 1.4 });
    p.box(-2, 2, 35.5, 35.75, 0.6, 7.6, L.WOOD, rgb(0x5a3c24)); for (const u of [-11.4, -7.4, 7.4, 11.4]) { p.cyl(u, 38, 0.6, 1.8, 1.25, 1.25, 12, L.PLASTER, T, { cap: true }); p.cyl(u, 38, 1.8, 17.5, 0.95, 0.82, 14, L.PLASTER, T); p.box(u - 1.2, u + 1.2, 36.8, 39.2, 17.5, 19, L.PLASTER, T, { bottom: true }); } p.box(-13.4, 13.4, 36.6, 39.6, 19, 21, L.PLASTER, T, { bottom: true });
    p.gable(-13.6, 13.6, 30, 39.2, 27.5, 7, { axis: 'f', layer: L.PLAIN, col: G, over: 0.5, rake: 0.4, wall: L.PLASTER, wallCol: T, fascia: T }); for (let i = -6; i <= 6; i++) { const h = 4.6 * (1 - Math.abs(i) / 7.5); p.cyl(i * 1.6, 39.35, 28, 28 + h, 0.42, 0.24, 6, L.PLASTER, S); p.cyl(i * 1.6, 39.35, 28 + h, 28.6 + h, 0.28, 0.2, 6, L.PLASTER, S); } // domborműves oromzat
    for (let i = 0; i < 8; i++) p.box(-14 - (7 - i) * 0.5, 14 + (7 - i) * 0.5, 36, 39.8 + (7 - i) * 0.55, -4, 0.6 - (7 - i) * 0.16, L.STONE, T);
    for (const s of [-1, 1]) { // harangtornyok
      const u = s * 20.5; block(p, u - 6, u + 6, 25, 37, 0, 28, S, { bay: 12, rows: [{ y: 3, h: 6.5, w: 2.8, k: C, arch: ro }, { y: 15.5, h: 6.5, w: 2.8, k: C, arch: ro }], pil: 1.3, trim: T, bands: [12.6], cor: 1.3 }); block(p, u - 5.4, u + 5.4, 25.6, 36.4, 28, 46, S, { bay: 10.8, rows: [{ y: 32, h: 9.5, w: 3.4, k: 0, lay: L.LOUVER, arch: ro }], pil: 1.2, trim: T, cor: 1.4 });
      for (const a of [-4.8, 4.8]) for (const b of [26.2, 35.8]) p.cyl(u + a, b, 46, 49.5, 0.7, 0.1, 6, L.PLASTER, T); p.cyl(u, 31, 46, 49, 5, 5, 16, L.PLASTER, S); lathe(p, u, 31, [[5.2, 49], [5, 51.5], [4, 54.4], [2.4, 56.4], [1.1, 57.2]], 16, L.PLAIN, G, 8, T, 0.14); p.cyl(u, 31, 57, 60, 1, 0.95, 8, L.PLASTER, T); p.cyl(u, 31, 60, 63.5, 1.2, 0.03, 8, L.PLAIN, G); cross(p, u, 31, 63.2, 0.9);
    }
    // kupola: oszlopsoros dob, bordás héj, laterna
    block(p, -13.4, 13.4, -13.4, 13.4, 27, 35, S, { bay: 9, rows: [], trim: T, cor: 1 }); p.cyl(0, 0, 35, 51, 11, 11, 24, L.PLASTER, S); for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832, c = Math.cos(a), s = Math.sin(a), b = a + 0.1309, n = 11.04, A = [Math.cos(b) * n + Math.sin(b), Math.sin(b) * n - Math.cos(b)], B = [Math.cos(b) * n - Math.sin(b), Math.sin(b) * n + Math.cos(b)]; p.cyl(c * 12.6, s * 12.6, 36, 47.5, 0.52, 0.46, 8, L.PLASTER, T); if (k % 2) p.wall(B, A, 37, 47, L.PLASTER, S, [{ t: 1, w: 1.5, y: 38.5, h: 6.5, k: C, arch: ro, dep: 0.1 }], { back: 0.12 }); }
    p.cyl(0, 0, 35, 36, 13.4, 13.4, 24, L.PLASTER, T, { cap: true }); p.cyl(0, 0, 47.5, 49.4, 13.4, 13.6, 24, L.PLASTER, T, { cap: true }); p.cyl(0, 0, 51, 52, 11.5, 11.5, 24, L.PLASTER, T, { cap: true });
    lathe(p, 0, 0, [[11.2, 52], [11, 56], [10.2, 60.5], [8.7, 65], [6.4, 69], [3.6, 72], [2.2, 73]], 24, L.PLAIN, G, 12, rgb(0xa8b8ae), 0.24); p.cyl(0, 0, 72.8, 74, 2.9, 2.9, 12, L.PLASTER, T, { cap: true }); for (let k = 0; k < 8; k++) { const a = k * 0.7854; p.cyl(Math.cos(a) * 2, Math.sin(a) * 2, 74, 80, 0.3, 0.28, 6, L.PLASTER, T); } p.cyl(0, 0, 74, 80, 1.4, 1.4, 8, L.PLASTER, S); p.cyl(0, 0, 80, 81, 2.7, 2.7, 12, L.PLASTER, T, { cap: true }); lathe(p, 0, 0, [[2.3, 81], [1.9, 83.5], [0.8, 85.8], [0.3, 88]], 12, L.PLAIN, G); p.cyl(0, 0, 88, 89.4, 0.7, 0.7, 8, L.PLAIN, GOLD, { cap: true }); cross(p, 0, 0, 89.3, 2);
  },

  /** Budavári Palota: háromszárnyú barokk palota kupolával; f a Duna felé. */
  castle(gb, o) {
    const p = front(gb, o, '-v'), S = rgb(0xe9dfc4), T = rgb(0xf4eddc), G = rgb(0x7d9a8e), rows = [{ y: 2, h: 3, w: 1.7, k: W.TALL }, { y: 7, h: 3.6, w: 1.7, k: W.TALL }, { y: 12.4, h: 3, w: 1.6, k: W.TALL }], opt = { bay: 5, rows, pil: 0.7, trim: T, bands: [5.9], cor: 1.1 };
    p.box(-124, 124, -34, 30, -34, 0.02, L.STONE, rgb(0xcdbf9f), { top: L.PAVER, topCol: rgb(0xb9b2a6) }); for (let i = -12; i <= 12; i++) p.box(i * 10 - 1, i * 10 + 1, 30, 31.6, -34, -1.5, L.STONE, rgb(0xc4b594)); for (let i = -61; i <= 61; i++) p.box(i * 2 - 0.2, i * 2 + 0.2, 29.2, 29.6, 0, 1, L.PLASTER, T, { noTop: true }); p.box(-124, 124, 29, 29.8, 1, 1.25, L.PLASTER, T); // támfal és mellvéd
    const wing = (u0, u1, f0, f1, H, h) => { block(p, u0, u1, f0, f1, 0, H, S, opt); p.hip(u0, u1, f0, f1, H, h, { layer: L.PLAIN, col: G, fascia: T, over: 0.4, inset: Math.min(u1 - u0, f1 - f0) * 0.4 }); };
    for (const s of [-1, 1]) { const a = (x, y) => (s > 0 ? [x, y] : [-y, -x]); wing(...a(17, 92), -7, 10, 17.5, 7); wing(...a(92, 116), -30, 18, 19, 8.5); wing(...a(44, 58), -9, 14, 20, 7.5); for (let i = 0; i < 9; i++) { const u = s * (22 + i * 7.6); p.box(u - 0.8, u + 0.8, 8.6, 9.8, 19.4, 22, L.PLASTER, T); p.hip(u - 1, u + 1, 7.4, 10, 22, 1.2, { layer: L.PLAIN, col: G, fascia: T, over: 0.15 }); } }
    block(p, -17, 17, -11, 16, 0, 23, S, { ...opt, rows: [rows[0], { y: 7.4, h: 9.5, w: 2.4, k: W.CHURCH, arch: 'round' }], cor: 1.5 }); for (let i = -3; i <= 3; i++) if (i) { const u = i * 4.6 - Math.sign(i) * 1.6; p.cyl(u, 18.6, 6, 18.6, 0.85, 0.72, 12, L.PLASTER, T); } p.box(-14, 14, 16, 20, 0, 6, L.PLASTER, S); p.box(-14.4, 14.4, 16, 20.4, 18.6, 20.6, L.PLASTER, T, { bottom: true }); p.gable(-14.4, 14.4, 15, 20.2, 20.6, 4.6, { axis: 'f', layer: L.PLAIN, col: G, over: 0.3, rake: 0.2, wall: L.PLASTER, wallCol: S, fascia: T });
    p.cyl(0, 2, 23, 25, 12.6, 12.4, 24, L.PLASTER, T, { cap: true }); p.cyl(0, 2, 25, 37, 10, 10, 16, L.PLASTER, S); for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832, b = a + 0.19635, A = [Math.cos(b) * 9.96 + Math.sin(b) * 1.3, 2 + Math.sin(b) * 9.96 - Math.cos(b) * 1.3], B = [Math.cos(b) * 9.96 - Math.sin(b) * 1.3, 2 + Math.sin(b) * 9.96 + Math.cos(b) * 1.3]; p.wall(B, A, 26, 36, L.PLASTER, S, [{ t: 1.3, w: 1.7, y: 27.4, h: 7, k: W.CHURCH, arch: 'round', dep: 0.12 }], { back: 0.14 }); p.cyl(Math.cos(a) * 10.9, 2 + Math.sin(a) * 10.9, 25, 36.2, 0.6, 0.52, 8, L.PLASTER, T); }
    p.cyl(0, 2, 36.2, 38, 11.8, 12, 24, L.PLASTER, T, { cap: true }); lathe(p, 0, 2, [[10.6, 38], [10.5, 41], [9.6, 45], [7.6, 48.8], [4.8, 51.4], [2.4, 52.6]], 24, L.PLAIN, G, 12, rgb(0x9fb5aa), 0.22); p.cyl(0, 2, 52.4, 53.2, 3, 3, 12, L.PLASTER, T, { cap: true }); p.cyl(0, 2, 53.2, 57.4, 1.9, 1.8, 8, L.PLASTER, S); lathe(p, 0, 2, [[2.3, 57.4], [1.8, 59.2], [0.6, 60.8], [0.03, 65]], 12, L.PLAIN, G);
    // Savoyai Jenő lovas szobra a teraszon
    p.box(-1.9, 1.9, 22, 26.6, 0, 4.2, L.STONE, T); const B = rgb(0x4f6b5c); p.box(-0.45, 0.45, 22.9, 25.3, 5.6, 6.8, L.PLAIN, B, { bottom: true }); for (const [u, f] of [[-0.3, 23.1], [0.3, 23.1], [-0.3, 25], [0.3, 25]]) p.beam([u, f, 4.2], [u, f, 5.8], 0.13, B); p.beam([0, 25.1, 6.4], [0, 26, 7.9], 0.26, B); p.beam([0, 25.9, 7.9], [0, 26.6, 7.6], 0.18, B); p.beam([0, 24, 6.7], [0, 24, 8.1], 0.32, B); p.cyl(0, 24, 8.1, 8.6, 0.2, 0.17, 8, L.PLAIN, B);
  },

  /** Mátyás-templom: csúcsíves hajó mintás Zsolnay-tetővel és 80 méteres déli toronnyal; f a tér felé. */
  matyas(gb, o) {
    const p = front(gb, o, '+u'), S = rgb(0xece4d2), T = rgb(0xf6f1e5), g = 'gothic', C = W.CHURCH, win = [{ y: 4, h: 9, w: 2.4, k: C, arch: g }], ORANGE = rgb(0xc4803f), BR = rgb(0x6a4030), GR = rgb(0x5d8a5a);
    p.box(-14, 14, -31, 29, -20, 0.3, L.STONE, S); block(p, -7, 7, -22, 27, 0, 19, S, { bay: 6.2, rows: [{ y: 9.5, h: 7.5, w: 2.4, k: C, arch: g }], pil: 1, pin: 4, trim: T }); for (const s of [-1, 1]) block(p, s > 0 ? 7 : -13, s > 0 ? 13 : -7, -20, 23, 0, 12, S, { bay: 6.2, rows: win.map((q) => ({ ...q, h: 6 })), pil: 0.9, pin: 3, trim: T });
    const pat = (u0, u1, f0, f1, y, h) => { p.gable(u0, u1, f0, f1, y, h, { axis: 'f', layer: L.PLAIN, col: ORANGE, over: 0.4, rake: 0.2, wall: L.PLASTER, wallCol: S, fascia: T }); const cu = (u0 + u1) / 2, hw = (u1 - u0) / 2 + 0.4, n = Math.round((f1 - f0) / 3.4); if (!p.g) return; for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (const [q, c] of [[0.3, BR], [0.68, GR]]) { const f = f0 + ((i + 0.5 + (q > 0.5 ? 0.5 : 0)) * (f1 - f0)) / n, at = (d, e) => p.P(cu + s * hw * (1 - q - d), f + e, y + h * (q + d) + 0.09 + (0.4 * h) / hw * 0); if (f > f1 - 1.2) continue; const Q = [at(-0.13, 0), at(0, 1.25), at(0.13, 0), at(0, -1.25)]; if (s > 0) Q.reverse(); p.g.poly(Q, [[0, 0], [0.4, 0.4], [0, 0.8], [-0.4, 0.4]], L.PLAIN, c); } }; // rombuszmintás cserép
    pat(-7, 7, -22, 27, 19, 12); for (const s of [-1, 1]) for (const [y0, y1] of [[12, 16]]) { const a = s * 13.4, b = s * 7; if (p.g) { const q = [p.P(a, 23.2, y0), p.P(a, -20.2, y0), p.P(b, -20.2, y1), p.P(b, 23.2, y1)], v = [[0, 0], [10, 0], [10, 1.8], [0, 1.8]]; if (s < 0) { q.reverse(); v.reverse(); } p.g.poly(q, v, L.PLAIN, ORANGE); } }
    p.cyl(0, -22, 0, 18, 7, 7, 10, L.PLASTER, S); p.cyl(0, -22, 18, 28, 7.5, 0.2, 10, L.PLAIN, ORANGE); for (let k = 0; k < 6; k++) { const a = 3.45 + k * 0.48; p.beam([Math.cos(a) * 7.5, -22 + Math.sin(a) * 7.5, 0], [Math.cos(a) * 7.5, -22 + Math.sin(a) * 7.5, 15], 0.5, T, L.PLASTER); p.cyl(Math.cos(a) * 7.5, -22 + Math.sin(a) * 7.5, 15, 19, 0.6, 0.03, 4, L.PLASTER, T); }
    p.wall([-7, 27.05], [7, 27.05], 0, 19, L.PLASTER, S, [{ t: 7, w: 3.6, y: 0.3, h: 6, k: W.GATE, arch: g, dep: 0.9 }, { t: 7, w: 5.4, y: 9, h: 5.4, k: W.ROSE, arch: 'circle', dep: 0.35 }], { back: 0.3 });
    // déli torony: négyszögű alsó, nyolcszögű felső rész, áttört kősisak
    block(p, 7.5, 16.5, 19, 28, -4, 33, S, { bay: 9, rows: [{ y: 6, h: 7, w: 2.2, k: C, arch: g }, { y: 19, h: 9.5, w: 2.6, k: C, arch: g }], pil: 1.5, pin: 9, trim: T, bands: [15.5, 30.8] }); p.cyl(12, 23.5, 33, 50, 4, 3.9, 8, L.PLASTER, S); for (let q = 0; q < 8; q++) { const t = (q + 0.5) * 0.7854, c = Math.cos(t), s = Math.sin(t), n = 3.85, A = [12 + c * n + s * 1.3, 23.5 + s * n - c * 1.3], B = [12 + c * n - s * 1.3, 23.5 + s * n + c * 1.3]; p.wall(B, A, 35, 49, L.PLASTER, S, [{ t: 1.3, w: 1.4, y: 37, h: 10, k: C, arch: g, dep: 0.12 }], { back: 0.14 }); p.beam([12 + Math.cos(q * 0.7854) * 4.4, 23.5 + Math.sin(q * 0.7854) * 4.4, 33], [12 + Math.cos(q * 0.7854) * 4.4, 23.5 + Math.sin(q * 0.7854) * 4.4, 50], 0.34, T, L.PLASTER); p.cyl(12 + Math.cos(q * 0.7854) * 4.4, 23.5 + Math.sin(q * 0.7854) * 4.4, 50, 56.5, 0.62, 0.03, 4, L.PLASTER, T); }
    lathe(p, 12, 23.5, [[3.8, 50], [2.5, 60], [1.1, 71], [0.12, 79]], 8, L.PLASTER, S, 8, T, 0.2); cross(p, 12, 23.5, 78.8, 0.8); block(p, -15, -8, 20, 27.5, -4, 24, S, { bay: 7, rows: [{ y: 6, h: 6, w: 2, k: C, arch: g }, { y: 16, h: 5.5, w: 2, k: C, arch: g }], pil: 1, trim: T }); p.hip(-15, -8, 20, 27.5, 24, 9, { layer: L.PLAIN, col: ORANGE, fascia: T, over: 0.4 });
  },

  /** Halászbástya: árkádos mellvéd hét kúpos toronnyal a várfalon; f a Duna felé. */
  halasz(gb, o) {
    const p = front(gb, o, '-v'), S = rgb(0xf0e8d8), T = rgb(0xf9f4e8), cone = rgb(0xcfc4ae), wall = rgb(0xd8ccb4);
    p.box(-66, 66, -9, 5, -34, 0.05, L.STONE, wall, { top: L.PAVER, topCol: rgb(0xbfb7a8) });
    const tower = (u, f, r, H, h) => { p.cyl(u, f, -34, 0, r * 1.12, r * 1.04, 12, L.STONE, wall); p.cyl(u, f, 0, H, r, r, 12, L.PLASTER, S); for (const y of [1.2, H * 0.55]) for (let k = 0; k < 6; k++) { const a = k * 1.0472 + 0.2618, n = r * 0.966 + 0.14, A = [u + Math.cos(a) * n + Math.sin(a) * r * 0.25, f + Math.sin(a) * n - Math.cos(a) * r * 0.25], B = [u + Math.cos(a) * n - Math.sin(a) * r * 0.25, f + Math.sin(a) * n + Math.cos(a) * r * 0.25]; p.wall(B, A, y, y + H * 0.36, L.PLASTER, S, [{ t: r * 0.25, w: r * 0.34, y: y + 0.15, h: H * 0.32, k: 0, lay: L.PLAIN, col: DARK, arch: 'round', dep: 0.12 }], { back: 0.14 }); } p.cyl(u, f, H, H + 0.7, r * 1.16, r * 1.2, 12, L.PLASTER, T, { cap: true }); for (let k = 0; k < 12; k++) { const a = k * 0.5236; p.box(u + Math.cos(a) * r * 1.08 - 0.3, u + Math.cos(a) * r * 1.08 + 0.3, f + Math.sin(a) * r * 1.08 - 0.3, f + Math.sin(a) * r * 1.08 + 0.3, H + 0.7, H + 1.5, L.PLASTER, T); } p.cyl(u, f, H + 0.7, H + h, r * 0.98, 0.05, 12, L.PLASTER, cone); p.cyl(u, f, H + h - 0.2, H + h + 0.7, 0.2, 0.1, 6, L.PLASTER, T); };
    for (const [u, f, r, H, h] of [[0, 1, 5.4, 15, 14], [-15, 4, 3, 8.5, 8.5], [15, 4, 3, 8.5, 8.5], [-40, 3, 3.6, 9.5, 9.5], [40, 3, 3.6, 9.5, 9.5], [-64, 0, 4, 10.5, 10.5], [64, 0, 4, 10.5, 10.5]]) tower(u, f, r, H, h);
    for (const [a, b] of [[-61, -43], [-37, -18], [18, 37], [43, 61]]) { const A = [a, 4.4], B = [b, 4.4], n = Math.round((b - a) / 3), l = b - a; for (const [q0, q1] of [[A, B], [[b, 1.6], [a, 1.6]]]) p.wall(q0, q1, 0, 5.4, L.PLASTER, S, Array.from({ length: n }, (_, i) => ({ t: ((i + 0.5) * l) / n, w: 1.9, y: 0.9, h: 3.6, k: 0, lay: L.PLAIN, col: DARK, arch: 'round', dep: 0.3 })), { back: 0.5 }); p.box(a, b, 1.4, 4.6, 5.4, 6, L.PLASTER, T, { bottom: true }); for (let i = 0; i < l / 1.6; i++) p.box(a + i * 1.6 + 0.2, a + i * 1.6 + 1, 4.1, 4.6, 6, 6.9, L.PLASTER, T); } // árkádsor
    for (let i = 0; i < 14; i++) p.box(-5 + 0, 5, -9 - i * 0.4 - 0.4, -9 - i * 0.4, -20, -i * 0.05, L.STONE, S, { noBack: true });
  },

  /** Pályaudvar: 'keleti' – diadalíves kőhomlokzat két toronnyal; 'nyugati' – vas-üveg homlokzat két pavilonnal; f a tér felé. */
  station(gb, o) {
    const p = front(gb, o, '-u'), nyu = o.st === 'nyugati', S = nyu ? rgb(0xe3c9a0) : rgb(0xe6d3a6), T = rgb(0xf3e9d2), I = rgb(0x4b5a56), G = rgb(0x8795a0), ro = 'round', R = 21, y0 = nyu ? 6 : 8, N = 14, F = 46, B = -58;
    const pt = (i, k = 1) => { const a = (i / N) * Math.PI; return [Math.cos(a) * R * k, y0 + Math.sin(a) * R * (nyu ? 0.86 : 0.98) * k]; };
    if (p.g) for (let i = 0; i < N; i++) { const [u0, a0] = pt(i), [u1, a1] = pt(i + 1), mid = i > 3 && i < N - 4, q = [p.P(u0, F - 2, a0), p.P(u0, B, a0), p.P(u1, B, a1), p.P(u1, F - 2, a1)]; p.g.quad(q[0], q[1], q[2], q[3], mid ? L.GLASS : L.SLATE, mid ? rgb(0xc4d0d4) : G, [0, 0, mid ? 7 : 24, mid ? 0.6 : 1.1]); p.g.quad(q[1], q[0], q[3], q[2], L.PLAIN, rgb(0x5a5f60)); p.g.tri(p.P(u0, B, a0), p.P(0, B, y0), p.P(u1, B, a1), L.GLASS, rgb(0xcfd9dc), [[u0 / 12, a0 / 14], [0, y0 / 14], [u1 / 12, a1 / 14]]); } // dongaboltozatos csarnok
    for (let k = 0; k <= 10; k++) for (let i = 0; i < N; i++) { const f = B + ((F - 2 - B) * k) / 10, a = pt(i, 1.006), b = pt(i + 1, 1.006); p.beam([a[0], f, a[1]], [b[0], f, b[1]], 0.2, I); }
    const glass = (f) => { for (let i = 0; i < N; i++) { const [u0, a0] = pt(i, 0.985), [u1, a1] = pt(i + 1, 0.985); if (p.g) { p.g.quad(p.P(u1, f, 1), p.P(u0, f, 1), p.P(u0, f, a0), p.P(u1, f, a1), L.GLASS, rgb(0xd6e0e2), [u1 / 12, 0, u0 / 12, 1.6]); p.beam([u0, f + 0.15, 1], [u0, f + 0.15, a0], 0.16, I); p.beam([u0, f + 0.1, a0], [u1, f + 0.1, a1], 0.4, nyu ? I : T, nyu ? L.PLAIN : L.PLASTER); } } for (const y of [5, 9.5, 14, 18.5]) { const w = y <= y0 ? R : R * Math.sqrt(Math.max(0, 1 - ((y - y0) / (R * 0.9)) ** 2)); p.beam([-w, f + 0.15, y], [w, f + 0.15, y], 0.18, I); } for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; p.beam([Math.cos(a) * 3, f + 0.18, y0 + Math.sin(a) * 3], [Math.cos(a) * R * 0.95, f + 0.18, y0 + Math.sin(a) * R * 0.9], 0.1, I); } };
    const side = [{ y: 0.8, h: 5, w: 2.4, k: W.TALL, arch: ro }, { y: 7.6, h: 3.6, w: 1.8, k: W.TALL, arch: ro }];
    for (const s of [-1, 1]) { const a = (x, y) => (s > 0 ? [x, y] : [-y, -x]); block(p, ...a(21, 34), B, F - 12, -3, 12.6, S, { bay: 5.6, rows: side, pil: 0.8, trim: T, bands: [6.6], cor: 1 }); p.hip(...a(21, 34), B, F - 12, 12.6, 3, { layer: L.SLATE, col: G, fascia: T, over: 0.3 }); p.box(...a(20.4, 21.4), B, F - 2, -3, y0 + 0.4, L.PLASTER, S); }
    if (nyu) {
      glass(F - 1); for (const s of [-1, 1]) { const u = s * 28; block(p, u - 7, u + 7, F - 13, F + 2, -3, 17, S, { bay: 5, rows: [{ y: 0.8, h: 5.4, w: 2.6, k: W.TALL, arch: ro }, { y: 8.4, h: 5.2, w: 2.2, k: W.TALL, arch: ro }], pil: 1, trim: T, bands: [7], cor: 1.3 }); p.box(u - 6, u + 6, F - 12, F + 1, 17, 18.6, L.PLASTER, T); lathe(p, u, F - 5.5, [[6.4, 18.6], [6, 21.5], [4.6, 24.5], [2.4, 26.6], [0.8, 27.4]], 4, L.SLATE, G); p.cyl(u, F - 5.5, 27.2, 31, 0.5, 0.04, 6, L.PLAIN, I); }
      if (p.g) p.g.quad(p.P(-1.6, F - 0.6, 15), p.P(1.6, F - 0.6, 15), p.P(1.6, F - 0.6, 18.2), p.P(-1.6, F - 0.6, 18.2), L.WIN, WHITE, [0.254, 0.004, 0.496, 0.246]);
    } else {
      block(p, -24, 24, F - 4, F + 2, -3, 33, S, { skip: 'B', bay: 48, rows: [{ y: 0.4, h: 27.5, w: 33, k: W.DARK, lay: L.GLASS, arch: ro, only: 'F', dep: 2.2, col: rgb(0xc3ced1) }], trim: T, cor: 1.8 }); for (let i = -5; i <= 5; i++) p.beam([i * 2.8, F + 0.2, 0], [i * 2.8, F + 0.2, 11.5 + Math.sqrt(Math.max(0, 256 - (i * 2.8) ** 2))], 0.16, I); for (const y of [6, 11.5]) p.beam([-16.4, F + 0.2, y], [16.4, F + 0.2, y], 0.3, I);
      for (const u of [-22.6, -18.2, 18.2, 22.6]) { p.cyl(u, F + 3.2, -2, 0.8, 1.3, 1.3, 10, L.PLASTER, T, { cap: true }); p.cyl(u, F + 3.2, 0.8, 20, 0.95, 0.85, 12, L.PLASTER, T); p.box(u - 1.3, u + 1.3, F + 1.9, F + 4.5, 20, 21.4, L.PLASTER, T, { bottom: true }); } p.box(-9, 9, F - 3, F + 1.6, 33, 36.4, L.PLASTER, S); p.gable(-10, 10, F - 3, F + 1.8, 36.4, 3.4, { axis: 'f', layer: L.SLATE, col: G, over: 0.3, rake: 0.2, wall: L.PLASTER, wallCol: T, fascia: T });
      const Bz = rgb(0x6d7f74); p.box(-3.4, 3.4, F - 2, F + 1, 39.8, 41, L.STONE, T); p.cyl(0, F - 0.6, 41, 44.6, 0.75, 0.4, 8, L.PLAIN, Bz); p.cyl(0, F - 0.6, 44.6, 45.4, 0.34, 0.3, 8, L.PLAIN, Bz); for (const s of [-1, 1]) p.beam([0, F - 0.6, 43.8], [s * 1.6, F, 44.4], 0.16, Bz); // szoborcsoport
      for (const s of [-1, 1]) { const u = s * 31; block(p, u - 7, u + 7, F - 13, F + 1, -3, 22, S, { bay: 6.5, rows: [{ y: 0.8, h: 6, w: 2.8, k: W.TALL, arch: ro }, { y: 10, h: 7.6, w: 2.6, k: W.TALL, arch: ro }], pil: 1.1, trim: T, bands: [8.4], cor: 1.5 }); p.hip(u - 7, u + 7, F - 13, F + 1, 22, 6, { layer: L.SLATE, col: G, fascia: T, over: 0.4, inset: 5 }); }
      if (p.g) p.g.quad(p.P(-1.9, F + 1.75, 32.6), p.P(1.9, F + 1.75, 32.6), p.P(1.9, F + 1.75, 36.2), p.P(-1.9, F + 1.75, 36.2), L.WIN, WHITE, [0.254, 0.004, 0.496, 0.246]);
    }
  },

  /** Citadella: ágyúlőréses kőerőd belső udvarral, a hegy délkeleti végén a Szabadság-szobor. */
  citadella(gb, o) {
    const p = front(gb, o, '+v'), S = rgb(0xd2c6ac), T = rgb(0xe2d8c2), B = rgb(0x66705a), g = [{ y: 5.2, h: 1.3, w: 2.2, k: 0, lay: L.PLAIN, col: DARK, dep: 0.5 }, { y: 10.4, h: 1.2, w: 1.8, k: 0, lay: L.PLAIN, col: DARK, dep: 0.5 }], w = { lay: L.STONE, trim: T, bay: 7, rows: g, bands: [9], cor: 0.9 };
    const ring = (u0, u1, f0, f1, t) => { block(p, u0, u1, f1 - t, f1, 0, 14, S, w); block(p, u0, u1, f0, f0 + t, 0, 14, S, w); block(p, u0, u0 + t, f0 + t, f1 - t, 0, 14, S, { ...w, skip: 'FB' }); block(p, u1 - t, u1, f0 + t, f1 - t, 0, 14, S, { ...w, skip: 'FB' }); for (const [a, b, c, d] of [[u0, u1, f1 - t, f1], [u0, u1, f0, f0 + t], [u0, u0 + t, f0 + t, f1 - t], [u1 - t, u1, f0 + t, f1 - t]]) { p.box(a, b, c, d, -26, 0, L.STONE, S, { noTop: true }); p.box(a, b, c, d, 13.9, 14.02, L.GRAVEL, rgb(0xb8b0a0)); } p.box(u0 + t, u1 - t, f0 + t, f1 - t, -26, 0.1, L.PAVER, rgb(0xb9b2a6)); };
    ring(-100, 62, -26, 26, 11); for (const u of [-100, 62]) for (const f of [-26, 26]) { p.cyl(u, f, -26, 14.6, 8.4, 7.8, 16, L.STONE, S); p.cyl(u, f, 14.6, 15.6, 8.3, 8.3, 16, L.PLASTER, T, { cap: true }); }
    for (let i = 0; i < 26; i++) for (const f of [25.3, -26]) p.box(-91 + i * 5.7, -88.4 + i * 5.7, f, f + 0.7, 14, 15.1, L.STONE, T); p.box(-60, -44, 26, 26.4, 0, 8, L.STONE, T); p.box(-55, -49, 26.3, 26.5, 0, 5.4, L.WOOD, rgb(0x5a4632));
    p.box(74, 104, -16, 16, -26, 0.3, L.STONE, S, { top: L.PAVER, topCol: rgb(0xb9b2a6) }); for (let i = 0; i < 4; i++) p.box(82 + i, 98 - i, -8 + i, 8 - i, 0.3 + i * 0.6, 0.9 + i * 0.6, L.STONE, T); p.box(86.4, 93.6, -3.6, 3.6, 2.7, 5, L.PLASTER, T); p.box(87.4, 92.6, -2.6, 2.6, 5, 25, L.PLASTER, rgb(0xefe8d8)); p.box(86.9, 93.1, -3.1, 3.1, 25, 26, L.PLASTER, T, { bottom: true });
    lathe(p, 90, 0, [[1.9, 26], [1.65, 28.4], [1.25, 31.4], [0.95, 33.4], [1.25, 35.6], [1.15, 36.6], [0.42, 37.3]], 12, L.PLAIN, B); p.cyl(90, 0, 37.2, 38.1, 0.45, 0.62, 10, L.PLAIN, B); lathe(p, 90, 0, [[0.62, 38.1], [0.55, 38.7], [0.05, 39.1]], 10, L.PLAIN, B);
    for (const s of [-1, 1]) { p.beam([90 + s * 0.95, 0, 36.3], [90 + s * 1.5, 0.4, 38.4], 0.32, B); p.beam([90 + s * 1.5, 0.4, 38.3], [90 + s * 1.3, 0.5, 40.2], 0.24, B); } for (let i = -6; i < 6; i++) { const y = (q) => 40.2 - 0.028 * q * q, r = 0.42 - Math.abs(i + 0.5) * 0.05; p.beam([90 + i * 0.62, 0.5, y(i)], [90 + (i + 1) * 0.62, 0.5, y(i + 1)], r, B); } // pálmalevél
    for (const s of [-1, 1]) { const u = 90 + s * 9; p.box(u - 1.6, u + 1.6, 7, 10.2, 0.3, 3.2, L.STONE, T); p.cyl(u, 8.6, 3.2, 6.4, 0.9, 0.55, 8, L.PLAIN, B); p.cyl(u, 8.6, 6.4, 7.8, 0.62, 0.4, 8, L.PLAIN, B); p.cyl(u, 8.6, 7.8, 8.5, 0.3, 0.24, 8, L.PLAIN, B); p.beam([u + s * 0.4, 8.6, 7.4], [u + s * 1.7, 9.4, 9.6], 0.2, B); }
  },
  /** Vajdahunyad vára: kapu, lovagterem, kerek és szögletes tornyok meredek cseréptetővel. */
  vajda(gb, o) {
    const p = front(gb, o, '+v'), S = rgb(0xdccfb2), T = rgb(0xece2cb), D = rgb(0xc9a58f), g = 'gothic', rows = [{ y: 1.4, h: 2.4, w: 1.2, k: W.CHURCH, arch: g }, { y: 6, h: 4, w: 1.7, k: W.CHURCH, arch: g }], roof = { layer: L.TILE, col: D, fascia: T, over: 0.4 };
    p.box(-32, 32, -19, 19, -7, 0.1, L.STONE, S, { top: L.PAVER, topCol: rgb(0xb5ad9f) });
    const round = (u, f, r, H, h, seg = 12) => { p.cyl(u, f, -7, H, r * 1.04, r, seg, L.STONE, S); p.cyl(u, f, H - 2.2, H - 1.4, r, r * 1.16, seg, L.PLASTER, T); p.cyl(u, f, H - 1.4, H, r * 1.16, r * 1.16, seg, L.PLASTER, S); for (let k = 0; k < seg; k += 2) { const a = ((k + 0.5) / seg) * 6.2832, e = r * 0.2, c = Math.cos(a), s = Math.sin(a); for (const y of [H * 0.32, H * 0.62]) p.wall([u + c * (r + 0.14) - s * e, f + s * (r + 0.14) + c * e], [u + c * (r + 0.14) + s * e, f + s * (r + 0.14) - c * e], y, y + 2.2, L.PLASTER, T, [{ t: e, w: e * 1.1, y: y + 0.25, h: 1.7, k: 0, lay: L.PLAIN, col: DARK, arch: 'round', dep: 0.1 }], { back: 0.12 }); } p.cyl(u, f, H, H + h, r * 1.3, 0.04, seg, L.TILE, D); p.beam([u, f, H + h - 0.2], [u, f, H + h + 1.6], 0.07, GOLD); };
    block(p, -14, 18, -17, -5, 0, 12.5, S, { bay: 5, rows, pil: 0.9, trim: T, lay: L.STONE, bands: [5], cor: 0.8 }); p.hip(-14, 18, -17, -5, 12.5, 9.5, { ...roof, inset: 3 }); for (const u of [-8, 0, 8]) { p.box(u - 1.2, u + 1.2, -6, -4.6, 12.5, 15.4, L.PLASTER, T); p.hip(u - 1.4, u + 1.4, -8, -4.6, 15.4, 3, { ...roof, axis: 'f', over: 0.15 }); }
    block(p, 18, 30, -17, 8, 0, 10.5, S, { bay: 5, rows, trim: T, lay: L.STONE, bands: [5], cor: 0.8 }); p.hip(18, 30, -17, 8, 10.5, 8.5, { ...roof, inset: 4 });
    block(p, -31, -22, -17, 6, 0, 9, rgb(0xe6d6b0), { bay: 4.6, rows: [{ y: 1.4, h: 2.2, w: 1.1, k: W.TALL }, { y: 5, h: 2.6, w: 1.2, k: W.TALL }], trim: T, cor: 0.7 }); p.hip(-31, -22, -17, 6, 9, 5.5, { ...roof, inset: 4 });
    for (const [a, b] of [[-28, -6], [6, 26]]) { p.box(a, b, 16, 17.4, 0, 6.4, L.STONE, S); for (let i = 0; i < (b - a) / 2.2; i++) p.box(a + i * 2.2, a + i * 2.2 + 1.2, 16.7, 17.4, 6.4, 7.6, L.STONE, S); }
    block(p, -5, 5, 10, 18, -7, 17, S, { bay: 10, rows: [{ y: 0.1, h: 6, w: 4.4, k: 0, lay: L.WOOD, col: rgb(0x6a4a30), arch: g, only: 'FB', dep: 1 }, { y: 9.5, h: 3.4, w: 1.8, k: W.CHURCH, arch: g }], trim: T, lay: L.STONE, bands: [8, 14.6], cor: 0.9 }); p.hip(-5, 5, 10, 18, 17, 9.5, { ...roof, over: 0.6 }); // kaputorony
    round(-18, -9, 4.4, 24, 13); round(30, 10, 3.6, 17, 10); round(-29, 15, 3.1, 13, 8.5); round(12, -5.5, 2.4, 22, 11, 8); round(26, 16, 2.6, 12, 8);
  },
  /** Puskás Aréna: ovális stadion betonbordákkal, lelátóval, füves pályával. */
  arena(gb, o) {
    const p = front(gb, o, '+v'), N = 76, rx = 118, rz = 92, C = rgb(0xd9d8d3), X = rgb(0x5d6468), at = (a, k, y) => p.P(Math.cos(a) * rx * k, Math.sin(a) * rz * k, y), seat = [rgb(0xb3353a), rgb(0xe4e4e2), rgb(0x3f7a52), rgb(0xb3353a)]; if (!p.g) return; const ring = (a, b, k0, y0, k1, y1, l, c, uv) => p.g.quad(at(b, k0, y0), at(a, k0, y0), at(a, k1, y1), at(b, k1, y1), l, c, uv || [0, 0, 2.4, Math.hypot((k1 - k0) * rx, y1 - y0) / 4]);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, m = (a + b) / 2, c = Math.cos(m), s = Math.sin(m);
      ring(a, b, 0.93, -3, 0.93, 7, L.GLASS, rgb(0xc8d2d6), [0, 0, 0.8, 0.7]); ring(a, b, 0.93, 7, 0.975, 41, L.PLAIN, i % 2 ? X : rgb(0x6b7276)); for (const y of [7, 15.5, 24, 32.5, 41]) { const k = 0.93 + ((y - 7) / 34) * 0.045 + 0.008; p.beam([Math.cos(a) * rx * k, Math.sin(a) * rz * k, y], [Math.cos(b) * rx * k, Math.sin(b) * rz * k, y], 0.55, C, L.CONCRETE); }
      p.beam([c * rx * 0.985, s * rz * 0.985, -3], [c * rx * 0.99, s * rz * 0.99, 43], 0.85, C, L.CONCRETE); // betonborda
      ring(a, b, 1, 41, 1.01, 46, L.PLAIN, rgb(0xe9ebec)); ring(a, b, 1.01, 46, 0.8, 49.5, L.PLAIN, rgb(0xdfe3e5)); ring(a, b, 0.8, 49.5, 0.58, 46.5, L.GLASS, rgb(0xdbe4e8), [0, 0, 0.6, 1.4]); ring(a, b, 0.58, 46.5, 0.58, 44.5, L.PLAIN, X); ring(a, b, 0.58, 44.5, 0.94, 44, L.PLAIN, rgb(0x8d9498));
      ring(b, a, 0.94, 41, 0.94, 36, L.PLAIN, X); ring(b, a, 0.42, 2, 0.94, 36, L.PLAIN, seat[(i * 7 + (i >> 2)) % 4]); ring(b, a, 0.66, 18.6, 0.66, 20.4, L.PLAIN, rgb(0xeef0f0)); ring(b, a, 0.42, 0.4, 0.42, 2, L.PLAIN, rgb(0xc9ced0)); p.g.tri(at(b, 0.42, 0.4), at(a, 0.42, 0.4), p.P(0, 0, 0.4), L.PLAIN, rgb(0x5b6a4a));
    }
    for (let i = 0; i < 10; i++) p.box(-34 + i * 6.8, -27.2 + i * 6.8, -23, 23, 0.4, 0.46, L.PLAIN, i % 2 ? rgb(0x4d8f3c) : rgb(0x5a9e47)); const ln = (u0, u1, f0, f1) => p.box(u0, u1, f0, f1, 0.46, 0.5, L.PLAIN, WHITE); for (const s of [-1, 1]) { ln(-34, 34, s * 23 - 0.12, s * 23 + 0.12); ln(s * 34 - 0.12, s * 34 + 0.12, -23, 23); ln(s * 24 - 0.12, s * 24 + 0.12, -12, 12); for (const q of [-12, 12]) ln(Math.min(s * 24, s * 34), Math.max(s * 24, s * 34), q - 0.12, q + 0.12); p.box(s * 34 - 0.1, s * 34 + 0.1, -2.4, 2.4, 2.2, 2.4, L.PLAIN, WHITE); } ln(-0.12, 0.12, -23, 23);
  },
  /** MOL Campus: ívelten a lapos szárnyba simuló, 120 méteres üvegtorony; f a Duna felé. */
  tower(gb, o) {
    const p = front(gb, o, '+v'), g = p.g, C = rgb(0xd7e4ea), n = 28, fl = 4.1; if (!g) return; const prof = []; for (let i = 0; i <= n; i++) { const y = i * fl, q = Math.max(0, 1 - y / 62); prof.push([y, -20 + 2.5 * Math.sin((y / 115) * 3.1), 12 + 32 * q * q * q + 4 * Math.sin((y / 115) * 2.6)]); }
    for (let i = 0; i < n; i++) { const [y0, a0, b0] = prof[i], [y1, a1, b1] = prof[i + 1], F = 11; for (const [f, r] of [[F, 1], [-F, 0]]) { const Q = [[a0, y0], [b0, y0], [b1, y1], [a1, y1]].map(([u, y]) => p.P(u, f, y)), U = [[a0 / 6, i], [b0 / 6, i], [b1 / 6, i + 1], [a1 / 6, i + 1]].map(([u, w]) => [u, w / 4]); if (!r) { Q.reverse(); U.reverse(); } g.poly(Q, U, L.GLASS, C); } g.poly([p.P(b0, F, y0), p.P(b0, -F, y0), p.P(b1, -F, y1), p.P(b1, F, y1)], [[0, i / 4], [3.6, i / 4], [3.6, (i + 1) / 4], [0, (i + 1) / 4]], L.GLASS, C); g.poly([p.P(a0, -F, y0), p.P(a0, F, y0), p.P(a1, F, y1), p.P(a1, -F, y1)], [[0, i / 4], [3.6, i / 4], [3.6, (i + 1) / 4], [0, (i + 1) / 4]], L.GLASS, C); for (const f of [F, -F]) p.beam([a0, f, y0], [b0, f, y0], 0.22, rgb(0xeef2f3)); p.beam([b0, -F, y0], [b0, F, y0], 0.22, rgb(0xeef2f3)); p.beam([a0, -F, y0], [a0, F, y0], 0.22, rgb(0xeef2f3)); }
    const [yt, at, bt] = prof[n]; p.box(at, bt, -11, 11, yt, yt + 1.4, L.PLAIN, rgb(0xe8edef)); p.box(at + 4, bt - 5, -7, 7, yt + 1.4, yt + 5, L.GLASS, C); p.beam([0, 0, yt + 5], [0, 0, yt + 14], 0.2, rgb(0xe6e6e6)); for (const f of [-11, 11]) for (let i = 0; i < 9; i++) p.beam([prof[0][1] + i * 7.6, f * 1.02, 0], [prof[0][1] + i * 7.6, f * 1.02, 4.1], 0.3, rgb(0xf2f4f4)); p.box(-22, 46, -13, 13, -6, 0.15, L.PAVER, rgb(0xc4c2bc));
  },

  /** Hősök tere: Millenniumi emlékmű, két íves oszlopcsarnok királyszobrokkal; f a sugárút felé. */
  heroes(gb, o) {
    const p = front(gb, o, '-u'), S = rgb(0xe7dcc4), B = rgb(0x5f7d6e), man = (u, f, y, k) => { p.cyl(u, f, y, y + 1.35 * k, 0.5 * k, 0.3 * k, 8, L.PLAIN, B); p.cyl(u, f, y + 1.35 * k, y + 2 * k, 0.34 * k, 0.22 * k, 8, L.PLAIN, B); p.cyl(u, f, y + 2 * k, y + 2.32 * k, 0.17 * k, 0.12 * k, 8, L.PLAIN, B); };
    for (let i = 0; i < 3; i++) p.box(-9 + i * 1.2, 9 - i * 1.2, -9 + i * 1.2, 9 - i * 1.2, -1, 0.25 + i * 0.35, L.STONE, S); p.box(-3.6, 3.6, -3.6, 3.6, 0.9, 6.2, L.STONE, S); p.box(-4, 4, -4, 4, 6.2, 6.9, L.PLASTER, S, { bottom: true }); for (const [u, f] of [[0, 5.2], [-3.4, 4.8], [3.4, 4.8], [-5.2, 1.6], [5.2, 1.6], [-5.2, -2], [5.2, -2]]) { p.box(u - 0.4, u + 0.4, f - 1.1, f + 1.1, 2.2, 3.2, L.PLAIN, B, { bottom: true }); for (const q of [-0.8, 0.8]) p.beam([u, f + q, 0.95], [u, f + q, 2.3], 0.18, B); p.beam([u, f + 1, 3], [u, f + 1.7, 4.3], 0.24, B); man(u, f, 3, 0.9); } // Árpád és a vezérek lóháton
    p.cyl(0, 0, 6.9, 8.4, 1.9, 1.7, 16, L.PLASTER, S); p.cyl(0, 0, 8.4, 32, 1.35, 1.1, 18, L.PLASTER, S); p.cyl(0, 0, 32, 34, 1.2, 1.9, 12, L.PLASTER, S, { cap: true }); p.box(-1.7, 1.7, -1.7, 1.7, 34, 34.7, L.PLASTER, S, { bottom: true }); lathe(p, 0, 0, [[0.95, 34.7], [0.7, 35.8], [0.02, 36.3]], 10, L.PLAIN, B); man(0, 0, 35.4, 1.85); for (const s of [-1, 1]) for (const [d, h] of [[0, 1.2], [0.35, 0.5], [0.7, -0.2]]) p.beam([s * 0.35, -0.2, 38.4 - d * 0.6], [s * (2.5 - d), -0.7, 39.6 + h], 0.2, B);
    for (const s of [-1, 1]) for (let i = 0; i < 15; i++) {
      const at = (q) => { const a = (12 + q * 4.1) * 0.017453; return [s * Math.sin(a) * 47, -Math.cos(a) * 47 + 14]; }, c = at(i), d = at(i + 1), pair = i % 2 === 0; if (pair || i === 14) { const n = Math.hypot(c[0], c[1] - 14), nu = c[0] / n, nf = (c[1] - 14) / n; for (const q of [-0.8, 0.8]) { p.cyl(c[0] + nu * q, c[1] + nf * q, 1.3, 9.6, 0.52, 0.44, 10, L.PLASTER, S); p.box(c[0] + nu * q - 0.7, c[0] + nu * q + 0.7, c[1] + nf * q - 0.7, c[1] + nf * q + 0.7, 9.6, 10.2, L.PLASTER, S, { bottom: true }); } }
      if (i < 14) { for (const [y, r] of [[0.6, 1.5], [10.9, 1.15], [12, 1.4]]) p.beam([c[0], c[1], y], [d[0], d[1], y], y > 11 ? 0.55 : y > 1 ? 0.8 : r * 0.9, S, L.PLASTER); if (!pair) { p.box(c[0] - 0.7, c[0] + 0.7, c[1] - 0.7, c[1] + 0.7, 1, 3.4, L.PLASTER, S); man(c[0], c[1], 3.4, 1.5); } }
    }
  },
};
/** Fél alapméretek méterben: [a hossztengely mentén, keresztben]. */
export const MERET = { parliament: [134, 36], basilica: [51, 27], castle: [124, 34], matyas: [31, 16], halasz: [68, 10], station: [59, 39], heroes: [12, 12], citadella: [104, 28], vajda: [33, 20], arena: [119, 93], tower: [45, 14] };
