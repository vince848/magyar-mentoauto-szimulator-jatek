// Procedurális textúrák: egyetlen tömbtextúrába kerül minden út-, homlokzat- és tetőréteg,
// így egy csempe teljes statikus geometriája egyetlen rajzolási hívás.
import * as THREE from 'three';
import { rng } from '../core/utils.js';
import { ROAD } from '../config.js';

export const L = {
  STREET: 0, AVENUE: 1, TRAM: 2, HIGHWAY: 3, COUNTRY: 4, ASPHALT: 5, ZEBRA: 6, STOP: 7,
  WALK: 8, CONCRETE: 9, STONE: 10, COBBLE: 11,
  ECL_A: 12, ECL_B: 13, BRICK: 14, MODERN: 15, PANEL: 16, GLASS: 17, HOUSE: 18, SHOP_A: 19, SHOP_B: 20, HOSPITAL: 21, GARAGE: 22,
  TILE: 23, SLATE: 24, GRAVEL: 25, PLAIN: 26,
};
const SIZE = 512, COUNT = 27;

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
function asphalt(g, r, base = 74) {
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
  for (let i = 0; i < 2; i++) { let x = r.range(0.15, 0.85) * SIZE, y = r() * SIZE * 0.5; g.strokeStyle = 'rgba(26,26,28,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 24; k++) { x += r.range(-2.2, 2.2); y += 9; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 2; i++) { const w = r.range(40, 90), h = r.range(50, 130), x = r.range(0.12, 0.7) * SIZE, y = r.range(0.05, 0.6) * SIZE, v = r.int(48, 62); g.fillStyle = `rgba(${v},${v},${v + 2},.34)`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(24,24,26,.35)'; g.lineWidth = 1.2; g.strokeRect(x, y, w, h); }
}

/** Útburkolat felfestéssel. A textúra szélessége = teljes útszélesség, hossza 12 m. */
function road(g, r, cls) {
  const spec = ROAD[cls], W = spec.half * 2, px = SIZE / W, my = SIZE / 12;
  asphalt(g, r, cls === 'highway' ? 82 : 72);
  // keréknyomok
  for (const l of spec.lanes) for (const sd of [-1, 1]) for (const o of [-0.8, 0.8]) {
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
  if (cls === 'street') { line(0, 0.13, 4); line(-spec.half + 0.25, 0.1); line(spec.half - 0.25, 0.1); }
  if (cls === 'country') { line(0, 0.14, 4); line(-4.15, 0.16); line(4.15, 0.16); }
  if (cls === 'avenue') { line(-0.13, 0.12); line(0.13, 0.12); line(3.72, 0.13, 4); line(-3.72, 0.13, 4); line(-spec.half + 0.25, 0.12); line(spec.half - 0.25, 0.12); }
  if (cls === 'highway') {
    g.fillStyle = '#5d7044'; g.fillRect((spec.half - 0.75) * px, 0, 1.5 * px, SIZE);
    speckle(g, r, 0, 0, 0, 0);
    for (const s of [-1, 1]) { line(s * 1.0, 0.2); line(s * 4.8, 0.16, 6); line(s * 8.7, 0.2); }
  }
  if (cls === 'tram') {
    // villamospálya: bazaltbeton burkolat, négy sínszál
    g.fillStyle = '#6f6a63'; g.fillRect((spec.half - 3.3) * px, 0, 6.6 * px, SIZE);
    g.strokeStyle = 'rgba(40,38,36,.45)'; g.lineWidth = 1;
    for (let y = 0; y < SIZE; y += 1.0 * my) for (let k = 0; k < 6; k++) g.strokeRect((spec.half - 3.3 + k * 1.1) * px, y, 1.1 * px, 1.0 * my);
    for (const c of [-spec.track, spec.track]) for (const o of [-0.72, 0.72]) {
      const x = (spec.half + c + o) * px;
      g.fillStyle = '#2b2a2a'; g.fillRect(x - 0.11 * px, 0, 0.22 * px, SIZE);
      g.fillStyle = '#c9cbd0'; g.fillRect(x - 0.05 * px, 0, 0.1 * px, SIZE);
    }
    for (const s of [-1, 1]) { line(s * 3.42, 0.14); line(s * 7.1, 0.13, 4); line(s * (spec.half - 0.25), 0.12); }
  }
}

function windowCell(g, m, x, y, w, h, o) {
  // keret
  g.fillStyle = o.frame; g.fillRect(x - o.fw, y - o.fw, w + o.fw * 2, h + o.fw * 2);
  const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, '#5d7285'); gr.addColorStop(0.5, '#33424f'); gr.addColorStop(1, '#222b33');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  m.fillRect(x, y, w, h);
  g.fillStyle = o.bar || '#e9e4da'; m.save(); m.fillStyle = '#fff';
  const bar = (a, b, c, d) => { g.fillRect(a, b, c, d); m.fillRect(a, b, c, d); };
  if (o.cross) bar(x, y + h * 0.3, w, 3);
  if (o.split !== 0) bar(x + w / 2 - 1.5, y, 3, h);
  m.restore();
}

function facade(g, m, r, kind) {
  const C = 128;
  const wall = { ecl_a: '#efe9df', ecl_b: '#ece7e0', brick: '#d9b9a4', modern: '#dcdcd8', panel: '#d6d6d2', glass: '#8fa3ad', house: '#f1ede4', hospital: '#efece4' }[kind];
  g.fillStyle = wall; g.fillRect(0, 0, SIZE, SIZE);
  m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#000';
  speckle(g, r, 3500, 0.07, 60, 255, 5);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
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
      g.fillStyle = 'rgba(120,60,40,.22)';
      for (let k = 0; k < 16; k++) for (let q = 0; q < 6; q++) if (r.chance(0.5)) g.fillRect(x + q * 21 + (k % 2) * 10, y + k * 8, 20, 7);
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
        g.fillStyle = ['#c98d4b', '#6f93a8', '#b7bf7a', '#c98d4b'][j]; g.fillRect(x + 8, y + 72, 112, 44);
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
      if (j === 3) { g.fillStyle = 'rgba(110,100,90,.5)'; g.fillRect(x, y + C - 16, C, 16); }
    }
  }
}

