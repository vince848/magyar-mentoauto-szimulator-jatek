// Procedurális textúrák: egyetlen tömbtextúrába kerül minden út-, homlokzat- és tetőréteg,
// így egy csempe teljes statikus geometriája egyetlen rajzolási hívás.
import * as THREE from 'three';
import { rng } from '../core/utils.js';
import { ROAD, laneOffsets } from '../config.js';
import { shopCell, signSheet, streetSheet, SHOPS } from './boltok.js';
import { BP } from '../terkep.js';
import { holeSheet } from './uthiba.js';

export const L = {
  STREET: 0, AVENUE: 1, TRAM: 2, HIGHWAY: 3, COUNTRY: 4, ASPHALT: 5, ZEBRA: 6, STOP: 7,
  WALK: 8, CONCRETE: 9, STONE: 10, COBBLE: 11,
  ECL_A: 12, ECL_B: 13, BRICK: 14, MODERN: 15, PANEL: 16, GLASS: 17, HOUSE: 18, SHOP_A: 19, SHOP_B: 20, HOSPITAL: 21, GARAGE: 22,
  TILE: 23, SLATE: 24, GRAVEL: 25, PLAIN: 26,
  WIN: 27, PLASTER: 28, ROCK: 29, WOOD: 30, BRICKS: 31, PAVER: 32, TILEG: 33, SOLAR: 34, HEDGE: 35, POOL: 36, LOUVER: 37, ONE: 38, ONE2: 39, RAMP: 40, HALF: 41,
  SHOP_X: 42, SIGN: 48, UTCA: 50, ONE3: 51, HALF3: 52, RAMP2: 53, AVENUE6: 54, HIBA: 55, SIN: 56, // SHOP_X: hat további üzletréteg, SIGN: két cégtáblaréteg
};
/** Az i. üzletmező rétege; rétegenként kettő van egymás mellett. */
export const shopLayer = (i) => (i < 4 ? L.SHOP_A + (i >> 1) : L.SHOP_X + (i >> 1) - 2);
const SIZE = 512, COUNT = 57;
/** A WIN réteg 4×4 mezője: nyílászárók. */
export const W = { DOUBLE: 0, SINGLE: 1, FRENCH: 2, PANO: 3, DARK: 4, DOOR: 5, DOORM: 6, GARAGE: 7, GARAGED: 8, CHURCH: 9, ROSE: 10, BROWN: 11, TALL: 12, CLOCK: 13, SLIDE: 14, GATE: 15 };

// ── fényképes felületek (ambientCG, CC0): 4×4-es rács, img/felulet.jpg a szín, img/dombor.jpg a normál (R,G) és az érdesség (B) ──
const PHOTO = {}, FACES = {}; let BASE = null;
export async function loadSurfaces(base = 'img/', small = false) {
  await loadEpulet(base, small ? 512 : 1024);
  const get = async (n) => { const r = await fetch(base + n); if (!r.ok) throw new Error(n); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), [c, g] = canvas(SIZE * 4, SIZE * 4); g.drawImage(b, 0, 0); return (i) => g.getImageData((i % 4) * SIZE, (i >> 2) * SIZE, SIZE, SIZE).data; };
  try { const [a, b] = await Promise.all([get('felulet.jpg'), get('dombor.jpg')]); for (let i = 0; i < 15; i++) PHOTO[i] = { c: a(i), n: b(i) }; } catch { /* marad a rajzolt felület */ }
}
// ── Blenderben modellezett nyílászárók és tetőfedések (tools/blender/nyilas.py): 8 réteg, 1024 képpont ──
const EP = { c: null, n: null };
async function loadEpulet(base, N) {
  const img = async (n) => { const r = await fetch(base + n); if (!r.ok) throw new Error(n); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); };
  const cut = (b, S, rows, put) => { const g = canvas(S, S)[1]; for (let l = 0; l < rows * 4; l++) { g.setTransform(1, 0, 0, -1, 0, S); const q = b.width / 4; g.drawImage(b, (l % 4) * q, (l >> 2) * q, q, q, 0, 0, S, S); const p = g.getImageData(0, 0, S, S).data, o = l * S * S * 4; put(p, o); } };
  const array = (d, S, srgb, ani) => { const t = new THREE.DataArrayTexture(d, S, S, 8); t.format = THREE.RGBAFormat; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = ani; t.needsUpdate = true; return t; };
  try {
    const [a, m, n] = await Promise.all([img('epulet.jpg'), img('epulet-a.jpg'), img('epulet-n.jpg')]), c = new Uint8Array(N * N * 32), M = N / 2, q = new Uint8Array(M * M * 32);
    cut(a, N, 2, (p, o) => c.set(p, o)); cut(m, N, 1, (p, o) => { for (let i = 0; i < p.length; i += 4) c[o + i + 3] = p[i]; }); cut(n, M, 2, (p, o) => q.set(p, o)); EP.c = array(c, N, true, 8); EP.n = array(q, M, false, 4); for (const b of [a, m, n]) b.close();
  } catch { EP.c = EP.n = null; } // marad a rajzolt ablak és cserép
}
export const epulet = () => EP;
/** Melyik réteg melyik fényképből készül: [mező, ismétlés, átlagszín]. */
const SURF = { [L.WALK]: [2, 1, [150, 148, 143]], [L.COBBLE]: [3, 1, [120, 115, 107]], [L.PAVER]: [4, 2, [176, 170, 160]], [L.STONE]: [5, 1, [176, 168, 152]], [L.ROCK]: [6, 2, [164, 152, 132]], [L.BRICKS]: [7, 2, [160, 112, 93]], [L.TILE]: [8, 1, [168, 92, 66]], [L.TILEG]: [8, 1, [176, 176, 176], 1], [L.SLATE]: [9, 1, [100, 105, 111]], [L.PLASTER]: [10, 1, [236, 234, 229]], [L.CONCRETE]: [11, 1, [172, 170, 164]], [L.GRAVEL]: [12, 1, [140, 138, 132]] };
/** Egy fényképes mező adott átlagszínre hozva. */
function toned(i, mean, grey, gain = 1) {
  const s = PHOTO[i].c, m = [0, 0, 0], out = new Uint8ClampedArray(s.length); for (let k = 0; k < s.length; k += 4) for (let q = 0; q < 3; q++) m[q] += s[k + q]; for (let q = 0; q < 3; q++) m[q] /= s.length / 4; const mg = (m[0] + m[1] + m[2]) / 3;
  for (let k = 0; k < s.length; k += 4) { const l = (s[k] + s[k + 1] + s[k + 2]) / 3 / mg - 1; for (let q = 0; q < 3; q++) out[k + q] = mean[q] * (1 + gain * (grey ? l : s[k + q] / m[q] - 1)); out[k + 3] = 255; }
  const [c, g] = canvas(); g.putImageData(new ImageData(out, SIZE, SIZE), 0, 0); return c;
}
function canvas(w = SIZE, h = SIZE) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
function speckle(g, r, n, a, lo, hi, size = 2, w = SIZE, h = SIZE) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(r.range(lo, hi));
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(r() * w, r() * h, r.range(1, size), r.range(1, size));
  }
}
function asphalt(g, r, base = 74, W = 4) {
  if (PHOTO[0]) { // a fénykép mezője 4 × 4 méter; a réteg W méter széles és 12 m hosszú
    BASE ||= toned(0, [104, 104, 104], 0, 0.5); const w = (SIZE * 4) / W, h = SIZE / 3; for (let y = 0; y < 3; y++) for (let x = 0; x * w < SIZE; x++) g.drawImage(BASE, x * w, y * h, w, h);
    if (base > 78) { g.fillStyle = 'rgba(150,150,150,.14)'; g.fillRect(0, 0, SIZE, SIZE); }
    for (let i = 0; i < 14; i++) { const x = r() * SIZE, y = r.range(90, SIZE - 90), q = r.range(40, 90), k = g.createRadialGradient(x, y, 0, x, y, q), v = r.chance(0.5) ? '52,52,54' : '140,138,134'; k.addColorStop(0, `rgba(${v},.16)`); k.addColorStop(1, `rgba(${v},0)`); g.fillStyle = k; g.fillRect(0, 0, SIZE, SIZE); }
    return;
  }
  g.fillStyle = `rgb(${base},${base},${base + 3})`;
  g.fillRect(0, 0, SIZE, SIZE);
  speckle(g, r, 9000, 0.25, base - 35, base + 45);
  for (let i = 0; i < 26; i++) {
    const v = r.chance(0.5) ? base - 12 : base + 9;
    g.fillStyle = `rgba(${v},${v},${v},0.22)`;
    g.beginPath(); g.ellipse(r() * SIZE, r() * SIZE, r.range(20, 80), r.range(12, 50), r() * 3, 0, 7); g.fill();
  }
}
function crack(g, r, n) {
  // halvány hajszálrepedések, bitumennel kiöntött hosszanti repedések, foltozások
  for (let i = 0; i < n; i++) {
    let x = r() * SIZE, y = r() * SIZE, a = r() * 6.28; g.strokeStyle = 'rgba(34,34,36,.3)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 22; k++) { a += r.range(-0.5, 0.5); x += Math.cos(a) * 6; y += Math.sin(a) * 6; g.lineTo(x, y); } g.stroke();
  }
  for (let i = 0; i < 2; i++) { let x = r.range(0.15, 0.85) * SIZE, y = r() * SIZE * 0.5; g.strokeStyle = 'rgba(30,30,32,.3)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 24; k++) { x += r.range(-2.2, 2.2); y += 9; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 2; i++) { const w = r.range(40, 90), h = r.range(50, 130), x = r.range(0.12, 0.7) * SIZE, y = r.range(0.05, 0.6) * SIZE, v = r.int(48, 62); g.fillStyle = `rgba(${v},${v},${v + 2},.17)`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(24,24,26,.2)'; g.lineWidth = 1; g.strokeRect(x, y, w, h); }
}

