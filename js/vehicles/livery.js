// A mentőautó matricázása: két, tekercsszerűen kiterített oldal (far – oldal – orr) és a tető–szélvédő–géptető csíkja egyetlen textúrán.
// Vele párhuzamosan készül az anyagtérkép: vörös = műanyag, zöld = a fülke átlátszó üvege, kék = sötétített üveg, fekete = fényezés és fólia.
import * as THREE from 'three';
import { Q0, Q1, LID, lidA, rearQ } from './vanbody.js';

const YEL = '#f6df12', LIME = '#c3e018', ORG = '#ff4a14', NAVY = '#15208c', DARK = '#212428', GLASS = '#0a0d10';
const YB = 0.24, YT = 2.64, H = YT - YB, W = Q1 - Q0, PLASTIC = '#f00', CLEAR = '#0f0', TINT = '#00f', PAINT = '#000';
const font = (px, w = 700, i = '') => `${i}${w} ${px}px Arial, "Helvetica Neue", Helvetica, sans-serif`;

/** Két vászonra (szín + anyag) egyszerre rajzoló toll, méterben. */
class Pen {
  constructor(g, m) { this.g = g; this.m = m; }
  each(f) { f(this.g, 0); f(this.m, 1); }
  save() { this.each((c) => c.save()); } restore() { this.each((c) => c.restore()); }
  tf(...a) { this.each((c) => c.transform(...a)); return this; }
  clip(x, y, w, h) { this.each((c) => { c.beginPath(); c.rect(x, y, w, h); c.clip(); }); }
  path(p, close = true) { return (c) => { c.beginPath(); if (typeof p === 'function') p(c); else p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); }; }
  fill(p, col, mat = PAINT) { const f = this.path(p); this.each((c, i) => { c.fillStyle = i ? mat : col; f(c); c.fill(); }); return this; }
  rect(x0, y0, x1, y1, col, mat = PAINT) { return this.fill([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], col, mat); }
  line(p, w, col, mat = null, close = false) { const f = this.path(p, close); this.each((c, i) => { if (i && !mat) return; c.strokeStyle = i ? mat : col; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'butt'; f(c); c.stroke(); }); return this; }
  /** Szöveg: a méteres rendszer y tengelye felfelé mutat, ezért itt visszafordul. */
  text(s, x, y, h, col, o = {}) {
    this.each((c, i) => { c.save(); c.translate(x, y); c.scale((o.sx ?? 1) * 0.01 * h, -0.01 * h); c.font = font(136, o.w ?? 700, o.i ? 'italic ' : ''); c.textAlign = o.a || 'center'; c.textBaseline = 'alphabetic'; if ('letterSpacing' in c) c.letterSpacing = (o.ls ?? 0) + 'px';
      if (o.out) { c.strokeStyle = i ? PAINT : o.out; c.lineWidth = o.ow ?? 16; c.lineJoin = 'round'; c.strokeText(s, 0, 0); } c.fillStyle = i ? PAINT : col; c.fillText(s, 0, 0); c.restore(); });
  }
}