function shop(g, m, r, b) {
  g.fillStyle = b ? '#cfc8bb' : '#c8c2b8'; g.fillRect(0, 0, SIZE, SIZE);
  m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#000';
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, SIZE, 14); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 14, SIZE, 8);
  for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 40 + k * 54, SIZE, 3); }
  const names = b ? ['KÖNYVESBOLT', '', 'VIRÁG', 'PÉKSÉG'] : ['GYÓGYSZERTÁR', 'KÁVÉZÓ', '', 'ÉTTEREM'];
  const cols = b ? ['#24476b', '#444', '#9c3a62', '#a5601f'] : ['#1f7a48', '#5a3a28', '#444', '#8d2222'];
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    if (!names[i]) { // kapu
      g.fillStyle = '#5b4432'; g.beginPath(); g.arc(x + 64, 190, 40, Math.PI, 0); g.fill(); g.fillRect(x + 24, 190, 80, 322);
      g.fillStyle = '#432f21'; g.fillRect(x + 62, 160, 4, 352); g.strokeStyle = '#7a6048'; g.lineWidth = 3;
      for (const o of [32, 72]) { g.strokeRect(x + o, 220, 24, 100); g.strokeRect(x + o, 350, 24, 130); }
      continue;
    }
    g.fillStyle = '#2b2d30'; g.fillRect(x + 8, 150, 112, 340);
    const gr = g.createLinearGradient(0, 150, 0, 480); gr.addColorStop(0, '#6d7f88'); gr.addColorStop(1, '#2f3a42');
    g.fillStyle = gr; g.fillRect(x + 14, 158, 100, 300); m.fillRect(x + 14, 158, 100, 300);
    for (const y of [300, 372, 444]) { // polcok áruval
      g.fillStyle = 'rgba(190,180,160,.5)'; g.fillRect(x + 16, y, 60, 3); let q = x + 17; while (q < x + 72) { const w = r.range(3, 8), h = r.range(18, 44); g.fillStyle = `hsla(${r.int(0, 360)},${r.int(18, 45)}%,${r.int(34, 62)}%,.75)`; g.fillRect(q, y - h, w, h); q += w + r.range(0.5, 3); }
    }
    g.fillStyle = '#23262a'; g.fillRect(x + 78, 158, 4, 300); g.fillStyle = 'rgba(20,24,28,.5)'; g.fillRect(x + 82, 158, 32, 300); g.fillStyle = '#c9ccd0'; g.fillRect(x + 85, 300, 3, 60); // ajtó
    g.save(); g.beginPath(); g.rect(x + 14, 158, 100, 300); g.clip(); g.fillStyle = 'rgba(225,238,248,.13)'; g.beginPath(); g.moveTo(x + 10, 420); g.lineTo(x + 84, 150); g.lineTo(x + 112, 150); g.lineTo(x + 30, 470); g.fill(); g.restore();
    g.fillStyle = '#3a3d40'; g.fillRect(x + 8, 458, 112, 32); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 8, 458, 112, 4);
    g.fillStyle = cols[i]; g.fillRect(x + 6, 92, 116, 52);
    g.fillStyle = '#fff'; g.font = `600 ${names[i].length > 9 ? 14 : 19}px "Barlow Semi Condensed", Arial Narrow, sans-serif`; g.textAlign = 'center'; g.fillText(names[i], x + 64, 125);
  }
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
  for (const [cls, l] of [['street', L.STREET], ['avenue', L.AVENUE], ['tram', L.TRAM], ['highway', L.HIGHWAY], ['country', L.COUNTRY]]) put(l, (g, r) => road(g, r, cls));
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
  put(L.SHOP_A, (g, r) => shop(g, m, r, false), true);
  put(L.SHOP_B, (g, r) => shop(g, m, r, true), true);
  put(L.GARAGE, (g, r) => {
    m.fillStyle = '#fff'; m.fillRect(0, 0, SIZE, SIZE); m.fillStyle = '#000';
    g.fillStyle = '#e8e6df'; g.fillRect(0, 0, SIZE, SIZE);
    g.fillStyle = '#c23b2e'; g.fillRect(50, 120, 412, 392);
    for (let y = 120; y < 512; y += 49) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(50, y, 412, 4); }
    for (let i = 0; i < 4; i++) { g.fillStyle = '#3b4a55'; g.fillRect(76 + i * 96, 230, 72, 36); m.fillRect(76 + i * 96, 230, 72, 36); }
  }, true);
  const tiles = (a, b, sx, sy) => (g, r) => {
    g.fillStyle = a; g.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += sy) for (let x = 0; x < SIZE; x += sx) { const v = r.range(-0.18, 0.18); g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x, y, sx, sy); g.fillStyle = b; g.fillRect(x, y + sy - 4, sx, 4); }
  };
  put(L.TILE, tiles('#b8674a', 'rgba(60,20,10,.45)', 32, 32));
  put(L.SLATE, tiles('#6f757c', 'rgba(20,24,30,.45)', 40, 32));
  put(L.GRAVEL, (g, r) => { g.fillStyle = '#8e8c87'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 12000, 0.3, 60, 200, 4); });
  put(L.PLAIN, (g, r) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, SIZE, SIZE); speckle(g, r, 2500, 0.05, 60, 255, 4); });

  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, COUNT);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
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
