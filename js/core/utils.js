// Általános matematikai segédek, zajfüggvények, véletlenszám-generátor és térbeli hash.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Képkockasebességtől független exponenciális közelítés. */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};

/** Determinisztikus véletlenszám-generátor. */
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}

export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    n += a;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
    a *= 0.5;
  }
  return s / n;
}

/** Egyszerű 2D rácsos kereső. */
export class SpatialHash {
  constructor(cell) {
    this.cell = cell;
    this.map = new Map();
  }
  key(ix, iz) { return (ix + 4096) * 8192 + (iz + 4096); }
  insert(item, minX, minZ, maxX, maxZ) {
    const c = this.cell;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++)
      for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
        const k = this.key(ix, iz);
        let a = this.map.get(k);
        if (!a) this.map.set(k, (a = []));
        a.push(item);
      }
  }
  /** cb(item) – egy elem többször is előjöhet. true visszatérésre leáll. */
  query(minX, minZ, maxX, maxZ, cb) {
    const c = this.cell;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++)
      for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
        const a = this.map.get(this.key(ix, iz));
        if (a) for (let i = 0; i < a.length; i++) if (cb(a[i]) === true) return true;
      }
    return false;
  }
}

/** Irányított befoglaló téglalap (OBB) 2D-ben. ux,uz: a "hossz" tengely egységvektora. */
export function makeOBB(x, z, halfL, halfW, ux, uz) {
  return { x, z, hl: halfL, hw: halfW, ux, uz, r: Math.hypot(halfL, halfW) };
}

function axisGap(a, b, ax, az) {
  const d = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
  const ra = a.hl * Math.abs(a.ux * ax + a.uz * az) + a.hw * Math.abs(-a.uz * ax + a.ux * az);
  const rb = b.hl * Math.abs(b.ux * ax + b.uz * az) + b.hw * Math.abs(-b.uz * ax + b.ux * az);
  return ra + rb - d;
}

/** OBB–OBB átfedés. Visszaad: null, vagy {depth, nx, nz} (a normál a-ból b felé mutat). */
export function obbOverlap(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const rr = a.r + b.r;
  if (dx * dx + dz * dz > rr * rr) return null;
  let best = Infinity, nx = 0, nz = 0;
  const axes = [a.ux, a.uz, -a.uz, a.ux, b.ux, b.uz, -b.uz, b.ux];
  for (let i = 0; i < 8; i += 2) {
    const g = axisGap(a, b, axes[i], axes[i + 1]);
    if (g <= 0) return null;
    if (g < best) { best = g; nx = axes[i]; nz = axes[i + 1]; }
  }
  if (nx * dx + nz * dz < 0) { nx = -nx; nz = -nz; }
  return { depth: best, nx, nz };
}

/** Kör és valódi alaprajz (gyűrűk) ütközése. */
export function circlePoly(cx, cz, r, rings) {
  let best = 1e18, bx = 0, bz = 0, ex = 0, ez = 0, inside = false;
  for (const R of rings) for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
    const a = R[j], b = R[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((cx - a[0]) * dx + (cz - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = (cx - px) ** 2 + (cz - pz) ** 2;
    if (d < best) { best = d; bx = px; bz = pz; ex = dx; ez = dz; } if ((a[1] > cz) !== (b[1] > cz) && cx < a[0] + ((cz - a[1]) * dx) / dz) inside = !inside;
  }
  const d = Math.sqrt(best); if (!inside && d > r) return null; if (d < 1e-6) { const l = Math.hypot(ex, ez) || 1; return { depth: r, nx: -ez / l, nz: ex / l }; }
  const k = (inside ? -1 : 1) / d; return { depth: inside ? r + d : r - d, nx: (cx - bx) * k, nz: (cz - bz) * k };
}
/** Kör–OBB ütközés. Visszaad: null, vagy {depth, nx, nz} (merre kell a kört kitolni). */
export function circleOBB(cx, cz, r, o) {
  const dx = cx - o.x, dz = cz - o.z;
  const rr = r + o.r;
  if (dx * dx + dz * dz > rr * rr) return null;
  const u = dx * o.ux + dz * o.uz, v = -dx * o.uz + dz * o.ux;
  const cu = clamp(u, -o.hl, o.hl), cv = clamp(v, -o.hw, o.hw);
  let du = u - cu, dv = v - cv, depth;
  const d2 = du * du + dv * dv;
  if (d2 > r * r) return null;
  if (o.poly) return circlePoly(cx, cz, r, o.poly);
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    du /= d; dv /= d; depth = r - d;
  } else {
    const pu = o.hl - Math.abs(u), pv = o.hw - Math.abs(v);
    if (pu < pv) { du = Math.sign(u) || 1; dv = 0; depth = pu + r; }
    else { du = 0; dv = Math.sign(v) || 1; depth = pv + r; }
  }
  return { depth, nx: du * o.ux - dv * o.uz, nz: du * o.uz + dv * o.ux };
}

/** A kipörgésgátló visszajelzője: autó hátulról, alatta két csúszásnyom. */
export function tcsIcon(g, x, y, s, color) {
  g.save(); g.translate(x, y); g.scale(s / 40, s / 40); g.fillStyle = g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-10, -18); g.lineTo(10, -18); g.lineTo(15, -7); g.lineTo(15, 3); g.lineTo(-15, 3); g.lineTo(-15, -7); g.closePath(); g.moveTo(-8, -14.5); g.lineTo(-11, -7.5); g.lineTo(11, -7.5); g.lineTo(8, -14.5); g.closePath(); g.fill();
  g.fillRect(-14, 2, 6, 5); g.fillRect(8, 2, 6, 5);
  g.lineWidth = 3; for (const q of [-9, 9]) { g.beginPath(); g.moveTo(q + 1, 10); g.bezierCurveTo(q - 6, 13, q + 6, 16, q - 1, 20); g.stroke(); }
  g.restore();
}