const poly = (c, p) => p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
/** Az élet csillaga kígyós bottal; r: a függőleges ág fele. */
function starOfLife(P, x, y, r, w, border, snake = true) {
  const arms = (e) => (c) => { for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3, C = Math.cos(a), S = Math.sin(a), q = w + e, l = r + e; const T = ([u, v]) => [x + u * C - v * S, y + u * S + v * C]; const Q = [[-q, -l], [q, -l], [q, l], [-q, l]].map(T); c.moveTo(...Q[0]); for (let i = 1; i < 4; i++) c.lineTo(...Q[i]); c.lineTo(...Q[0]); } };
  if (border) P.fill(arms(border), '#ffffff'); P.fill(arms(0), NAVY); if (!snake) return;
  P.rect(x - r * 0.028, y - r * 0.86, x + r * 0.028, y + r * 0.86, '#ffffff'); P.fill((c) => c.arc(x, y + r * 0.86, r * 0.045, 0, 7), '#ffffff');
  for (const [lw, col] of [[0.115, NAVY], [0.075, '#ffffff']]) P.line((c) => { for (let i = 0; i <= 60; i++) { const t = i / 60, u = Math.sin(t * Math.PI * 3.6 + 0.5) * r * lerp(0.17, 0.07, t), v = lerp(0.62, -0.62, t) * r; if (i) c.lineTo(x - u, y + v); else c.moveTo(x - u, y + v); } }, r * lw, col);
  P.fill((c) => c.ellipse(x - r * 0.13, y + r * 0.64, r * 0.085, r * 0.055, 0.5, 0, 7), '#ffffff');
}
const lerp = (a, b, t) => a + (b - a) * t;
/** Köríves felirat a kerek jelvényen. */
function ringText(P, s, x, y, r, h, col, a0, a1) { const n = s.length; for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n); P.each((c, m) => { c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); c.rotate(a - Math.PI / 2); c.scale(0.01 * h, -0.01 * h); c.font = font(136, 700); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = m ? PAINT : col; c.fillText(s[i], 0, 0); c.restore(); }); } }
function emblem(P, x, y, r) {
  const dot = (q, col) => P.fill((c) => c.arc(x, y, r * q, 0, 7), col); dot(1.03, '#ffffff'); dot(1, '#5c6f9e'); dot(0.97, '#ffffff'); dot(0.955, '#3c5390'); dot(0.66, '#ffffff'); ringText(P, 'ORSZÁGOS MENTŐSZOLGÁLAT', x, y, r * 0.74, r * 0.17, '#ffffff', Math.PI * 1.22, -Math.PI * 0.22);
  starOfLife(P, x, y, r * 0.52, r * 0.125, 0, true);
  // nemzetiszínű szalag
  ['#d2232a', '#ffffff', '#2f8f4a'].forEach((col, i) => { const f = (t) => y - r * (0.82 + i * 0.13) + Math.sin(t * Math.PI) * r * 0.09; P.fill((c) => { for (let k = 0; k <= 12; k++) { const t = k / 12, X = x + lerp(-0.7, 0.7, t) * r; if (k) c.lineTo(X, f(t)); else c.moveTo(X, f(t)); } for (let k = 12; k >= 0; k--) { const t = k / 12; c.lineTo(x + lerp(-0.7, 0.7, t) * r, f(t) - r * 0.135); } }, col); });
}
/** Telefonkagyló a segélyhívó szám elé. */
function phone(P, x, y, h, col, out) { const f = (c) => { c.moveTo(x + h * 0.22, y + h); c.bezierCurveTo(x - h * 0.42, y + h * 0.92, x - h * 0.42, y + h * 0.08, x + h * 0.1, y); c.lineTo(x + h * 0.2, y + h * 0.2); c.lineTo(x + h * 0.02, y + h * 0.3); c.bezierCurveTo(x - h * 0.1, y + h * 0.45, x - h * 0.06, y + h * 0.66, x + h * 0.08, y + h * 0.74); c.lineTo(x + h * 0.26, y + h * 0.72); }; if (out) P.line(f, h * 0.2, out, PAINT, true); P.fill(f, col); }
/** Ferdén csíkozott mező: a zöldessárga lapok alja előrébb áll. dir: az orr iránya a vásznon. */
function hatch(P, x0, x1, y0, y1, first, step, w, slant, m, col = LIME) { P.save(); P.clip(x0 + m, y0 + m, x1 - x0 - 2 * m, y1 - y0 - 2 * m); for (let x = first; x < x1 + step; x += step) P.fill([[x, y0], [x + w, y0], [x + w - slant, y1], [x - slant, y1]], col); P.restore(); }

