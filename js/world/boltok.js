// Üzletek földszinti homlokzata, cégtáblái és az utcabútorok képei (minden név kitalált vagy általános).
import { rng } from '../core/utils.js';

/** 16 földszinti mező: n: felirat, bg/fg: cégtábla, k: a kirakat fajtája, aw: napellenző színe, sg: kinyúló jel (utcai atlasz mezője). n nélkül: kapu. */
export const SHOPS = [
  { n: 'ÉLELMISZER', bg: '#1c5a35', fg: '#fff', k: 'food' }, { gate: 1 },
  { n: 'KÁVÉZÓ', bg: '#2f2320', fg: '#ead9bd', k: 'cafe', aw: 0x4b3a30, sg: 3 }, { n: 'GYÓGYSZERTÁR', bg: '#e9efe9', fg: '#1a7a42', k: 'pharm', sg: 2 },
  { n: 'PÉKSÉG', bg: '#7a4a1c', fg: '#fbeed2', k: 'bread', aw: 0xb98a4a }, { n: 'DOHÁNYBOLT', bg: '#4a2a18', fg: '#fff', k: 'blind' },
  { n: 'FODRÁSZAT', bg: '#17181a', fg: '#e6e6e6', k: 'hair', sg: 4 }, { gate: 2 },
  { n: 'VIRÁG', bg: '#33513a', fg: '#fbe9ef', k: 'flower', aw: 0x3c5f45 }, { n: 'KÖNYVESBOLT', bg: '#1d3557', fg: '#f3ead7', k: 'book', aw: 0x2a4468 },
  { n: 'RUHÁZAT', bg: '#e8e4dc', fg: '#1c1c1c', k: 'dress' }, { n: 'ÉTTEREM', bg: '#6d1a1c', fg: '#f7e6c4', k: 'dine', aw: 0x7a2224 },
  { n: 'OPTIKA', bg: '#0f4c75', fg: '#fff', k: 'optic', sg: 5 }, { n: 'HENTESÁRU', bg: '#a02020', fg: '#fff', k: 'meat' },
  { gate: 3 }, { n: 'MŰSZAKI BOLT', bg: '#22262b', fg: '#f0b429', k: 'tech' },
];
const IW = 3.6, IH = 4.3; // egy mező mérete méterben
const SKIN = ['#8f6b55', '#a37c63', '#6f503f'];