/** Útburkolat felfestéssel. A textúra szélessége = teljes útszélesség, hossza 12 m. */
function road(g, r, cls, sav = 0) {
  const spec = sav ? { ...ROAD[cls], half: { one3: 5.7, half3: 6.1, ramp2: 4, avenue6: 10.4 }[cls + sav], lanes: laneOffsets(cls, sav, { one3: 5.7, half3: 6.1, ramp2: 4, avenue6: 10.4 }[cls + sav]) } : ROAD[cls], W = spec.half * 2, px = SIZE / W, my = SIZE / 12;
  asphalt(g, r, cls === 'highway' ? 82 : 72, W);
  // keréknyomok
  for (const l of spec.lanes) for (const sd of sav && spec.ow ? [1] : [-1, 1]) for (const o of [-0.8, 0.8]) {
    const x = (spec.half + sd * l + o) * px;
    const gr = g.createLinearGradient(x - 0.4 * px, 0, x + 0.4 * px, 0);
    gr.addColorStop(0, 'rgba(40,40,44,0)'); gr.addColorStop(0.5, 'rgba(40,40,44,.3)'); gr.addColorStop(1, 'rgba(40,40,44,0)');
    g.fillStyle = gr; g.fillRect(x - 0.4 * px, 0, 0.8 * px, SIZE);
  }
  if (cls !== 'highway') crack(g, r, 5);
  for (const [a, b] of [[0, 0.9], [SIZE, -0.9]]) { const gr = g.createLinearGradient(a, 0, a + b * px, 0); gr.addColorStop(0, 'rgba(96,88,72,.5)'); gr.addColorStop(1, 'rgba(96,88,72,0)'); g.fillStyle = gr; g.fillRect(Math.min(a, a + b * px), 0, 0.9 * px, SIZE); } // poros útszél
  const line = (x, w, dash) => {
    g.fillStyle = 'rgba(232,232,226,.93)';
    const X = (x + spec.half - w / 2) * px;
    if (!dash) g.fillRect(X, 0, w * px, SIZE);
    else g.fillRect(X, 2 * my, w * px, dash * my);
  };
  if (sav) { const L = spec.lanes, w = L[1] - L[0]; for (const sd of spec.ow ? [1] : [-1, 1]) for (let i = 1; i < L.length; i++) line(sd * (L[i] - w / 2), cls === 'half' ? 0.16 : 0.13, cls === 'half' ? 6 : 4); if (!spec.ow) { line(-0.13, 0.12); line(0.13, 0.12); } if (cls === 'half' || cls === 'ramp') for (const sd of [-1, 1]) line(sd * (spec.half - (cls === 'half' ? 0.45 : 0.35)), 0.18); return; }
  if (cls === 'street' || cls === 'one2') line(0, 0.12, 4); // a városi utcán nincs szélső vonal, a szegély jelzi az út szélét
  if (cls === 'ramp') { line(-spec.half + 0.55, 0.18); line(spec.half - 0.55, 0.18); }
  if (cls === 'half') { line(0, 0.16, 6); line(-spec.half + 0.7, 0.2); line(spec.half - 0.7, 0.2); }
  if (cls === 'country') { line(0, 0.14, 4); line(-4.15, 0.16); line(4.15, 0.16); }
  if (cls === 'avenue') { line(-0.13, 0.12); line(0.13, 0.12); line(3.72, 0.13, 4); line(-3.72, 0.13, 4); }
  if (cls === 'highway') {
    g.fillStyle = '#5a6140'; g.fillRect((spec.half - 0.75) * px, 0, 1.5 * px, SIZE); if (PHOTO[13]) { const c = toned(13, [98, 104, 66]); for (let k = 0; k < 6; k++) g.drawImage(c, 0, 0, SIZE * 0.75, SIZE, (spec.half - 0.75) * px, k * SIZE / 6, 1.5 * px, SIZE / 6 + 1); } for (const s of [-0.75, 0.75]) { g.fillStyle = 'rgba(60,52,40,.55)'; g.fillRect((spec.half + s - 0.09) * px, 0, 0.18 * px, SIZE); }
    for (const s of [-1, 1]) { line(s * 1.0, 0.2); line(s * 4.8, 0.16, 6); line(s * 8.7, 0.2); }
  }
  if (cls === 'tram') {
    // villamospálya: bazaltbeton burkolat, négy sínszál
    g.fillStyle = '#7d7a75'; g.fillRect((spec.half - 3.3) * px, 0, 6.6 * px, SIZE); if (PHOTO[11]) { g.globalAlpha = 0.75; const c = toned(11, [128, 125, 119]); for (let k = 0; k < 3; k++) g.drawImage(c, (spec.half - 3.3) * px, k * SIZE / 3, 6.6 * px, SIZE / 3); g.globalAlpha = 1;  }
    g.strokeStyle = 'rgba(40,38,36,.45)'; g.lineWidth = 1;
    for (let y = 0; y < SIZE; y += 1.0 * my) for (let k = 0; k < 6; k++) g.strokeRect((spec.half - 3.3 + k * 1.1) * px, y, 1.1 * px, 1.0 * my);
    for (const c of [-spec.track, spec.track]) for (const o of [-0.72, 0.72]) {
      const x = (spec.half + c + o) * px;
      g.fillStyle = '#2b2a2a'; g.fillRect(x - 0.11 * px, 0, 0.22 * px, SIZE);
      g.fillStyle = '#c9cbd0'; g.fillRect(x - 0.05 * px, 0, 0.1 * px, SIZE);
    }
    for (const s of [-1, 1]) { line(s * 3.42, 0.14); line(s * 7.1, 0.13, 4); }
  }
}