/** Egy oldal. Az origó a z = 0, az x tengely az orr felé mutat (tükrözött vásznon is); T: feliratokhoz visszafordító szorzó. */
function side(P, dir) {
  const gap = (p, w = 0.007) => P.line(p, w, 'rgba(40,32,4,.8)'), text = (s, x, y, h, col, o = {}) => { P.save(); P.tf(dir, 0, 0, 1, x, 0); P.text(s, 0, y, h, col, o); P.restore(); };
  const flip = (x, f) => { P.save(); P.tf(dir, 0, 0, 1, x, 0); f(); P.restore(); };
  P.rect(Q0 - 0.1, YB - 0.1, Q1 + 0.1, YT + 0.1, YEL);
  // finom árnyalás: a lemez alul és a perem alatt sötétebb
  // nagy csillag a hátsó sarkon, sárga–narancs háromszögekkel
  P.save(); P.clip(-2.905, 0.84, 1.6, 1.5); starOfLife(P, -2.42, 1.585, 0.72, 0.2, 0.05, false); flip(-2.42, () => { P.save(); P.restore(); });
  const tri = (a, b, c) => { P.line([a, b, c], 0.022, ORG, null, true); }; tri([-2.1, 2.27], [-2.12, 2.02], [-1.9, 2.17]); tri([-1.93, 1.585], [-1.7, 1.7], [-1.7, 1.47]); tri([-2.1, 0.9], [-2.12, 1.15], [-1.9, 1.0]); P.restore();
  flip(-2.42, () => { const r = 0.72; P.rect(-0.022, 1.585 - r * 0.86, 0.022, 1.585 + r * 0.9, '#ffffff'); P.fill((c) => c.arc(0, 1.585 + r * 0.9, 0.034, 0, 7), '#ffffff'); for (const [lw, col] of [[0.082, NAVY], [0.052, '#ffffff']]) P.line((c) => { for (let i = 0; i <= 70; i++) { const t = i / 70, u = Math.sin(t * Math.PI * 3.6 + 0.4) * lerp(0.12, 0.045, t), v = lerp(0.46, -0.5, t); if (i) c.lineTo(-u, 1.585 + v); else c.moveTo(-u, 1.585 + v); } }, lw, col); P.fill((c) => c.ellipse(-0.085, 1.585 + 0.475, 0.06, 0.036, 0.4, 0, 7), '#ffffff'); });
  // narancs sáv zöldessárga ferde mezőkkel
  const band = [[-2.06, 0.835], [-1.82, 1.215], [1.55, 1.215], [2.2, 1.17], [2.5, 1.09], [2.78, 0.875], [2.62, 0.845], [2.45, 0.86], [2.2, 0.965], [1.95, 1.0], [1.66, 0.955], [1.42, 0.835]];
  P.fill(band, ORG); P.save(); P.each((c) => { c.beginPath(); poly(c, [[-1.98, 0.88], [-1.79, 1.17], [1.55, 1.17], [2.2, 1.125], [2.46, 1.06], [2.7, 0.885], [2.6, 0.885], [2.45, 0.91], [2.2, 1.01], [1.95, 1.045], [1.62, 1.0], [1.4, 0.88]]); c.clip(); }); for (let i = 0; i < 10; i++) { const x = -1.62 + i * 0.5; P.fill([[x, 0.84], [x + 0.32, 0.84], [x + 0.08, 1.22], [x - 0.24, 1.22]], LIME); } P.restore();
  P.line([[-2.06, 0.835], [1.42, 0.835], [1.66, 0.955], [1.95, 1.0], [2.2, 0.965], [2.45, 0.86], [2.62, 0.845], [2.78, 0.875]], 0.012, YEL);
  // műanyag védősáv, lökhárítók, küszöb
  P.rect(-2.9, 0.575, 1.5, 0.822, DARK, PLASTIC); P.fill([[2.3, YB - 0.1], [2.3, 0.6], [2.42, 0.8], [2.56, 0.822], [2.74, 0.85], [2.9, 0.872], [3.05, 0.868], [3.22, 0.84], [Q1 + 0.1, 0.8], [Q1 + 0.1, YB - 0.1]], DARK, PLASTIC);
  P.fill([[Q0 - 0.1, YB - 0.1], [Q0 - 0.1, 0.565], [-2.62, 0.565], [-2.5, 0.32], [-2.5, YB - 0.1]], DARK, PLASTIC); P.rect(-2.9, 0.565, -2.62, 0.8, DARK, PLASTIC); P.rect(-2.9, YB - 0.1, 2.3, 0.272, '#1a1c1f', PLASTIC);
  P.line([[-2.62, 0.573], [2.32, 0.573]], 0.008, '#0c0d0e'); P.line([[-2.9, 0.824], [1.5, 0.824]], 0.006, '#0c0d0e');
  // alsó, narancs keretes csíkozás
  const box = (a, b) => { P.rect(a, 0.315, b, 0.545, ORG); hatch(P, a, b, 0.315, 0.545, a - 0.02, 0.215, 0.135, 0.15, 0.03); P.line([[a, 0.315], [b, 0.315], [b, 0.545], [a, 0.545]], 0.008, YEL, null, true); };
  P.rect(-1.36, 0.315, -1.12, 0.545, ORG); box(-1.1, 0.44); P.rect(0.46, 0.315, 0.62, 0.545, ORG); box(0.64, 1.39); P.rect(-2.56, 0.36, -2.38, 0.52, ORG); P.rect(-2.535, 0.385, -2.405, 0.495, LIME);
  // sötétített oldalablak ívelt aljjal, benne a tolóajtó üvege
  P.fill((c) => { c.moveTo(-1.02, 2.205); c.bezierCurveTo(-0.92, 1.99, -0.86, 1.86, -0.6, 1.79); c.bezierCurveTo(-0.2, 1.69, 0.2, 1.65, 0.485, 1.585); c.lineTo(0.485, 2.205); }, '#0b0d10', TINT); P.line((c) => c.roundRect(-0.28, 1.78, 0.44, 0.34, 0.04), 0.008, '#1d2227');
  P.fill([[0.5, 1.45], [0.5, 2.205], [0.64, 2.205], [0.64, 1.45]], '#101215', TINT);
  // vezetőfülke ablaka: gumiszegély, üveg, háromszögablak, tükörtalp
  P.fill((c) => { c.moveTo(0.56, 2.19); c.lineTo(1.14, 2.19); c.bezierCurveTo(1.3, 2.18, 1.4, 2.1, 1.5, 1.98); c.lineTo(2.03, 1.33); c.lineTo(1.7, 1.33); c.bezierCurveTo(1.2, 1.37, 0.9, 1.44, 0.62, 1.44); c.lineTo(0.56, 1.5); }, '#0e1012', TINT);
  P.fill((c) => { c.moveTo(0.69, 2.145); c.lineTo(1.14, 2.145); c.lineTo(1.18, 2.14); c.lineTo(1.18, 1.43); c.bezierCurveTo(1.0, 1.455, 0.86, 1.485, 0.69, 1.49); }, GLASS, CLEAR); P.fill((c) => { c.moveTo(1.215, 2.135); c.bezierCurveTo(1.32, 2.11, 1.4, 2.02, 1.48, 1.93); c.lineTo(1.8, 1.53); c.lineTo(1.8, 1.41); c.lineTo(1.215, 1.425); }, GLASS, CLEAR);
  // ajtórések
  gap([[0.545, 0.29], [0.545, 1.42], [0.55, 2.235], [1.16, 2.235], [1.4, 2.13], [1.55, 1.97]]); gap([[2.08, 1.3], [1.72, 1.3], [1.7, 1.1], [1.62, 0.98]], 0.006); gap([[1.62, 0.98], [1.52, 0.86], [1.5, 0.3]]);
  gap([[-1.09, 0.29], [-1.09, 2.28], [0.5, 2.28], [0.5, 0.29]]); gap([[-2.62, 1.33], [-2.62, 2.17], [-1.2, 2.17], [-1.2, 1.33], [-2.62, 1.33]], 0.004); gap([[-2.905, 0.57], [-2.905, 2.33]], 0.005);
  // feliratok
  text('ORSZÁGOS MENTŐSZOLGÁLAT', -0.86, 1.262, 0.092, NAVY, { w: 700, ls: 2, sx: 0.88 }); flip(-0.83, () => emblem(P, 0, 1.585, 0.165));
  flip(dir > 0 ? -0.6 : -0.16, () => { P.text('Hivatás', 0, 1.58, 0.058, '#121315', { a: 'left', w: 800, sx: 0.84 }); P.text('az Életért!', 0, 1.488, 0.058, '#121315', { a: 'left', w: 800, sx: 0.84 }); });
  // tetősapka: perem, narancs keretes csík, segélyhívó és honlap
  P.line([[-2.95, 2.337], [0.4, 2.337], [0.95, 2.31], [1.3, 2.23], [1.62, 2.08]], 0.009, 'rgba(60,50,6,.75)'); P.fill([[-0.98, 2.43], [-0.9, 2.355], [0.75, 2.352], [1.05, 2.315], [1.28, 2.255], [1.3, 2.275], [1.02, 2.352], [0.6, 2.395], [-0.72, 2.4]], ORG); P.fill([[-0.9, 2.41], [-0.86, 2.372], [0.74, 2.37], [0.9, 2.353], [0.6, 2.38], [-0.74, 2.385]], YEL); P.rect(-2.44, 2.352, -1.9, 2.366, ORG);
  P.rect(-0.16, 2.37, 0.1, 2.42, '#17191b', PLASTIC); P.rect(-0.14, 2.385, 0.08, 2.405, '#4c5156', PLASTIC); // környezetfény
  flip(-1.82, () => { phone(P, -0.29, 2.4, 0.14, '#174a96'); P.text('112', 0.06, 2.4, 0.14, '#174a96', { w: 700, ls: 8 }); }); text('www.mentok.hu', 0.12, 2.448, 0.07, '#174a96', { w: 700, i: 1, sx: 1, ls: 4 });
}
/** A far, hátulról nézve: x jobbra. */
function rear(P) {
  const gap = (p, w = 0.007) => P.line(p, w, 'rgba(40,32,4,.85)'), RO = '#ff6a12', RED = '#e2321c';
  P.rect(-0.98, 0.565, 0.98, YT, YEL); P.rect(-0.98, YB - 0.1, 0.98, 0.565, DARK, PLASTIC); P.rect(-0.85, 2.302, 0.85, 2.34, ORG); P.line([[-0.9, 2.345], [0.9, 2.345]], 0.008, 'rgba(60,50,6,.7)');
  // narancs mező az ablakok alatt, a széleken felfut
  P.fill((c) => { c.moveTo(-0.98, 1.78); c.lineTo(-0.77, 1.78); c.lineTo(-0.77, 1.3); c.lineTo(0.77, 1.3); c.lineTo(0.77, 1.78); c.lineTo(0.98, 1.78); c.lineTo(0.98, 1.2); c.bezierCurveTo(0.7, 1.14, 0.5, 1.13, 0.42, 1.07); c.bezierCurveTo(0.34, 1.0, 0.2, 0.985, 0, 0.985); c.bezierCurveTo(-0.2, 0.985, -0.34, 1.0, -0.42, 1.07); c.bezierCurveTo(-0.5, 1.13, -0.7, 1.14, -0.98, 1.2); }, RO);
  // ferde csíkok
  for (const s of [1, -1]) { P.save(); P.each((c) => { c.beginPath(); poly(c, [[0.012 * s, 0.79], [0.012 * s, 0.97], [0.3 * s, 0.97], [0.44 * s, 1.03], [0.78 * s, 1.08], [0.78 * s, 0.94], [0.44 * s, 0.86], [0.3 * s, 0.79]]); c.closePath(); c.clip(); }); for (let i = 0; i < 5; i++) { const x = -0.06 + i * 0.23; P.fill([[s * x, 1.12], [s * (x + 0.115), 1.12], [s * (x + 0.29), 0.76], [s * (x + 0.175), 0.76]], RED); } P.restore(); }
  // ablakok: ívelt aljú, sötétített üveg középen osztva
  P.fill((c) => { c.moveTo(-0.7, 2.13); c.quadraticCurveTo(-0.745, 2.13, -0.75, 2.08); c.lineTo(-0.772, 1.5); c.bezierCurveTo(-0.77, 1.4, -0.6, 1.39, -0.36, 1.335); c.lineTo(0.36, 1.335); c.bezierCurveTo(0.6, 1.39, 0.77, 1.4, 0.772, 1.5); c.lineTo(0.75, 2.08); c.quadraticCurveTo(0.745, 2.13, 0.7, 2.13); }, '#0b0e11', TINT);
  for (const s of [1, -1]) P.line((c) => c.roundRect(s > 0 ? 0.12 : -0.68, 1.5, 0.56, 0.56, 0.08), 0.007, '#1a2026');
  emblem(P, -0.36, 1.72, 0.165); phone(P, 0.2, 1.62, 0.17, '#4db4f2', '#ffffff'); P.text('112', 0.47, 1.62, 0.17, '#3fa9ee', { w: 700, out: '#ffffff', ow: 14, ls: 4 });
  P.text('AMBULANCE', 0.01, 1.17, 0.105, '#4d4fa8', { w: 700, sx: 0.95, ls: 3 });
  // ajtók körvonala, zárfedél, rendszámmélyedés
  gap((c) => c.roundRect(-0.8, 0.585, 1.6, 1.66, 0.07), 0.008); gap([[0, 0.585], [0, 2.245]], 0.011); P.fill((c) => c.roundRect(-0.09, 1.335, 0.18, 0.21, 0.04), '#1b2025', PLASTIC); P.fill((c) => c.arc(0, 1.43, 0.045, 0, 7), '#8f979c'); P.fill((c) => c.arc(0, 1.43, 0.036, 0, 7), '#20252a', PLASTIC);
  P.fill((c) => c.roundRect(-0.7, 0.775, 0.62, 0.035, 0.015), '#15171a', PLASTIC); P.fill((c) => c.roundRect(0.03, 1.0, 0.2, 0.07, 0.03), '#c9b60e'); P.text('104', 0.56, 0.66, 0.07, NAVY, { w: 800 });
  P.line([[-0.98, 0.565], [0.98, 0.565]], 0.01, '#0c0d0e');
}
/** Tető, szélvédő, géptető: x előre (középvonali hossz), y = oldalirány (+ bal). */
function lid(P, seen) {
  P.rect(-0.1, -1.05, LID + 0.1, 1.05, YEL); const a = lidA;
  // tető: bordák és perem
  for (const y of [-0.55, -0.3, 0.3, 0.55]) P.line([[a(-2.5), y], [a(0.2), y]], 0.016, 'rgba(110,92,0,.35)');
  // fényvisszaverő mezők a szélvédő fölött
  for (const s of [1, -1]) { P.fill([[a(1.385), s * 0.12], [a(1.385), s * 0.8], [a(1.5), s * 0.86], [a(1.56), s * 0.3], [a(1.5), s * 0.1]], ORG); P.fill([[a(1.41), s * 0.2], [a(1.41), s * 0.76], [a(1.485), s * 0.8], [a(1.53), s * 0.32], [a(1.49), s * 0.24]], '#cfd6da'); }
  // szélvédő: fekete kerámiaszegély, üveg
  const gl = (m, b, t) => [[a(1.645 + m), -t], [a(1.645 + m), t], [a(2.215 - m * 1.5), b], [a(2.215 - m * 1.5), -b]]; P.fill(gl(0, 0.915, 0.86), '#0b0c0e', TINT); P.fill(gl(0.03, 0.87, 0.825), GLASS, CLEAR); P.fill((c) => c.roundRect(a(1.66), -0.1, 0.13, 0.2, 0.03), '#0b0c0e', TINT); P.save(); P.tf(0, 1, -1, 0, a(1.74), 0); P.text('104', 0, 0, 0.075, '#ff2a1c', { w: 700, ls: 6 }); P.restore(); P.rect(a(2.13), 0.55, a(2.165), 0.66, '#dfe8e2'); P.rect(a(2.13), -0.66, a(2.165), -0.52, '#dfe8e2');
  // vízlefolyó rács és géptető
  P.fill([[a(2.19), -0.94], [a(2.19), 0.94], [a(2.235), 0.9], [a(2.225), 0], [a(2.235), -0.9]], '#15171a', PLASTIC);
  for (const s of [1, -1]) P.fill([[a(2.23), s * 0.34], [a(2.23), s * 0.8], [a(2.31), s * 0.78], [a(2.33), s * 0.46], [a(2.29), s * 0.36]], '#16181b', PLASTIC);
  for (const s of [1, -1]) { P.fill((c) => { c.moveTo(a(2.21), s * 1.05); c.lineTo(a(2.23), s * 0.88); c.bezierCurveTo(a(2.45), s * 0.86, a(2.75), s * 0.7, LID + 0.05, s * 0.52); c.lineTo(LID + 0.05, s * 1.05); }, ORG); P.line((c) => { c.moveTo(a(2.23), s * 0.88); c.bezierCurveTo(a(2.45), s * 0.86, a(2.75), s * 0.7, LID + 0.05, s * 0.52); }, 0.012, '#fff2a0'); }
  // tükörírásos felirat és jelvény
  const X = a(2.62); P.fill([[X - 0.1, -0.52], [X - 0.1, 0.52], [X + 0.11, 0.49], [X + 0.11, -0.49]], ORG); P.fill([[X - 0.082, -0.505], [X - 0.082, 0.505], [X + 0.092, 0.475], [X + 0.092, -0.475]], LIME);
  P.save(); P.tf(0, -1, -1, 0, X + 0.058, 0); P.text('AMBULANCE', 0, 0, 0.115, '#164a8f', { w: 800, sx: 1, ls: 3 }); P.restore(); P.save(); P.tf(0, 1, -1, 0, a(2.415), 0); emblem(P, 0, 0, 0.085); P.restore(); void seen;
}