/** Egy mező megrajzolása; a vászon méterben van skálázva, y felfelé. m: a maszk, ahol fekete, ott üveg. */
export function shopCell(g, m, S, seed, px, w, h) {
  const r = rng(seed * 131 + 9), sx = w / IW, sy = h / IH, flip = seed % 2 === 1;
  const X = (x, d = 0) => (flip ? px + w - (x + d) * sx : px + x * sx), box = (c, x, y0, x1, y1, col) => { c.fillStyle = col; c.fillRect(X(x, x1 - x), (IH - y1) * sy, (x1 - x) * sx, (y1 - y0) * sy); }, R = (x0, y0, x1, y1, col) => box(g, x0, y0, x1, y1, col);
  const ell = (x, y, a, b, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(X(x), (IH - y) * sy, a * sx, b * sy, 0, 0, 7); g.fill(); };
  const vgrad = (x0, y0, x1, y1, a, b) => { const q = g.createLinearGradient(0, (IH - y1) * sy, 0, (IH - y0) * sy); q.addColorStop(0, a); q.addColorStop(1, b); R(x0, y0, x1, y1, q); };
  g.save(); g.beginPath(); g.rect(px, 0, w, h); g.clip();
  R(0, 0, IW, IH, '#d2cdc3'); for (let y = 0.5; y < 4; y += 0.5) { R(0, y, IW, y + 0.012, 'rgba(0,0,0,.28)'); R(0, y - 0.016, IW, y, 'rgba(255,255,255,.28)'); }
  for (let i = 0; i < 260; i++) { const v = r.int(80, 220), x = r() * IW, y = r() * IH; R(x, y, x + 0.05, y + 0.02, `rgba(${v},${v},${v - 6},.1)`); }
  vgrad(0, 0, IW, 0.5, 'rgba(60,52,44,0)', 'rgba(60,52,44,.5)'); // felcsapódó sár
  if (S.gate) {
    const c = S.gate === 1 ? ['#4b3324', '#3a2619', '#6a4a35'] : S.gate === 2 ? ['#2e4238', '#22332b', '#48604f'] : ['#3d3f42', '#2b2d30', '#5a5d61'];
    R(0.62, 0, 2.98, 2.5, '#efe9dc'); g.fillStyle = '#efe9dc'; g.beginPath(); g.ellipse(X(1.8), (IH - 2.5) * sy, 1.18 * sx, 1.1 * sy, 0, Math.PI, 0); g.fill(); R(1.66, 3.42, 1.94, 3.86, '#e4dccc');
    g.fillStyle = '#121314'; g.beginPath(); g.ellipse(X(1.8), (IH - 2.5) * sy, 0.98 * sx, 0.9 * sy, 0, Math.PI, 0); g.fill(); g.strokeStyle = '#3a3a3a'; g.lineWidth = 3; for (let a = 0; a <= 6; a++) { const q = (a / 6) * Math.PI; g.beginPath(); g.moveTo(X(1.8), (IH - 2.52) * sy); g.lineTo(X(1.8) + Math.cos(q) * 0.98 * sx, (IH - 2.5 - Math.sin(q) * 0.9) * sy); g.stroke(); }
    R(0.82, 0, 2.78, 2.5, c[0]); for (let i = 0; i < 90; i++) { const x = 0.82 + r() * 1.94; R(x, 0, x + 0.01, 2.5, `rgba(${r.chance(0.5) ? '0,0,0' : '255,235,210'},.05)`); }
    for (const x of [0.92, 1.88]) for (const [a, b] of [[0.18, 0.78], [0.92, 1.62], [1.76, 2.36]]) { R(x, a, x + 0.8, b, c[1]); R(x + 0.05, a + 0.04, x + 0.8, b, c[2]); R(x + 0.07, a + 0.06, x + 0.73, b - 0.05, c[0]); }
    R(1.785, 0, 1.815, 2.5, '#0c0a08'); R(0.82, 0, 2.78, 0.16, 'rgba(120,110,95,.45)'); R(1.9, 1.02, 1.95, 1.2, '#b99a55'); R(3.06, 1.2, 3.24, 1.62, '#8f9498'); for (let k = 0; k < 7; k++) R(3.1, 1.25 + k * 0.05, 3.2, 1.28 + k * 0.05, '#34383b');
    R(0.24, 1.9, 0.5, 2.1, '#1b3f7a'); g.restore(); return;
  }
  const FR = r.pick(['#1f2123', '#2c2f32', '#4a4d50', '#33271f']), warm = !['pharm', 'optic', 'tech', 'hair', 'meat', 'food'].includes(S.k);
  R(0.14, 0, 3.46, 2.98, FR); R(0.2, 0.06, 2.3, 0.42, '#4d4a47'); for (let i = 0; i < 80; i++) { const x = 0.2 + r() * 2.05, y = 0.06 + r() * 0.34; R(x, y, x + 0.03, y + 0.016, `rgba(${r.chance(0.5) ? '190,185,178' : '15,15,15'},.35)`); }
  // belső tér távlatban: hátfal, mennyezet lámpákkal, padló
  const glass = [[0.24, 0.46, 2.26, 2.86], [2.42, 0.32, 3.24, 2.18], [2.38, 2.3, 3.3, 2.86]], inner = () => {
    const wl = warm ? ['#6b5a45', '#4b3d2e'] : ['#77807f', '#545c5d'];
    vgrad(0.2, 0.3, 3.4, 2.9, wl[0], wl[1]); g.fillStyle = warm ? '#3b2f24' : '#4c5253'; g.beginPath(); g.moveTo(X(0.2), IH * sy); g.lineTo(X(0.2), (IH - 0.62) * sy); g.lineTo(X(0.8), (IH - 1.02) * sy); g.lineTo(X(2.8), (IH - 1.02) * sy); g.lineTo(X(3.4), (IH - 0.62) * sy); g.lineTo(X(3.4), IH * sy); g.fill();
    R(0.2, 2.5, 3.4, 2.9, warm ? '#2f261e' : '#454b4c'); for (let i = 0; i < 4; i++) { const x = 0.55 + i * 0.72; if (warm) { ell(x, 2.42, 0.24, 0.16, 'rgba(255,214,150,.28)'); ell(x, 2.42, 0.07, 0.05, '#ffe2ac'); } else R(x - 0.22, 2.56, x + 0.22, 2.61, '#eef4f2'); }
  };
  const shelf = (x0, x1, ys, item) => { for (const y of ys) { R(x0, y - 0.03, x1, y, 'rgba(215,205,185,.75)'); R(x0, y - 0.07, x1, y - 0.03, 'rgba(0,0,0,.35)'); for (let x = x0 + 0.02; x < x1 - 0.04;) x += item(x, y); } };
  const person = (x, y, s, c) => { ell(x, y + 1.62 * s, 0.1 * s, 0.13 * s, r.pick(SKIN)); ell(x, y + 1.68 * s, 0.105 * s, 0.1 * s, '#2a2019'); R(x - 0.2 * s, y + 0.8 * s, x + 0.2 * s, y + 1.46 * s, c); R(x - 0.16 * s, y, x + 0.16 * s, y + 0.8 * s, '#23262b'); };
  const hue = (a, b, s, l) => `hsl(${r.int(a, b)},${s}%,${l + r.int(-8, 8)}%)`;
  inner();
  if (S.k === 'food') { shelf(0.3, 3.3, [1.05, 1.38, 1.71, 2.04], (x, y) => { const w0 = r.range(0.05, 0.12), h0 = r.range(0.14, 0.24); R(x, y, x + w0 - 0.01, y + h0, hue(0, 360, 48, 46)); R(x, y + h0 * 0.35, x + w0 - 0.01, y + h0 * 0.6, 'rgba(255,255,255,.5)'); return w0; }); for (let i = 0; i < 5; i++) { const x = 0.3 + i * 0.39; R(x, 0.5, x + 0.36, 0.72, '#6b4d2d'); for (let k = 0; k < 14; k++) ell(x + 0.04 + r() * 0.28, 0.73 + r() * 0.08, 0.035, 0.032, [['#c33a22', '#d8542c'], ['#7ba23a', '#5f8d2f'], ['#e09a28', '#e8b03a'], ['#d9c33c', '#c9b02c'], ['#7a2b4a', '#612039']][i][k % 2]); } }
  if (S.k === 'cafe' || S.k === 'dine') { R(0.3, 1.0, 1.5, 1.45, '#2c2018'); shelf(0.35, 1.5, [1.75, 2.05], (x, y) => { R(x, y, x + 0.05, y + r.range(0.12, 0.2), hue(20, 140, 35, 34)); return 0.075; }); person(1.0, 0.75, 0.75, '#e8e4da'); for (const x of [0.65, 1.7]) { R(x - 0.02, 0.45, x + 0.02, 0.98, '#17120e'); ell(x, 1.0, 0.33, 0.045, S.k === 'dine' ? '#e9e3d6' : '#7b5636'); ell(x + 0.1, 1.06, 0.035, 0.05, '#f4f0e6'); if (S.k === 'dine') { R(x - 0.14, 1.0, x - 0.11, 1.17, '#7d1a22'); } } person(2.05, 0.55, 0.85, hue(200, 340, 22, 36)); }
  if (S.k === 'pharm') { shelf(0.3, 3.3, [1.0, 1.25, 1.5, 1.75, 2.0, 2.25], (x, y) => { const w0 = r.range(0.05, 0.1); R(x, y, x + w0 - 0.012, y + r.range(0.09, 0.17), r.chance(0.55) ? '#eef1ee' : hue(90, 220, 38, 58)); return w0; }); R(0.3, 0.46, 2.2, 0.95, '#dfe5e2'); R(0.3, 0.86, 2.2, 0.95, '#2f8a55'); person(1.4, 0.72, 0.82, '#f2f4f3'); }
  if (S.k === 'bread' || S.k === 'meat') { const mt = S.k === 'meat'; shelf(0.3, 3.3, mt ? [2.0] : [1.35, 1.65, 1.95], (x, y) => { if (mt) { ell(x + 0.06, y - 0.28, 0.045, 0.22, r.pick(['#7a2a20', '#8f3a2a'])); return 0.16; } ell(x + 0.08, y + 0.07, 0.085, 0.06, r.pick(['#b9803e', '#a56a2c', '#c99655'])); return 0.17; }); vgrad(0.28, 0.5, 2.24, 1.12, '#d9d4c8', '#8f8a80'); for (let i = 0; i < 26; i++) ell(0.36 + r() * 1.8, 0.92 + r() * 0.16, 0.07, 0.04, mt ? r.pick(['#a23c34', '#c4685c', '#8f2f2a', '#d99a8c']) : r.pick(['#c48a46', '#b0732f', '#d6a765'])); person(1.3, 0.7, 0.85, '#efece6'); }
  if (S.k === 'blind') { R(0.24, 0.46, 2.26, 2.86, '#3a2114'); R(0.24, 1.15, 2.26, 1.9, '#efe6da'); g.fillStyle = '#3a2114'; g.beginPath(); g.ellipse(X(1.25), (IH - 1.52) * sy, 0.3 * sx, 0.3 * sy, 0, 0, 7); g.fill(); R(1.16, 1.36, 1.34, 1.42, '#efe6da'); R(1.22, 1.36, 1.28, 1.68, '#efe6da'); R(2.42, 0.32, 3.24, 2.18, '#3a2114'); }
  if (S.k === 'hair') { for (const x of [0.55, 1.25, 1.95]) { R(x - 0.24, 1.2, x + 0.24, 2.2, '#cfd8d9'); R(x - 0.2, 1.24, x + 0.2, 2.16, '#8b9899'); R(x - 0.2, 0.75, x + 0.2, 1.12, '#17181a'); R(x - 0.03, 0.5, x + 0.03, 0.75, '#aab0b3'); } person(1.6, 0.6, 0.85, '#1c1d20'); ell(1.25, 1.24, 0.09, 0.12, '#5b4030'); }
  if (S.k === 'flower') { for (let i = 0; i < 150; i++) { const x = 0.3 + r() * 1.9, y = 0.55 + r() * r() * 1.5; ell(x, y, 0.07, 0.05, `hsl(${r.int(85, 130)},34%,${r.int(20, 34)}%)`); if (i % 2) ell(x + 0.02, y + 0.06, 0.05, 0.04, r.pick(['#d9486a', '#e9e2ea', '#e8b63c', '#a5338a', '#d6432e', '#e58ca6'])); } }
  if (S.k === 'book') { shelf(0.3, 3.3, [0.95, 1.27, 1.59, 1.91, 2.23], (x, y) => { const w0 = r.range(0.025, 0.055); R(x, y, x + w0, y + r.range(0.17, 0.26), hue(0, 360, r.int(15, 45), 38)); return w0 + 0.004; }); for (let i = 0; i < 7; i++) { const x = 0.32 + i * 0.27; R(x, 0.5, x + 0.18, 0.78, hue(0, 360, 40, 46)); R(x + 0.03, 0.62, x + 0.15, 0.7, 'rgba(255,255,255,.7)'); } }
  if (S.k === 'dress') { R(0.3, 2.02, 3.3, 2.05, '#8a8d90'); for (let x = 0.35; x < 3.25; x += 0.07) R(x, 1.15 + r() * 0.2, x + 0.06, 2.02, hue(0, 360, 18, 38)); for (const [x, c] of [[0.7, '#7c2f3b'], [1.3, '#d8cfc0'], [1.88, '#26344c']]) { ell(x, 2.2, 0.075, 0.11, '#e4ded4'); R(x - 0.17, 1.45, x + 0.17, 2.04, c); ell(x, 1.36, 0.2, 0.34, c); R(x - 0.09, 0.5, x - 0.03, 1.1, '#e4ded4'); R(x + 0.03, 0.5, x + 0.09, 1.1, '#e4ded4'); } }
  if (S.k === 'optic') { shelf(0.3, 2.25, [1.0, 1.3, 1.6, 1.9, 2.2], (x, y) => { ell(x + 0.06, y + 0.09, 0.05, 0.035, '#20262a'); ell(x + 0.17, y + 0.09, 0.05, 0.035, '#20262a'); return 0.28; }); R(0.4, 0.5, 2.1, 0.9, '#e8ecee'); person(2.8, 0.6, 0.85, '#e9eef0'); }
  if (S.k === 'tech') { shelf(0.3, 3.3, [0.95, 1.55, 2.1], (x, y) => { const w0 = r.range(0.3, 0.55); R(x, y, x + w0, y + 0.36, '#0c0e10'); vgrad(x + 0.02, y + 0.03, x + w0 - 0.02, y + 0.33, `hsl(${r.int(180, 260)},50%,56%)`, `hsl(${r.int(10, 300)},45%,30%)`); return w0 + 0.08; }); }
  // keretek, ajtó, matricák
  const keep = (x0, y0, x1, y1) => { g.save(); g.beginPath(); g.rect(X(x0, x1 - x0), (IH - y1) * sy, (x1 - x0) * sx, (y1 - y0) * sy); g.restore(); }; void keep;
  R(0.14, 2.86, 3.46, 2.98, FR); R(0.14, 0.42, 2.3, 0.47, FR); R(0.14, 0.4, 0.24, 2.98, FR); R(2.26, 0, 2.42, 2.98, FR); R(3.24, 0, 3.46, 2.98, FR); R(2.26, 2.18, 3.46, 2.3, FR); R(2.26, 0.02, 3.46, 0.32, FR); if (seed % 3) R(1.23, 0.42, 1.28, 2.9, FR);
  R(2.5, 0.95, 2.54, 1.4, '#c5cace'); R(2.72, 1.35, 3.0, 1.6, '#f2f0ea'); for (let k = 0; k < 4; k++) R(2.76, 1.4 + k * 0.045, 2.96, 1.415 + k * 0.045, '#555'); if (S.k !== 'blind') { R(1.7, 1.95, 2.18, 2.2, 'rgba(240,238,230,.75)'); R(1.76, 2.05, 2.1, 2.1, '#8a2b2b'); }
  for (const q of glass) box(m, ...q, '#000');
  // cégtábla
  R(0.14, 3.04, 3.46, 3.56, S.bg); vgrad(0.14, 3.04, 3.46, 3.56, 'rgba(255,255,255,.1)', 'rgba(0,0,0,.2)'); text(g, S, px + 0.14 * sx, (IH - 3.56) * sy, 3.32 * sx, 0.52 * sy, sx / sy); R(0.1, 3.56, 3.5, 3.6, '#8d8a84'); R(0.14, 2.98, 3.46, 3.03, 'rgba(0,0,0,.5)');
  g.restore();
}
function text(g, S, x, y, w, h, asp = 1) {
  g.save(); g.translate(x + w / 2, y + h * 0.54); g.scale(asp, 1); g.fillStyle = S.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = S.k === 'cafe' || S.k === 'dine' || S.k === 'book' || S.k === 'bread' ? '700 SZpx Georgia, "Times New Roman", serif' : '700 SZpx "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif';
  let z = h * 0.66; g.font = f.replace('SZ', z.toFixed(1)); const mw = (w / asp) * 0.86, tw = g.measureText(S.n).width; if (tw > mw) g.font = f.replace('SZ', ((z * mw) / tw).toFixed(1)); g.fillText(S.n, 0, 0); g.restore();
}
/** Nagy felbontású cégtáblák: rétegenként nyolc, egymás alatt (512 × 64 képpont). */
export function signSheet(g, from) { for (let i = 0; i < 8; i++) { const S = SHOPS[from + i], y = i * 64; g.fillStyle = S.bg || '#777'; g.fillRect(0, y, 512, 64); if (!S.n) continue; const q = g.createLinearGradient(0, y, 0, y + 64); q.addColorStop(0, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = q; g.fillRect(0, y, 512, 64); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + 61, 512, 3); text(g, S, 0, y, 512, 64); } }