function windowCell(g, m, x, y, w, h, o) {
  // keret
  g.fillStyle = o.frame; g.fillRect(x - o.fw, y - o.fw, w + o.fw * 2, h + o.fw * 2);
  const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, '#5d7285'); gr.addColorStop(0.5, '#33424f'); gr.addColorStop(1, '#222b33');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  m.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, w, 3.5); g.fillRect(x, y, 2, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - o.fw, y - o.fw, w + o.fw * 2, 1.2); g.fillRect(x - o.fw, y + h + o.fw, w + o.fw * 2, 2.5); // a tok és a párkány árnyéka
  g.fillStyle = o.bar || '#e9e4da'; m.save(); m.fillStyle = '#fff';
  const bar = (a, b, c, d) => { g.fillRect(a, b, c, d); m.fillRect(a, b, c, d); };
  if (o.cross) bar(x, y + h * 0.3, w, 3);
  if (o.split !== 0) { bar(x + w / 2 - 1.5, y, 3, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + w / 2 - 0.3, y, 0.6, h); g.fillStyle = o.bar || '#e9e4da'; for (const a of [x, x + w - 1.6]) bar(a, y, 1.6, h); bar(x, y + h - 2, w, 2); }
  m.restore();
}

function facade(g, m, r, kind) {
  const C = 128;
  const wall = { ecl_a: '#efe9df', ecl_b: '#ece7e0', brick: '#d9b9a4', modern: '#dcdcd8', panel: '#d6d6d2', glass: '#8fa3ad', house: '#f1ede4', hospital: '#efece4' }[kind];
  g.fillStyle = wall; g.fillRect(0, 0, SIZE, SIZE);
  m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#000';
  speckle(g, r, 3500, 0.07, 60, 255, 5); g.save(); m.save(); g.scale(2, 2); m.scale(2, 2); // 2 × 2 ablakmező
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const x = i * C, y = j * C;
    if (kind === 'ecl_a') {
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + C - 7, C, 7);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y + C - 12, C, 5);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(x + 32, y + 25); g.lineTo(x + 64, y + 9); g.lineTo(x + 96, y + 25); g.fill();
      windowCell(g, m, x + 42, y + 32, 44, 76, { frame: '#fbf8f1', fw: 7, cross: 1 });
      g.fillStyle = '#c9c2b4'; g.fillRect(x + 30, y + 112, 68, 5);
      if (j % 2 === 1 && i % 2 === 0) { g.strokeStyle = '#2f3133'; g.lineWidth = 2; for (let k = 0; k < 10; k++) { g.beginPath(); g.moveTo(x + 30 + k * 7.5, y + 86); g.lineTo(x + 30 + k * 7.5, y + 114); g.stroke(); } g.strokeRect(x + 28, y + 86, 72, 28); }
    } else if (kind === 'ecl_b') {
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 2, y, 9, C); g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x + 11, y, 3, C);
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, y + C - 5, C, 5);
      g.fillStyle = '#faf6ee'; g.beginPath(); g.arc(x + 68, y + 42, 30, Math.PI, 0); g.fill();
      windowCell(g, m, x + 45, y + 38, 46, 72, { frame: '#faf6ee', fw: 6, cross: 1 });
      g.fillStyle = '#33424f'; g.beginPath(); g.arc(x + 68, y + 39, 22, Math.PI, 0); g.fill();
      m.beginPath(); m.arc(x + 68, y + 39, 22, Math.PI, 0); m.fill();
    } else if (kind === 'brick') {
      if (PHOTO[7]) { if (!i && !j) { const c = toned(7, [214, 170, 148], 0, 0.8); g.imageSmoothingQuality = 'high'; for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) g.drawImage(c, (q * 256) / 3, k * 64, 256 / 3, 64); } } else { g.fillStyle = 'rgba(120,60,40,.22)'; for (let k = 0; k < 16; k++) for (let q = 0; q < 6; q++) if (r.chance(0.5)) g.fillRect(x + q * 21 + (k % 2) * 10, y + k * 8, 20, 7); }
      g.fillStyle = '#efe4d2'; g.fillRect(x, y + C - 9, C, 9);
      windowCell(g, m, x + 34, y + 28, 60, 74, { frame: '#efe4d2', fw: 8, cross: 1 });
    } else if (kind === 'modern') {
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y + C - 4, C, 4);
      windowCell(g, m, x + 10, y + 30, 108, 62, { frame: '#f4f4f1', fw: 4, split: 1 });
    } else if (kind === 'panel') {
      g.strokeStyle = 'rgba(70,70,70,.65)'; g.lineWidth = 3; g.strokeRect(x, y, C, C);
      if (i % 2 === 0) windowCell(g, m, x + 26, y + 34, 76, 56, { frame: '#f6f6f4', fw: 4 });
      else {
        g.fillStyle = 'rgba(40,44,50,.75)'; g.fillRect(x + 8, y + 18, 112, 98);
        windowCell(g, m, x + 40, y + 26, 60, 60, { frame: '#eee', fw: 3 });
        g.fillStyle = ['#a9835a', '#7d929d'][j]; g.fillRect(x + 8, y + 72, 112, 44);
      }
    } else if (kind === 'glass') {
      windowCell(g, m, x + 2, y + 4, 124, 104, { frame: '#5c6a72', fw: 2, bar: '#7d8b93' });
      g.fillStyle = '#6e7f88'; g.fillRect(x, y + 110, C, 18);
    } else if (kind === 'hospital') {
      g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, y + C - 6, C, 6);
      windowCell(g, m, x + 18, y + 30, 92, 66, { frame: '#ffffff', fw: 6, cross: 1 });
      g.fillStyle = '#b9c7cf'; g.fillRect(x + 12, y + 104, 104, 5);
    } else if (kind === 'house') {
      if (i % 2 === 0) {
        windowCell(g, m, x + 36, y + 34, 56, 58, { frame: '#fffdf6', fw: 6 });
        g.fillStyle = '#7a4b2c'; g.fillRect(x + 12, y + 30, 18, 66); g.fillRect(x + 98, y + 30, 18, 66);
      }
    }
  }
  g.restore(); m.restore();
}