/** S: képpont méterenként. */
export function vanLivery(S) {
  const w = Math.ceil(W * S), h = Math.ceil(H * S), lh = Math.ceil(2.1 * S), TH = h * 2 + lh, mk = (k) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(TH * k); const g = c.getContext('2d'); g.scale(k, k); return [c, g]; };
  const [c, g] = mk(1), [cm, gm] = mk(0.5), P = new Pen(g, gm);
  const area = (y, hh, f) => { P.save(); P.clip(0, y, w, hh); f(); P.restore(); };
  // bal oldal: az orr a kép bal szélén; jobb oldal: az orr jobbra
  area(0, h, () => { P.save(); P.tf(-S, 0, 0, -S, Q1 * S, YT * S); side(P, -1); P.restore(); P.save(); P.clip((Q1 - rearQ(0.86)) * S, 0, 2 * S, h); P.tf(S, 0, 0, -S, (Q1 - Q0) * S, YT * S); rear(P); P.restore(); });
  area(h, h, () => { P.save(); P.tf(S, 0, 0, -S, -Q0 * S, h + YT * S); side(P, 1); P.restore(); P.save(); P.clip(0, h, 0.86 * S, h); P.tf(S, 0, 0, -S, 0, h + YT * S); rear(P); P.restore(); });
  area(h * 2, lh, () => { P.save(); P.tf(S, 0, 0, S, 0, h * 2 + 1.05 * S); lid(P); P.restore(); });
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t; };
  const iw = w, ih = TH, pad = 1.5;
  return {
    map: T(c, true), mat: T(cm, false),
    uv: {
      wall: (q, y, s) => [(s > 0 ? (Q1 - q) * S : (q - Q0) * S) / iw, Math.min(h * (s > 0 ? 1 : 2) - pad, Math.max(h * (s > 0 ? 0 : 1) + pad, (s > 0 ? 0 : h) + (YT - y) * S)) / ih],
      lid: (z, x) => [(lidA(z) * S) / iw, (h * 2 + (x + 1.05) * S) / ih],
    },
  };
}