/** Utcai atlasz, 4 × 4 mező (128 képpont). */
export const UT = { MANHOLE: 0, DRAIN: 1, CROSS: 2, CUP: 3, SCISSORS: 4, GLASSES: 5, POSTER1: 6, POSTER2: 7, TIMES: 8, BOX: 9, PLANK: 10, POSTER3: 11, ATM: 12, PARKING: 13, SOIL: 14, POSTER4: 15 };
export function streetSheet(g) {
  const r = rng(77), at = (k, f) => { g.save(); g.translate((k % 4) * 128, (k >> 2) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); f(); g.restore(); }, F = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, O = (c, x, y, a, b = a) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }, T = (s, x, y, z, c, f = '700') => { g.fillStyle = c; g.font = `${f} ${z}px "Barlow Semi Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.fillText(s, x, y); }, noise = (n, a) => { for (let i = 0; i < n; i++) { const v = r.int(0, 255); F(`rgba(${v},${v},${v},${a})`, r() * 128, r() * 128, 3, 3); } };
  at(0, () => { F('#5e5f5f', 0, 0, 128, 128); noise(500, 0.09); O('#2a2a2a', 64, 64, 61); O('#6d6a66', 64, 64, 58); O('#3b3a39', 64, 64, 51); O('#5f5c59', 64, 64, 49); for (let y = -5; y < 6; y++) for (let x = -5; x < 6; x++) if (Math.hypot(x, y) < 5.1) { F('#74716d', 64 + x * 9 - 3 + (y % 2) * 4, 64 + y * 9 - 2, 6, 4); F('#33312f', 64 + x * 9 - 3 + (y % 2) * 4, 64 + y * 9 + 2, 6, 2); } O('#1c1b1a', 64, 26, 5, 3); O('#1c1b1a', 64, 102, 5, 3); });
  at(1, () => { F('#4b4b4a', 0, 0, 128, 128); F('#77746f', 4, 4, 120, 120); for (let i = 0; i < 9; i++) { F('#0d0d0d', 12, 11 + i * 12.4, 104, 7); F('#8f8b85', 12, 9 + i * 12.4, 104, 2); } F('#77746f', 60, 6, 8, 116); });
  at(2, () => { F('#0c1d14', 0, 0, 128, 128); F('#25c46a', 46, 10, 36, 108); F('#25c46a', 10, 46, 108, 36); F('#0c1d14', 54, 18, 20, 92); F('#0c1d14', 18, 54, 92, 20); F('#5cf09a', 60, 24, 8, 80); F('#5cf09a', 24, 60, 80, 8); });
  at(3, () => { F('#241a15', 0, 0, 128, 128); g.strokeStyle = '#e8d6b6'; g.lineWidth = 4; g.strokeRect(7, 7, 114, 114); O('#e8d6b6', 60, 78, 28, 24); F('#e8d6b6', 32, 54, 56, 24); g.beginPath(); g.arc(90, 68, 11, -1.5, 1.6); g.stroke(); F('#e8d6b6', 26, 104, 68, 5); for (const x of [48, 60, 72]) { g.beginPath(); g.moveTo(x, 46); g.bezierCurveTo(x - 8, 38, x + 8, 32, x, 22); g.stroke(); } });
  at(4, () => { F('#141517', 0, 0, 128, 128); g.strokeStyle = '#dedede'; g.lineWidth = 6; for (const s of [1, -1]) { g.beginPath(); g.moveTo(64 - s * 26, 16); g.lineTo(64 + s * 16, 84); g.stroke(); g.beginPath(); g.arc(64 + s * 22, 98, 12, 0, 7); g.stroke(); } });
  at(5, () => { F('#0f4c75', 0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(37, 66, 23, 0, 7); g.moveTo(114, 66); g.arc(91, 66, 23, 0, 7); g.moveTo(60, 62); g.lineTo(68, 62); g.stroke(); });
  const poster = (k, bg, f) => at(k, () => { F('#d9d9d6', 0, 0, 128, 128); g.fillStyle = bg(); g.fillRect(3, 3, 122, 122); f(); }), gr = (a, b) => () => { const q = g.createLinearGradient(0, 0, 60, 128); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  poster(6, gr('#f3b23c', '#c5402c'), () => { O('rgba(255,240,200,.85)', 88, 42, 24); T('NYÁRI', 44, 78, 26, '#fff'); T('FESZTIVÁL', 64, 100, 22, '#fff'); T('Margitsziget · július', 64, 117, 10, '#fff', '500'); });
  poster(7, gr('#1b2c48', '#47678f'), () => { for (let i = 0; i < 40; i++) F('rgba(255,255,255,.6)', r() * 122 + 3, r() * 60 + 3, 1.5, 1.5); g.fillStyle = '#0d1522'; g.beginPath(); g.moveTo(3, 88); for (let x = 3; x < 126; x += 8) g.lineTo(x, 84 - r() * 26); g.lineTo(125, 125); g.lineTo(3, 125); g.fill(); T('ÉJSZAKAI VÁROS', 64, 106, 17, '#f5e3b5'); T('kiállítás', 64, 119, 11, '#cfd8e6', '500'); });
  poster(11, () => '#e8eef0', () => { O('#2c9a78', 64, 48, 32); F('#fff', 57, 26, 14, 44); F('#fff', 42, 41, 44, 14); T('ADJ VÉRT!', 64, 102, 22, '#a71e28'); T('Egy óra. Három élet.', 64, 117, 10, '#333', '500'); });
  poster(15, gr('#dfe8d8', '#7fae7a'), () => { g.strokeStyle = '#1d3b2a'; g.lineWidth = 4; g.beginPath(); g.arc(42, 62, 15, 0, 7); g.moveTo(103, 62); g.arc(88, 62, 15, 0, 7); g.moveTo(42, 62); g.lineTo(56, 40); g.lineTo(80, 40); g.lineTo(88, 62); g.moveTo(56, 40); g.lineTo(66, 62); g.lineTo(80, 40); g.stroke(); T('BRINGÁZZ!', 64, 102, 22, '#1d3b2a'); });
  at(8, () => { F('#f4f4ef', 0, 0, 128, 128); F('#123d73', 0, 0, 128, 24); T('MENETREND', 64, 18, 15, '#fff'); for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) F(x ? '#6d7176' : '#123d73', 6 + x * 13.4, 31 + y * 7.4, x ? 9 : 10, 2.6); });
  at(9, () => { F('#8b9188', 0, 0, 128, 128); noise(300, 0.05); F('#5d625b', 62, 4, 3, 120); for (let i = 0; i < 6; i++) { F('#646a62', 14, 14 + i * 5, 38, 2); F('#646a62', 76, 14 + i * 5, 38, 2); } F('#d9b52a', 82, 58, 22, 20); T('!', 93, 75, 18, '#111'); g.strokeStyle = 'rgba(40,60,120,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(10, 100); g.bezierCurveTo(30, 60, 34, 120, 52, 86); g.stroke(); F('#2b2e29', 56, 62, 4, 12); });
  at(10, () => { for (let i = 0; i < 4; i++) { F(['#7c5734', '#6f4d2d', '#845e39', '#74512f'][i], 0, i * 32, 128, 30); F('#1d140c', 0, i * 32 + 30, 128, 2); for (let k = 0; k < 12; k++) F('rgba(30,16,6,.22)', r() * 60, i * 32 + r() * 28, r.range(40, 120), 1); } });
  at(12, () => { F('#23415e', 0, 0, 128, 128); F('#0b1218', 30, 26, 68, 42); F('#6fb7e8', 34, 30, 60, 34); F('#9aa3aa', 30, 76, 40, 30); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) F('#2b3035', 34 + x * 12, 79 + y * 9, 8, 6); T('PÉNZ', 64, 19, 16, '#fff'); });
  at(13, () => { F('#1d4f9a', 0, 0, 128, 128); T('P', 64, 62, 62, '#fff'); F('#dfe4e8', 20, 74, 88, 44); F('#1a2320', 28, 80, 46, 14); for (let k = 0; k < 4; k++) F('#444', 28 + k * 13, 100, 9, 8); });
  at(14, () => { F('#3b2c1f', 0, 0, 128, 128); noise(500, 0.08); for (let i = 0; i < 420; i++) O(`hsl(${r.int(80, 125)},36%,${r.int(16, 32)}%)`, r() * 128, r() * 128, 5, 3); for (let i = 0; i < 90; i++) { const x = r() * 128, y = r() * 128, c = r.pick(['#d64545', '#efe7ef', '#e7b93a', '#b04a9a']); O(c, x, y, 4); O('#f3e08a', x, y, 1.4); } });
}