/** Nyílászárók: üveg mögött szoba és függöny, élethű keretek. m: ahol fekete, ott üveg van. */
function windows(g, m, r) {
  const C = 128; g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE);
  const at = (k) => [(k % 4) * C, Math.floor(k / 4) * C], hole = (f) => { m.fillStyle = '#000'; f(m); m.fillStyle = '#fff'; }, both = (c, f) => { g.fillStyle = c; f(g); m.fillStyle = '#fff'; f(m); };
  // üveg: sötét szoba, felül világosabb tükröződéssel, kétoldalt függönnyel
  const pane = (x, y, w, h, curtain = 0.3, warm = 0) => {
    const q = g.createLinearGradient(x, y, x + w * 0.3, y + h); q.addColorStop(0, warm ? '#6a6f70' : '#74899a'); q.addColorStop(0.35, '#3d4a55'); q.addColorStop(1, '#1d242a'); g.fillStyle = q; g.fillRect(x, y, w, h);
    if (curtain) for (const s of [0, 1]) { const cw = w * curtain, X = s ? x + w - cw : x; for (let i = 0; i < cw; i += 3) { const v = 196 + 34 * Math.sin(i * 0.9) + r.range(-8, 8); g.fillStyle = `rgba(${v},${v - 4},${v - 14},.72)`; g.fillRect(X + i, y, 3, h); } }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = 'rgba(220,236,250,.12)'; g.beginPath(); g.moveTo(x, y + h * 0.75); g.lineTo(x + w * 0.62, y); g.lineTo(x + w * 0.9, y); g.lineTo(x, y + h * 1.1); g.fill(); g.restore(); hole((q2) => q2.fillRect(x, y, w, h));
  };
  /** Egész mezőt kitöltő ablak: n szárny, trans: felülvilágító aránya. */
  const win = (k, n, o = {}) => {
    const [x, y] = at(k), { c = '#fbfaf6', f = 7, s = 6, trans = 0, curtain = 0.3, bars = 0, shade = 'rgba(40,40,40,.35)', low = 0 } = o; g.fillStyle = c; g.fillRect(x, y, C, C); const W0 = (C - 2 * f) / n;
    for (let i = 0; i < n; i++) { const X = x + f + i * W0, t = trans ? (C - 2 * f) * trans : 0, H = C - 2 * f, parts = trans ? [[y + f, t], [y + f + t, H - t]] : [[y + f, H]]; for (const [Y, h] of parts) { g.fillStyle = shade; g.fillRect(X, Y, W0, h); g.fillStyle = c; g.fillRect(X + 1.2, Y + 1.2, W0 - 2.4, h - 2.4); pane(X + s, Y + s, W0 - 2 * s, h - 2 * s, h > 40 ? curtain : 0); for (let b = 1; b <= bars; b++) both(c, (q) => q.fillRect(X + s, Y + s + ((h - 2 * s) * b) / (bars + 1) - 1.2, W0 - 2 * s, 2.4)); } if (low) both(c, (q) => q.fillRect(X + s, y + C - f - s - low, W0 - 2 * s, low)); }
  };
  win(W.DOUBLE, 2); win(W.SINGLE, 1, { f: 9, s: 9, curtain: 0.34 }); win(W.FRENCH, 2, { f: 8, s: 8, curtain: 0.26 }); win(W.PANO, 3, { c: '#34383c', f: 3, s: 2.5, curtain: 0.12, shade: '#15181a' }); win(W.DARK, 1, { c: '#34383c', f: 5, s: 4, curtain: 0.24, shade: '#15181a' }); win(W.BROWN, 2, { c: '#6b4227', f: 8, s: 7, bars: 1, shade: 'rgba(20,10,4,.6)' }); win(W.TALL, 2, { f: 8, s: 6, trans: 0.3, shade: 'rgba(50,44,36,.45)' }); win(W.SLIDE, 2, { c: '#34383c', f: 3, s: 3, curtain: 0.18, shade: '#15181a' });
  { const [x, y] = at(W.DOOR); g.fillStyle = '#6a3f22'; g.fillRect(x, y, C, C); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? '30,12,4' : '190,130,80'},.12)`; g.fillRect(x + r() * C, y, r.range(1, 3), C); } g.lineWidth = 3; for (const [a, b, w, h] of [[16, 50, 40, 26], [72, 50, 40, 26], [16, 84, 40, 32], [72, 84, 40, 32]]) { g.strokeStyle = 'rgba(24,10,4,.6)'; g.strokeRect(x + a, y + b, w, h); g.strokeStyle = 'rgba(214,160,110,.35)'; g.strokeRect(x + a + 2, y + b + 2, w, h); } for (const a of [18, 74]) pane(x + a, y + 10, 36, 30, 0); g.fillStyle = '#d6c08a'; g.fillRect(x + 108, y + 62, 12, 4); g.fillStyle = 'rgba(12,6,2,.7)'; g.fillRect(x, y, C, 3); g.fillRect(x, y, 4, C); g.fillRect(x + C - 4, y, 4, C); }
  { const [x, y] = at(W.DOORM); g.fillStyle = '#3a3e42'; g.fillRect(x, y, C, C); g.fillStyle = '#2a2d30'; for (let i = 1; i < 6; i++) g.fillRect(x + 4, y + i * 21, 84, 2); pane(x + 96, y + 6, 26, 116, 0); g.fillStyle = '#d5d9dc'; g.fillRect(x + 80, y + 24, 5, 80); g.fillStyle = '#17191b'; g.fillRect(x + 90, y, 3, C); }
  for (const [k, c, l, d] of [[W.GARAGE, '#e9e9e6', '255,255,255', '60,60,60'], [W.GARAGED, '#4a4f54', '150,156,162', '10,12,14']]) { const [x, y] = at(k); g.fillStyle = c; g.fillRect(x, y, C, C); for (let j = 0; j < 5; j++) { g.fillStyle = `rgba(${d},.45)`; g.fillRect(x, y + j * 25.6, C, 2.4); g.fillStyle = `rgba(${l},.4)`; g.fillRect(x, y + j * 25.6 + 2.4, C, 1.6); if (k === W.GARAGE) for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(${d},.24)`; g.lineWidth = 1.6; g.strokeRect(x + 4 + i * 20.6, y + j * 25.6 + 7, 16, 14); } else { g.fillStyle = `rgba(${d},.2)`; g.fillRect(x, y + j * 25.6 + 13, C, 1.4); } } g.fillStyle = `rgba(${d},.8)`; g.fillRect(x, y + C - 3, C, 3); }
  { const [x, y] = at(W.CHURCH), cols = ['#8a5a3a', '#4f6f86', '#7b8a52', '#9c7a3e', '#5b4a7c', '#93564e']; g.fillStyle = '#2c2a28'; g.fillRect(x, y, C, C); hole((q) => q.fillRect(x + 5, y + 5, C - 10, C - 10)); for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) { g.fillStyle = r.chance(0.5) ? '#71808a' : cols[r.int(0, 5)]; g.globalAlpha = 0.62; g.fillRect(x + 6 + i * 19.6, y + 6 + j * 13, 18, 11.6); } g.globalAlpha = 1; both('#26231f', (q) => { q.fillRect(x + 61, y, 6, C); q.fillRect(x, y + 40, C, 4); q.fillRect(x, y + 84, C, 4); }); }
  { const [x, y] = at(W.ROSE), c = x + 64, d = y + 64; g.fillStyle = '#cfc6b4'; g.fillRect(x, y, C, C); g.fillStyle = '#b3a993'; g.beginPath(); g.arc(c, d, 63, 0, 7); g.fill(); g.fillStyle = '#2b333c'; g.beginPath(); g.arc(c, d, 55, 0, 7); g.fill(); hole((q) => { q.beginPath(); q.arc(c, d, 55, 0, 7); q.fill(); }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.fillStyle = ['#7a4a52', '#46657f', '#84733f'][i % 3]; g.globalAlpha = 0.65; g.beginPath(); g.ellipse(c + Math.cos(a) * 38, d + Math.sin(a) * 38, 15, 8, a, 0, 7); g.fill(); g.globalAlpha = 1; } const rib = (q) => { q.strokeStyle = q === m ? '#fff' : '#d9d0bd'; q.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * 6.283; q.beginPath(); q.moveTo(c + Math.cos(a) * 14, d + Math.sin(a) * 14); q.lineTo(c + Math.cos(a) * 56, d + Math.sin(a) * 56); q.stroke(); q.beginPath(); q.arc(c + Math.cos(a + 0.262) * 46, d + Math.sin(a + 0.262) * 46, 9, 0, 7); q.stroke(); } q.beginPath(); q.arc(c, d, 14, 0, 7); q.stroke(); }; rib(g); rib(m); }
  { const [x, y] = at(W.CLOCK), c = x + 64, d = y + 64; g.fillStyle = '#d9d4c8'; g.fillRect(x, y, C, C); g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(c, d, 60, 0, 7); g.fill(); g.fillStyle = '#f7f5ee'; g.beginPath(); g.arc(c, d, 54, 0, 7); g.fill(); g.strokeStyle = '#191919'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.lineWidth = i % 3 ? 4 : 7; g.beginPath(); g.moveTo(c + Math.cos(a) * 40, d + Math.sin(a) * 40); g.lineTo(c + Math.cos(a) * 50, d + Math.sin(a) * 50); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.moveTo(c, d); g.lineTo(c - 22, d - 16); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(c, d); g.lineTo(c + 16, d - 38); g.stroke(); }
  { const [x, y] = at(W.GATE); g.fillStyle = '#4d3423'; g.fillRect(x, y, C, C); for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(${i % 2 ? '20,10,4' : '130,90,60'},.25)`; g.fillRect(x + i * 10.7, y, 10, C); g.fillStyle = 'rgba(10,5,2,.6)'; g.fillRect(x + i * 10.7, y, 1.5, C); } g.fillStyle = '#17120e'; g.fillRect(x + 62, y, 4, C); for (const Y of [24, 92]) { g.fillStyle = '#26211c'; g.fillRect(x + 6, y + Y, 46, 6); g.fillRect(x + 76, y + Y, 46, 6); } g.fillStyle = '#c9b27a'; g.beginPath(); g.arc(x + 72, y + 66, 4, 0, 7); g.fill(); }
}

export function buildLayers() {
  const data = new Uint8Array(SIZE * SIZE * 4 * COUNT);
  const [c, g] = canvas(), [mc, m] = canvas();
  const put = (layer, draw, masked) => {
    const r = rng(layer * 97 + 5);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    draw(g, r);
    const px = g.getImageData(0, 0, SIZE, SIZE).data;
    const mk = masked ? m.getImageData(0, 0, SIZE, SIZE).data : null;
    // függőleges tükrözés, hogy a v tengely felfelé mutasson
    for (let y = 0; y < SIZE; y++) {
      const src = (SIZE - 1 - y) * SIZE * 4, dst = layer * SIZE * SIZE * 4 + y * SIZE * 4;
      for (let x = 0; x < SIZE * 4; x += 4) {
        data[dst + x] = px[src + x]; data[dst + x + 1] = px[src + x + 1]; data[dst + x + 2] = px[src + x + 2];
        data[dst + x + 3] = mk ? mk[src + x] : 255;
      }
    }
  };
  for (const [cls, l, sav] of [['street', L.STREET], ['avenue', L.AVENUE], ['tram', L.TRAM], ['highway', L.HIGHWAY], ['country', L.COUNTRY], ...(BP ? [['one', L.ONE], ['one2', L.ONE2], ['ramp', L.RAMP], ['half', L.HALF], ['one', L.ONE3, 3], ['half', L.HALF3, 3], ['ramp', L.RAMP2, 2], ['avenue', L.AVENUE6, 6]] : [])]) put(l, (g, r) => road(g, r, cls, sav));
  put(L.ASPHALT, (g, r) => { asphalt(g, r, 72); crack(g, r, 6); });
  put(L.ZEBRA, (g, r) => { asphalt(g, r, 72); g.fillStyle = 'rgba(236,236,230,.94)'; for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 16, 0, 32, SIZE); speckle(g, r, 3000, 0.3, 40, 90, 3); });
  put(L.STOP, (g, r) => { asphalt(g, r, 72); g.fillStyle = 'rgba(236,236,230,.95)'; g.fillRect(264, 0, 236, SIZE); });
  put(L.WALK, (g, r) => {
    g.fillStyle = '#a7a39b'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 6000, 0.16, 60, 230);
    g.strokeStyle = 'rgba(70,66,60,.4)'; g.lineWidth = 2;
    for (let y = 0; y < SIZE; y += 64) for (let x = 0; x < SIZE; x += 64) { g.fillStyle = `rgba(${r.int(90, 200)},${r.int(90, 190)},${r.int(90, 180)},.1)`; g.fillRect(x, y, 64, 64); g.strokeRect(x, y, 64, 64); }
  });
  put(L.CONCRETE, (g, r) => { g.fillStyle = '#b4b2ac'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 7000, 0.14, 60, 235, 4); g.fillStyle = 'rgba(60,60,60,.12)'; for (let i = 0; i < 12; i++) g.fillRect(r() * SIZE, 0, r.range(3, 18), SIZE); });
  put(L.STONE, (g, r) => {
    g.fillStyle = '#b9ae9b'; g.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const v = r.int(-16, 16); g.fillStyle = `rgb(${188 + v},${177 + v},${158 + v})`; g.fillRect(x * 128 + (y % 2) * 64 + 2, y * 64 + 2, 124, 60); if (x === -1 && y % 2) g.fillRect(SIZE - 64 + 2, y * 64 + 2, 124, 60); }
    speckle(g, r, 6000, 0.12, 50, 230, 3);
  });
  put(L.COBBLE, (g, r) => { g.fillStyle = '#6b675f'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = r.int(-14, 18); g.fillStyle = `rgb(${132 + v},${126 + v},${116 + v})`; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } });
  for (const [k, l] of [['ecl_a', L.ECL_A], ['ecl_b', L.ECL_B], ['brick', L.BRICK], ['modern', L.MODERN], ['panel', L.PANEL], ['glass', L.GLASS], ['house', L.HOUSE], ['hospital', L.HOSPITAL]]) put(l, (g, r) => facade(g, m, r, k), true);
  for (let i = 0; i < SHOPS.length; i += 2) put(shopLayer(i), (g) => { m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); for (const k of [0, 1]) shopCell(g, m, SHOPS[i + k], i + k, k * SIZE / 2, SIZE / 2, SIZE); }, true);
  put(L.SIGN, (g) => signSheet(g, 0)); put(L.SIGN + 1, (g) => signSheet(g, 8)); put(L.UTCA, (g) => streetSheet(g)); put(L.HIBA, holeSheet);
  put(L.GARAGE, (g, r) => {
    m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#000';
    g.fillStyle = '#e8e6df'; g.fillRect(0, 0, SIZE, SIZE);
    g.fillStyle = '#c23b2e'; g.fillRect(50, 120, 412, 392);
    for (let y = 120; y < 512; y += 49) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(50, y, 412, 4); }
    for (let i = 0; i < 4; i++) { g.fillStyle = '#3b4a55'; g.fillRect(76 + i * 96, 230, 72, 36); m.fillRect(76 + i * 96, 230, 72, 36); }
  }, true);
  // hullámos cserép: minden darab domború, alul ívelt szélű és árnyékot vet az alatta lévőre
  const tiles = (a, dark, vary) => (g, r) => {
    const s = 32, h = 32; g.fillStyle = a; g.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += h) for (let x = 0; x < SIZE; x += s) {
      const v = r.range(-vary, vary); g.fillStyle = v > 0 ? `rgba(255,236,214,${v})` : `rgba(20,8,4,${-v})`; g.fillRect(x, y, s, h);
      const q = g.createLinearGradient(x, 0, x + s, 0); q.addColorStop(0, `rgba(${dark},.55)`); q.addColorStop(0.16, `rgba(${dark},.12)`); q.addColorStop(0.42, 'rgba(255,255,255,.2)'); q.addColorStop(0.7, `rgba(${dark},.08)`); q.addColorStop(1, `rgba(${dark},.5)`); g.fillStyle = q; g.fillRect(x, y, s, h);
      const p = g.createLinearGradient(0, y, 0, y + h); p.addColorStop(0, `rgba(${dark},.5)`); p.addColorStop(0.3, `rgba(${dark},0)`); p.addColorStop(0.88, 'rgba(255,255,255,.07)'); p.addColorStop(1, `rgba(${dark},.35)`); g.fillStyle = p; g.fillRect(x, y, s, h);
      g.strokeStyle = `rgba(${dark},.6)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + h - 5); g.quadraticCurveTo(x + s / 2, y + h + 2, x + s, y + h - 5); g.stroke();
    }
    speckle(g, r, 2600, 0.12, 30, 220, 4);
  };
  put(L.TILE, tiles('#b8674a', '58,18,8', 0.17));
  put(L.TILEG, tiles('#c4c4c4', '16,16,20', 0.08));
  put(L.SLATE, (g, r) => { g.fillStyle = '#6f757c'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < 16; y++) for (let x = -1; x < 13; x++) { const v = r.range(-0.16, 0.16), X = x * 42.667 + (y % 2) * 21.3; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(X, y * 32, 42.6, 32); g.fillStyle = 'rgba(16,20,26,.5)'; g.fillRect(X, y * 32 + 28, 42.6, 4); g.fillRect(X, y * 32, 1.5, 32); } });
  put(L.WIN, (g, r) => windows(g, m, r), true);
  put(L.PLASTER, (g, r) => { g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 14000, 0.07, 90, 255, 3); for (let i = 0; i < 40; i++) { const x = r() * SIZE, y = r() * SIZE, q = r.range(40, 120), k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, `rgba(${r.chance(0.5) ? '120,110,95' : '255,255,255'},.07)`); k.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2); } });
  // rakott, hasított kőburkolat: egyenetlen sorok, mély árnyékfugák
  put(L.ROCK, (g, r) => { g.fillStyle = '#4b443b'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < SIZE;) { const h = Math.min(SIZE - y, r.int(15, 30)); for (let x = -r.int(0, 50); x < SIZE;) { const w = r.int(34, 96), v = r.int(-34, 30), k = r.range(-9, 12); g.fillStyle = `rgb(${182 + v + k},${168 + v},${146 + v - k})`; g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3); g.fillStyle = 'rgba(255,250,235,.22)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 3); g.fillStyle = 'rgba(20,14,8,.25)'; g.fillRect(x + 1.5, y + h - 5, w - 3, 3.5); x += w; } y += h; } speckle(g, r, 9000, 0.13, 40, 235, 4); });
  // vízszintes deszkaborítás
  put(L.WOOD, (g, r) => { for (let y = 0; y < 32; y++) { const v = r.int(-16, 16); g.fillStyle = `rgb(${196 + v},${182 + v},${166 + v})`; g.fillRect(0, y * 16, SIZE, 16); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? '70,40,20' : '255,240,220'},${r.range(0.05, 0.16)})`; g.fillRect(r() * SIZE, y * 16 + r() * 13, r.range(60, 260), r.range(0.8, 2)); } g.fillStyle = 'rgba(24,12,6,.62)'; g.fillRect(0, y * 16 + 13.5, SIZE, 2.5); g.fillStyle = 'rgba(255,245,230,.2)'; g.fillRect(0, y * 16, SIZE, 1.5); g.fillStyle = 'rgba(24,12,6,.5)'; g.fillRect(r() * SIZE, y * 16, 1.5, 14); } });
  put(L.BRICKS, (g, r) => { g.fillStyle = '#b9aea0'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < 48; y++) for (let x = -1; x < 16; x++) { const v = r.int(-24, 22), h = SIZE / 48; g.fillStyle = `rgb(${168 + v},${96 + v * 0.8},${74 + v * 0.7})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * h + 1, 30, h - 2); } speckle(g, r, 7000, 0.12, 40, 230, 3); });
  put(L.PAVER, (g, r) => { g.fillStyle = '#6d665d'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < 32; y++) for (let x = -1; x < 16; x++) { const v = r.int(-17, 17); g.fillStyle = `rgb(${190 + v},${182 + v},${170 + v})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); } speckle(g, r, 9000, 0.13, 50, 230, 3); });
  put(L.SOLAR, (g) => { g.fillStyle = '#0d1526'; g.fillRect(0, 0, SIZE, SIZE); for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const x = i * 128, y = j * 256, q = g.createLinearGradient(x, y, x + 128, y + 256); q.addColorStop(0, '#22345c'); q.addColorStop(0.5, '#131f3c'); q.addColorStop(1, '#1a2a4d'); g.fillStyle = q; g.fillRect(x + 4, y + 4, 120, 248); g.fillStyle = 'rgba(150,170,205,.2)'; for (let k = 1; k < 6; k++) g.fillRect(x + 4 + k * 20, y + 4, 1, 248); for (let k = 1; k < 12; k++) g.fillRect(x + 4, y + 4 + k * 20.7, 120, 1); g.strokeStyle = '#a9b0b8'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, 124, 252); } });
  put(L.HEDGE, (g, r) => { g.fillStyle = '#1c2c12'; g.fillRect(0, 0, SIZE, SIZE); for (let i = 0; i < 9000; i++) { const t = i / 9000, x = r() * SIZE, y = r() * SIZE; g.fillStyle = `hsl(${r.int(84, 104)},${r.int(34, 52)}%,${12 + t * r.int(12, 30)}%)`; g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.beginPath(); g.ellipse(0, 0, r.range(5, 9), r.range(2.4, 4.4), 0, 0, 7); g.fill(); g.restore(); } });
  put(L.POOL, (g, r) => { g.fillStyle = '#4bbcd6'; g.fillRect(0, 0, SIZE, SIZE); g.strokeStyle = 'rgba(210,250,255,.3)'; for (let i = 0; i < 150; i++) { let x = r() * SIZE, y = r() * SIZE, a = r() * 6.28; g.lineWidth = r.range(1.5, 5); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += r.range(-0.9, 0.9); x += Math.cos(a) * 13; y += Math.sin(a) * 13; g.lineTo(x, y); } g.stroke(); } });
  put(L.LOUVER, (g) => { g.fillStyle = '#5b5044'; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0; y < SIZE; y += 16) { const q = g.createLinearGradient(0, y, 0, y + 16); q.addColorStop(0, '#7d7162'); q.addColorStop(0.6, '#4c4239'); q.addColorStop(1, '#1c1814'); g.fillStyle = q; g.fillRect(0, y, SIZE, 16); } });
  put(L.GRAVEL, (g, r) => { g.fillStyle = '#8e8c87'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 12000, 0.3, 60, 200, 4); });
  put(L.PLAIN, (g, r) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 2500, 0.05, 60, 255, 4); });

  // vasúti pálya felülnézete: 3,5 m széles, 3,6 m hosszú; zúzottkő, hat betonalj, két sínszál
  put(L.SIN, (g, r) => {
    const X = SIZE / 3.5, Y = SIZE / 3.6; g.fillStyle = '#857d72'; g.fillRect(0, 0, SIZE, SIZE); for (let i = 0; i < 16000; i++) { const v = r.int(-46, 44), a = r() * SIZE, b = r() * SIZE, q = r.range(3, 9); g.fillStyle = `rgb(${128 + v},${119 + v},${108 + v})`; g.beginPath(); g.ellipse(a, b, q * 0.6, q * 0.42, r() * 3.1, 0, 7); g.fill(); }
    for (let k = 0; k < 6; k++) { const y = (k + 0.5) * 0.6 * Y, h = 0.26 * Y, x = 0.45 * X, w = 2.6 * X; g.fillStyle = 'rgba(20,16,12,.55)'; g.fillRect(x - 3, y - h / 2 - 3, w + 6, h + 6); g.fillStyle = '#a19b8f'; g.fillRect(x, y - h / 2, w, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y - h / 2, w, 3); for (const s of [1.0025, 2.4975]) { g.fillStyle = '#4d3b2f'; g.fillRect((s - 0.19) * X, y - h * 0.34, 0.38 * X, h * 0.68); } }
    for (const s of [1.0025, 2.4975]) { g.fillStyle = 'rgba(74,48,32,.28)'; g.fillRect((s - 0.3) * X, 0, 0.6 * X, SIZE); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect((s + 0.05) * X, 0, 0.06 * X, SIZE); g.fillStyle = '#5b4536'; g.fillRect((s - 0.075) * X, 0, 0.15 * X, SIZE); g.fillStyle = '#c3c7c9'; g.fillRect((s - 0.036) * X, 0, 0.072 * X, SIZE); }
    speckle(g, r, 5000, 0.12, 30, 220, 3);
  });
  if (PHOTO[0]) for (const [l, [i, rep, mean, grey]] of Object.entries(SURF)) put(+l, (g) => { const c = toned(i, mean, grey), w = SIZE / rep; for (let y = 0; y < rep; y++) for (let x = 0; x < rep; x++) g.drawImage(c, x * w, y * w, w, w); });
  FACES.data = data;
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, COUNT);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Domborzat minden réteghez: a fényképeshez a saját normáltérképe, a rajzoltakhoz a mintából (ablak beljebb, keret kijjebb). R,G: normál, B: érdesség. */
export function buildRelief() {
  const N = 256, src = FACES.data, out = new Uint8Array(N * N * 4 * COUNT), H = new Float32Array(N * N), k = SIZE / N; FACES.data = null;
  for (let l = 0; l < COUNT; l++) {
    const o = l * N * N * 4, S = SURF[l], P = S && PHOTO[S[0]];
    if (P) { const rep = S[1]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x * k * rep) % SIZE, Y = ((N - 1 - y) * k * rep) % SIZE; let a = 0, b = 0, c = 0; const n = k * rep; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (((Y + j) % SIZE) * SIZE + ((X + i) % SIZE)) * 4; a += P.n[q]; b += P.n[q + 1]; c += P.n[q + 2]; } const d = o + (y * N + x) * 4, m = n * n; out[d] = a / m; out[d + 1] = b / m; out[d + 2] = c / m; out[d + 3] = 255; } continue; }
    const s0 = l * SIZE * SIZE * 4, face = (l >= L.ECL_A && l <= L.GARAGE) || l === L.WIN || (l >= L.SHOP_X && l < L.SIGN), road = l <= L.STOP || (l >= L.ONE && l <= L.HALF) || (l >= L.ONE3 && l <= L.HIBA), amp = face ? 5 : road ? 0.7 : 2.2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = s0 + (y * k * SIZE + x * k) * 4; H[y * N + x] = ((src[q] + src[q + 1] + src[q + 2]) / 765) * (face ? 0.35 : 1) + (face ? src[q + 3] / 255 : 0); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (i, j) => H[((y + j + N) % N) * N + ((x + i + N) % N)], dx = (at(-1, 0) - at(1, 0)) * amp, dy = (at(0, -1) - at(0, 1)) * amp, i = 1 / Math.hypot(dx, dy, 1), d = o + (y * N + x) * 4; out[d] = 127.5 + dx * i * 127; out[d + 1] = 127.5 + dy * i * 127; out[d + 2] = 215; out[d + 3] = 255;
    }
  }
  const t = new THREE.DataArrayTexture(out, N, N, COUNT); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Közeli szemcse: 0. réteg aszfalt, 1. réteg vakolat. R,G: normál, B: világosság, A: érdesség. */
export function buildGrain() {
  const out = new Uint8Array(SIZE * SIZE * 8).fill(128); [1, 10].forEach((i, l) => { const P = PHOTO[i]; if (!P) return; let m = 0; for (let q = 0; q < P.c.length; q += 4) m += P.c[q + 1]; m /= SIZE * SIZE; for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const q = ((SIZE - 1 - y) * SIZE + x) * 4, d = (l * SIZE * SIZE + y * SIZE + x) * 4; out[d] = P.n[q]; out[d + 1] = P.n[q + 1]; out[d + 2] = Math.min(255, (P.c[q + 1] / m) * 128); out[d + 3] = P.n[q + 2]; } });
  const t = new THREE.DataArrayTexture(out, SIZE, SIZE, 2); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Szürkeárnyalatos, csempézhető zajtextúra (talaj, víz normáltérkép). */
export function noiseTexture(size = 256, seed = 3) {
  const [c, g] = canvas(size, size), r = rng(seed);
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  for (let k = 0; k < 5; k++) {
    const n = 40 * Math.pow(3, k), s = size / (4 * Math.pow(1.9, k));
    for (let i = 0; i < n; i++) {
      const x = r() * size, y = r() * size, v = r.chance(0.5) ? 0 : 255;
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        if (x + ox + s < 0 || x + ox - s > size || y + oy + s < 0 || y + oy - s > size) continue;
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
        gr.addColorStop(0, `rgba(${v},${v},${v},.13)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(x + ox - s, y + oy - s, 2 * s, 2 * s);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  t.userData = { canvas: c };
  return t;
}
export function normalFrom(noise, strength = 2) {
  const src = noise.userData.canvas, n = src.width, d = src.getContext('2d').getImageData(0, 0, n, n).data;
  const out = new Uint8Array(n * n * 4), h = (x, y) => d[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), q = (y * n + x) * 4;
    out[q] = (-dx / l * 0.5 + 0.5) * 255; out[q + 1] = (-dy / l * 0.5 + 0.5) * 255; out[q + 2] = (1 / l * 0.5 + 0.5) * 255; out[q + 3] = 255;
  }
  const t = new THREE.DataTexture(out, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** Lágy fényfolt additív fényudvarokhoz. */
export function glowTexture() {
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.65)'); gr.addColorStop(0.45, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
export function labelTexture(text, opt = {}) {
  const { bg = '#0b5aa5', fg = '#fff', w = 512, h = 128, size = 54, border = '#fff', cross = false, sub = '', font = '600', radius = 14 } = opt;
  const [c, g] = canvas(w, h);
  if (bg) {
    g.fillStyle = bg; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, radius); g.fill();
    if (border) { g.strokeStyle = border; g.lineWidth = 5; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, Math.max(2, radius - 5)); g.stroke(); }
  }
  let x0 = 0;
  if (cross) {
    g.fillStyle = '#fff'; g.fillRect(24, h / 2 - 38, 76, 76); g.fillStyle = '#d3222a'; g.fillRect(53, h / 2 - 29, 18, 58); g.fillRect(33, h / 2 - 9, 58, 18);
    x0 = 100;
  }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = size;
  const f = (q) => `${font} ${q}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;
  g.font = f(s);
  while (g.measureText(text).width > w - x0 - 44 && s > 12) g.font = f(--s);
  g.fillText(text, x0 + (w - x0) / 2, sub ? h * 0.38 : h / 2 + 2);
  if (sub) { g.font = f(Math.round(s * 0.62)); g.fillText(sub, x0 + (w - x0) / 2, h * 0.73); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Benzinkút árjelző oszlopának felirata. */
export function priceTexture() {
  const [c, g] = canvas(256, 700), F = (n, w = 700) => `${w} ${n}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;
  g.fillStyle = '#0b6f7a'; g.fillRect(0, 0, 256, 700); g.fillStyle = '#f08a1d'; g.fillRect(0, 150, 256, 10); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = F(76); g.fillText('TANK', 128, 84); g.font = F(44, 600); g.fillText('24 óra', 128, 132);
  [['95', '589,9', '#1a7a3c'], ['98+', '629,9', '#b3231c'], ['Dízel', '604,9', '#15181b'], ['AdBlue', '399,0', '#1c5fa8']].forEach(([n, p, k], i) => { const y = 176 + i * 96; g.fillStyle = k; g.fillRect(12, y, 232, 34); g.fillStyle = '#fff'; g.font = F(28, 600); g.fillText(n, 128, y + 26); g.fillStyle = '#0a0d0f'; g.fillRect(12, y + 34, 232, 52); g.fillStyle = '#ffb53a'; g.font = F(50); g.fillText(p, 128, y + 78); });
  g.fillStyle = '#fff'; g.fillRect(12, 572, 232, 112); g.fillStyle = '#0b6f7a'; g.font = F(42); g.fillText('AUTÓMOSÓ', 128, 616); g.fillStyle = '#c8551a'; g.font = F(46); g.fillText('1500 Ft', 128, 668);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
