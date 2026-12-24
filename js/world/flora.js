// Növényzet: valódi levél- és kéregfényképekből épített fák, bokrok, fűcsomók.
// Közel részletes, ágas fa látszik, távolabb ugyanannak a fának a képe; a kettő között fokozatos az átmenet.
import * as THREE from 'three';
import { U } from './materials.js';
import { rng, clamp, lerp, hash2 } from '../core/utils.js';
import { ORIGIN, localInstances, toOrigin } from './origin.js';

const ATLAS = 2048, GRID = 4; // 4×4 mező, mezőnként 512 képpont
export const CELL = { oak: 0, ash: 1, aspen: 2, pine: 3, barkOak: 4, barkPine: 5, barkBirch: 6, grass: 7, tree: 8 };
/** Fajok: a kép mérete (m) és a törzs sugara. A sorrend egyben a képmezők sorrendje. */
export const SPECIES = [
  { n: 'tölgy', size: 9.2, leaf: 0, bark: 4, c: [0, 5.05, 0], r: [2.55, 2.3], tr: 0.23, fork: 2.3, cl: 19, card: 1.95, tint: [0.62, 0.7, 0.5], seed: 11 },
  { n: 'lucfenyő', size: 9.6, leaf: 3, bark: 5, conifer: true, h: 9, tr: 0.19, tint: [0.62, 0.72, 0.66], seed: 5 },
  { n: 'nyárfa', size: 10.4, leaf: 2, bark: 4, c: [0, 5.7, 0], r: [1.12, 4.1], tr: 0.18, fork: 1.5, cl: 20, card: 1.45, tint: [0.62, 0.72, 0.5], up: 1.1, seed: 23 },
  { n: 'kőris', size: 9.6, leaf: 1, bark: 4, c: [0, 5.45, 0], r: [2.15, 2.95], tr: 0.2, fork: 2.2, cl: 20, card: 1.9, tint: [0.72, 0.78, 0.6], seed: 37 },
  { n: 'nyír', size: 9.3, leaf: 2, bark: 6, c: [0, 5.2, 0], r: [1.7, 3.0], tr: 0.12, fork: 2.0, cl: 17, card: 1.5, tint: [0.74, 0.8, 0.55], up: -0.35, seed: 41 },
  { n: 'bokor', size: 3.7, leaf: 1, bark: 4, c: [0, 0.85, 0], r: [1.05, 0.72], tr: 0, fork: 0, cl: 17, card: 1.0, tint: [0.6, 0.68, 0.5], seed: 53 },
  { n: 'tölgy 2', size: 9, leaf: 0, bark: 4, c: [0.15, 4.7, 0.1], r: [2.9, 1.95], tr: 0.26, fork: 1.9, cl: 20, card: 1.9, tint: [0.56, 0.66, 0.46], seed: 77 },
];
export const DROP = 0.3; // ennyivel a talaj alatt kezdődik a kép

// ───────── a fák felépítése ─────────
class Plant {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, cell, u, v, c) {
    const m = 0.012; u = clamp(u, m, 1 - m); v = clamp(v, m, 1 - m);
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(((cell % GRID) + u) / GRID, (Math.floor(cell / GRID) + 1 - v) / GRID); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1;
  }
  /** Kérges ág a megadott pontok mentén. */
  tube(pts, rad, sides, cell, shade) {
    let prev = null, l = 0;
    pts.forEach((q, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      let ux = -dz, uz = dx; const ul = Math.hypot(ux, uz); if (ul < 0.05) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; } const wx = dy * uz, wy = dz * ux - dx * uz, wz = -dy * ux; if (k) l += Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1], q[2] - pts[k - 1][2]);
      const t = l / 3.2, v = Math.abs(((t + 1) % 2) - 1), ring = [];
      for (let i = 0; i <= sides; i++) { const f = (i / sides) * 6.2832, C = Math.cos(f), S = Math.sin(f), nx = ux * C + wx * S, ny = wy * S, nz = uz * C + wz * S, g = shade * (0.8 + 0.2 * (i % 2)); ring.push(this.vert(q[0] + nx * rad[k], q[1] + ny * rad[k], q[2] + nz * rad[k], nx, ny, nz, cell, 1 - Math.abs((i / sides) * 2 - 1), v, [g, g, g])); }
      if (prev) for (let i = 0; i < sides; i++) this.i.push(prev[i], ring[i], ring[i + 1], prev[i], ring[i + 1], prev[i + 1]); prev = ring;
    });
  }
  /** Lombos ágacska egy lapon. m: a csomó közepe, c: a korona közepe – ezekből adódik a lágy árnyalás. */
  card(p, d, size, roll, cell, tint, m, c, droop = 0) {
    let [dx, dy, dz] = d; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; let ux = -dz, uy = 0, uz = dx; const ul = Math.hypot(ux, uz); if (ul < 0.05) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
    const wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux, C = Math.cos(roll), S = Math.sin(roll), sx = ux * C + wx * S, sy = uy * C + wy * S, sz = uz * C + wz * S, q = [];
    for (const [a, b] of [[-0.5, -0.12], [0.5, -0.12], [0.5, 0.88], [-0.5, 0.88]]) {
      const x = p[0] + (sx * a + dx * b) * size, y = p[1] + (sy * a + dy * b) * size - (b > 0 ? droop * size : 0), z = p[2] + (sz * a + dz * b) * size; let nx = (x - m[0]) * 0.8 + (x - c[0]) * 0.55, ny = (y - m[1]) * 0.8 + (y - c[1]) * 0.45 + 0.25, nz = (z - m[2]) * 0.8 + (z - c[2]) * 0.55; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      q.push(this.vert(x, y, z, nx, ny, nz, cell, a + 0.5, b + 0.12, tint));
    }
    this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
/** Egy faj részletes geometriája. */
export function growTree(sp) {
  const T = new Plant(sp.seed), r = T.r, R = (a, b) => a + (b - a) * r();
  if (sp.conifer) {
    T.tube([[0, -0.6, 0], [0, 0.5, 0], [0.03, 3, 0.02], [0, 6, 0], [0, sp.h - 0.4, 0]], [sp.tr * 1.35, sp.tr, sp.tr * 0.8, sp.tr * 0.45, 0.02], 6, sp.bark, 0.75);
    const W = 13; for (let k = 0; k < W; k++) {
      const t = k / (W - 1), y = lerp(1.05, sp.h - 1.0, Math.pow(t, 0.92)), len = lerp(2.75, 0.85, Math.pow(t, 0.85)), n = Math.round(lerp(8, 4, t)), o = R(0, 6.28);
      for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.2832 + R(-0.2, 0.2), l = len * R(0.82, 1.08), el = lerp(-0.12, 0.75, t * t) + R(-0.1, 0.1), g = lerp(0.55, 0.95, t) * R(0.85, 1.1), d = [Math.cos(a), el, Math.sin(a)]; for (const w of [0.35, -0.35]) T.card([d[0] * 0.12, y + R(-0.12, 0.12), d[2] * 0.12], d, l, w + R(-0.15, 0.15), sp.leaf, sp.tint.map((q) => q * g), [0, y - 0.7, 0], [0, y - 1.4, 0], 0.1); }
    }
    for (const w of [0, 1.57]) T.card([0, sp.h - 1.3, 0], [0.02, 1, 0], 1.5, w, sp.leaf, sp.tint, [0, sp.h - 2, 0], [0, sp.h - 3, 0]);
    return T.build();
  }
  const [cx, cy, cz] = sp.c, [rh, rv] = sp.r, G = 2.39996, bend = R(-0.18, 0.18), top = [cx + bend, cy + rv * 0.45, cz - bend];
  if (sp.tr) T.tube([[0, -0.6, 0], [0, 0.25, 0], [bend * 0.4, sp.fork * 0.6, 0.02], [bend, sp.fork, -bend * 0.4], [(bend + top[0]) / 2, (sp.fork + top[1]) / 2, top[2] * 0.6], top], [sp.tr * 1.55, sp.tr, sp.tr * 0.86, sp.tr * 0.74, sp.tr * 0.42, sp.tr * 0.1], 7, sp.bark, 0.85);
  for (let k = 0; k < sp.cl; k++) {
    const f = (k + 0.5) / sp.cl, ny = 1 - 2 * f, h = Math.sqrt(1 - ny * ny), a = k * G + R(-0.25, 0.25), q = R(0.55, 0.78), m = [cx + Math.cos(a) * h * rh * q, cy + ny * rv * q, cz + Math.sin(a) * h * rh * q];
    if (sp.tr) { const y0 = clamp(lerp(sp.fork * 0.9, m[1] - 0.5, 0.62), sp.fork * 0.75, top[1]), t = (y0 - sp.fork) / Math.max(0.1, top[1] - sp.fork), b0 = [lerp(bend, top[0], clamp(t, 0, 1)), y0, lerp(-bend * 0.4, top[2], clamp(t, 0, 1))], mid = [lerp(b0[0], m[0], 0.55), lerp(b0[1], m[1], 0.42), lerp(b0[2], m[2], 0.55)]; T.tube([b0, mid, m], [sp.tr * 0.26, sp.tr * 0.15, sp.tr * 0.05], 4, sp.bark, 0.6); }
    const N = 8; for (let i = 0; i < N; i++) {
      const u = R(-1, 1), w = Math.sqrt(1 - u * u), b = R(0, 6.28), v = [w * Math.cos(b), u, w * Math.sin(b)], o = [m[0] - cx, m[1] - cy, m[2] - cz], ol = Math.hypot(...o) || 1, d = [v[0] * 0.75 + (o[0] / ol) * 0.75, v[1] * 0.7 + (o[1] / ol) * 0.6 + 0.22 + (sp.up || 0), v[2] * 0.75 + (o[2] / ol) * 0.75], size = sp.card * R(0.82, 1.18), p = [m[0] + v[0] * 0.18, m[1] + v[1] * 0.18, m[2] + v[2] * 0.18];
      const ex = [(p[0] + d[0] * size * 0.4 - cx) / rh, (p[1] + d[1] * size * 0.4 - cy) / rv, (p[2] + d[2] * size * 0.4 - cz) / rh], out = clamp(Math.hypot(...ex), 0, 1.2), ao = clamp(0.34 + 0.55 * out + 0.16 * ex[1], 0.3, 1.05) * R(0.88, 1.1);
      T.card(p, d, size, R(0, 3.14), sp.leaf, [sp.tint[0] * ao * R(0.94, 1.08), sp.tint[1] * ao, sp.tint[2] * ao], m, [cx, cy, cz], sp.up < 0 ? 0.25 : 0.04);
    }
  }
  return T.build();
}

// ───────── mintaatlasz ─────────
/** Kicsinyített változatok, amelyekben a lomb távolról sem ritkul ki. */
function mips(data, size) {
  const out = [{ data, width: size, height: size }]; let s = size, src = data;
  const cov = (d, n, k) => { const c = [], w = n / GRID; for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { let q = 0; for (let y = 0; y < w; y += k) for (let x = 0; x < w; x += k) if (d[((j * w + y) * n + i * w + x) * 4 + 3] > 127) q++; c.push(q / Math.ceil(w / k) ** 2); } return c; }, want = cov(data, size, 4);
  while (s > 32) {
    const n = s / 2, d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, a = (y * 2 * s + x * 2) * 4, b = a + 4, c = a + s * 4, e = c + 4, w0 = src[a + 3] + 4, w1 = src[b + 3] + 4, w2 = src[c + 3] + 4, w3 = src[e + 3] + 4, w = w0 + w1 + w2 + w3; for (let k = 0; k < 3; k++) d[o + k] = (src[a + k] * w0 + src[b + k] * w1 + src[c + k] * w2 + src[e + k] * w3) / w; d[o + 3] = (src[a + 3] + src[b + 3] + src[c + 3] + src[e + 3]) / 4; }
    src = d; s = n; const q = new Uint8Array(d), w = n / GRID;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { // a fedettség megőrzése
      const goal = want[j * GRID + i]; if (goal > 0.98 || goal < 0.01) continue; let lo = 0.5, hi = 5; for (let t = 0; t < 9; t++) { const m = (lo + hi) / 2; let c = 0; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (d[((j * w + y) * n + i * w + x) * 4 + 3] * m > 127) c++; if (c / (w * w) < goal) lo = m; else hi = m; }
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const o = ((j * w + y) * n + i * w + x) * 4 + 3; q[o] = Math.min(255, d[o] * hi); }
    }
    out.push({ data: q, width: n, height: n });
  }
  return out;
}
async function picture(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return { c, g };
}
/** Tartalék: rajzolt lomb, ha a képek nem érhetők el. */
function sketch() {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(9), W = ATLAS / GRID;
  for (let k = 0; k < 15; k++) { const x = (k % GRID) * W, y = Math.floor(k / GRID) * W; if (k > 3 && k < 7) { g.fillStyle = k === 6 ? '#c9c8c2' : '#6b5642'; g.fillRect(x, y, W, W); continue; } for (let i = 0; i < 420; i++) { const t = r(), px = x + W / 2 + (r() - 0.5) * W * 0.7, py = y + W * (0.12 + 0.8 * t); g.fillStyle = `hsl(${95 + r() * 20},45%,${24 + r() * 18}%)`; g.beginPath(); g.ellipse(px, py, 15, 9, r() * 3, 0, 7); g.fill(); } }
  return g.getImageData(0, 0, ATLAS, ATLAS).data;
}
/** A képek betöltése: noveny.jpg felső fele a szín, alsó fele az átlátszóság; talaj.jpg: fű és föld. */
export async function loadFlora(base = 'img/') {
  let data; try { const { g } = await picture(base + 'noveny.jpg'), a = g.getImageData(0, 0, ATLAS, ATLAS).data, b = g.getImageData(0, ATLAS, ATLAS, ATLAS).data; for (let i = 0; i < a.length; i += 4) a[i + 3] = clamp((b[i] - 10) * 1.09, 0, 255); data = a; } catch { data = sketch(); }
  const px = new Uint8Array(data.buffer.slice(0)), t = new THREE.DataTexture(px, ATLAS, ATLAS, THREE.RGBAFormat); t.mipmaps = mips(px, ATLAS); t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; U.uFlora = { value: t };
  const S = 512, half = (img, x) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); if (img) g.drawImage(img, x, 0, S, S, 0, 0, S, S); else { const r = rng(4 + x); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); for (let i = 0; i < 24000; i++) { const v = 90 + r() * 80; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * S, r() * S, 2, 3); } } const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; return q; };
  let img = null; try { img = (await picture(base + 'talaj.jpg')).c; } catch { /* rajzolt talaj */ } U.uGrass = { value: half(img, 0) }; U.uDirt = { value: half(img, S) };
}

// ───────── árnyalók ─────────
const UNI = { uEye: { value: new THREE.Vector3() }, uR: { value: 70 }, uGR: { value: 30 } };
const FADE = 'if (uFade>0.) { vec2 fo = cB.xz, fd = uFB-uFA; float ft = clamp(dot(fo-uFA,fd)/max(dot(fd,fd),.01),-.1,.9); shr = smoothstep(1.8,4.4,length(fo-uFA-fd*ft)); }\n';
const V_PARS = 'uniform float uFade, uR, uGR, uTime; uniform vec2 uFA, uFB; uniform vec3 uEye; varying vec2 vQ; varying float vF; varying vec3 vWN; varying vec3 vTint;\n';
const F_PARS = 'uniform sampler2D uFlora; uniform float uSnow, uWet; varying vec2 vQ; varying float vF; varying vec3 vWN; varying vec3 vTint;\n';
// a kissé elmosott minta nyugodtabb képet ad menet közben, mint a tűéles
const ALPHA = 'vec4 fl = texture2D(uFlora, vQ, BIAS); float al = fl.a-(1.-vF)*1.02; al = clamp((al-.5)/max(fwidth(al),.002)+.5,0.,1.);\n';
const LOOK = 'fl.rgb *= vTint; fl.rgb = mix(fl.rgb, vec3(.86,.9,.95), uSnow*smoothstep(-.1,.7,vWN.y)*.8); fl.rgb *= mix(1.,.72,uWet);\n';
// a lomb áteresztő: a nap felőli és az ellenfényes oldal is világos marad
const SOFT = '#if NUM_DIR_LIGHTS > 0\n normal = normalize(normal+directionalLights[0].direction*.3); totalEmissiveRadiance += diffuseColor.rgb*directionalLights[0].color*pow(max(dot(normalize(vViewPosition),-directionalLights[0].direction),0.),3.)*.12;\n#endif\n';

function shader(mat, key, vertex, fragment) {
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, UNI); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F_PARS); vertex(s); fragment(s); };
  mat.customProgramCacheKey = () => 'flora-' + key; return mat;
}
const put = (s, stage, at, text) => { const k = `#include <${at}>`; s[stage] = s[stage].replace(k, k + '\n' + text); };
const swap = (s, stage, at, text) => { s[stage] = s[stage].replace(`#include <${at}>`, text); };
// a lombon belüli árnyékfoltok enyhítve: különben apró, vibráló pettyek lennének
const SHADE = THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\( directionalShadowMap.*\)) : 1\.0;/, '? mix(.45, 1., $1) : 1.0;');
const leafFrag = (bias) => (s) => { swap(s, 'fragmentShader', 'lights_fragment_begin', SHADE); swap(s, 'fragmentShader', 'color_fragment', ALPHA.replace('BIAS', bias) + 'if (al<.03) discard;\n' + LOOK + 'diffuseColor = vec4(fl.rgb, al);\n'); put(s, 'fragmentShader', 'normal_fragment_begin', 'normal = normalize(vNormal);\n' + SOFT); };
const depthFrag = (s) => put(s, 'fragmentShader', 'map_fragment', 'diffuseColor.a = texture2D(uFlora, vQ).a; if (vF<.02) discard;\n');

/** Részletes fa: összehúzódik, ha a kamera és a kocsi közé esne; a koronája alig láthatóan ring. */
const nearVert = (depth) => (s) => {
  if (!depth) swap(s, 'vertexShader', 'color_vertex', 'vTint = color*instanceColor;');
  put(s, 'vertexShader', 'begin_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float shr = 1.; ${depth ? 'vTint = vec3(1.); vWN = vec3(0.,1.,0.);' : FADE + 'vWN = normalize(mat3(instanceMatrix)*normal);'}
    float hq = max(transformed.y-1.5,0.); transformed.xz += vec2(sin(uTime*1.1+cB.x*.7),cos(uTime*.9+cB.z*.6))*hq*hq*.0016; transformed *= shr; vQ = uv; vF = 1.-smoothstep(uR,uR+8.,distance(cB.xz,uEye.xz));`);
};
/** Távoli fa: a kamera felé forduló kép; a faj sorszáma a mátrix kihasználatlan elemében utazik. */
const farVert = (depth) => (s) => {
  if (!depth) swap(s, 'vertexShader', 'color_vertex', 'vTint = instanceColor;');
  swap(s, 'vertexShader', 'project_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz, fw = isOrthographic ? vec3(viewMatrix[0][2],0.,viewMatrix[2][2]) : vec3(cameraPosition.x-cB.x,0.,cameraPosition.z-cB.z); fw = normalize(fw+vec3(1e-5,0.,0.)); vec3 rg = vec3(fw.z,0.,-fw.x);
    vF = smoothstep(uR-9.,uR-2.,distance(cB.xz,uEye.xz)); float on = step(.001,vF), k = ${CELL.tree}.+floor(instanceMatrix[2][0]+.5); vec2 q = vec2(position.x, position.y);
    vec4 mvPosition = modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); mvPosition.xyz += mat3(viewMatrix)*(rg*q.x*instanceMatrix[0][0]+vec3(0.,q.y*instanceMatrix[1][1],0.))*on; gl_Position = projectionMatrix*mvPosition;
    vQ = (vec2(mod(k,4.),floor(k/4.))+vec2(clamp(q.x+.5,.01,.99),clamp(1.-q.y,.01,.99)))/4.; vec2 e = vec2(q.x*2.*sign(instanceMatrix[0][0]),q.y*1.7-.95); ${depth ? 'vWN = vec3(0.); vTint = vec3(1.);' : 'vWN = normalize(rg*e.x+vec3(0.,e.y+.25,0.)+fw*sqrt(max(.08,1.-dot(e,e)))); vNormal = normalize(mat3(viewMatrix)*vWN);'}`);
};
const grassVert = (s) => {
  swap(s, 'vertexShader', 'color_vertex', 'vTint = instanceColor*mix(.8,1.1,uv.y);');
  put(s, 'vertexShader', 'begin_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float gd = distance(cB.xz,uEye.xz), gk = 1.-smoothstep(uGR*.6,uGR,gd); transformed.y *= gk; transformed.xz += vec2(sin(uTime*1.7+cB.x*.9),cos(uTime*1.4+cB.z*.8))*position.y*position.y*.12;
    vWN = vec3(0.,1.,0.); vQ = (vec2(3.,1.)+vec2(clamp(uv.x,.01,.99),clamp(1.-uv.y,.01,.985)))/4.; vF = step(.02,gk);`);
  put(s, 'vertexShader', 'normal_vertex', 'vNormal = normalize(mat3(viewMatrix)*vec3(0.,1.,0.));');
};

export class Flora {
  constructor(world, scene) {
    this.world = world; this.scene = scene; const L = (o) => new THREE.MeshLambertMaterial({ alphaToCoverage: true, side: THREE.DoubleSide, ...o }), D = () => new THREE.MeshDepthMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
    this.nearMat = shader(L({ vertexColors: true }), 'near', nearVert(false), leafFrag('.7')); this.nearDepth = shader(D(), 'near-d', nearVert(true), depthFrag);
    this.farMat = shader(L(), 'far', farVert(false), leafFrag('.4')); this.farDepth = shader(D(), 'far-d', farVert(true), depthFrag);
    this.grassMat = shader(L(), 'grass', grassVert, leafFrag('.6'));
    const q = (this.quad = new THREE.BufferGeometry()); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.near = SPECIES.map((sp) => { const m = localInstances(new THREE.InstancedMesh(growTree(sp), this.nearMat, 420)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = this.nearDepth; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
    this._grass(); this.o = new THREE.Object3D(); this.col = new THREE.Color(); this.at = null; this.set(70, 30);
  }
  /** Hatótávok: részletes fák és fű. */
  set(trees, grass) { UNI.uR.value = trees; UNI.uGR.value = Math.max(1, grass); this.grassOn = grass > 0; this.at = null; if (this.gm) this.gm.visible = this.grassOn; }
  static tint(a, out) { const v = 0.84 + ((a.r * 7) % 1) * 0.34; return out.setRGB(v * (0.92 + ((a.r * 3) % 1) * 0.26), v, v * (0.82 + ((a.r * 11) % 1) * 0.2)); }
  /** Egy csempe fáinak képei egyetlen rajzolásban. */
  tile(t, list) {
    const im = new THREE.InstancedMesh(this.quad, this.farMat, list.length), e = new THREE.Matrix4(), a = e.elements; let lo = 1e9, hi = -1e9;
    list.forEach((w, i) => { const S = SPECIES[w.k].size * w.s; a[0] = S * (w.r % 0.02 > 0.01 ? 1 : -1); a[5] = S * w.hk; a[8] = w.k; a[10] = 1; a[12] = w.x - t.cx; a[13] = w.y - DROP * w.s; a[14] = w.z - t.cz; im.setMatrixAt(i, e); im.setColorAt(i, Flora.tint(w, this.col)); lo = Math.min(lo, w.y); hi = Math.max(hi, w.y + S * 1.2); });
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), Math.hypot(t.size * 0.72 + 6, (hi - lo) / 2)); im.customDepthMaterial = this.farDepth; im.castShadow = true; im.receiveShadow = false; return im;
  }
  update(cam) {
    const x = cam.position.x, z = cam.position.z; UNI.uEye.value.set(x, cam.position.y, z); const p = this.at;
    if (!p || Math.hypot(p.x - x, p.z - z) > 2 || p.ox !== ORIGIN.x || p.oz !== ORIGIN.z || p.rev !== this.world.rev) {
      this.at = { x, z, ox: ORIGIN.x, oz: ORIGIN.z, rev: this.world.rev }; const R = UNI.uR.value + 11, n = this.near.map(() => 0), o = this.o; toOrigin(...this.near);
      for (const t of this.world.tilesNear(x, z, R)) for (const w of t.list || []) { const dx = w.x - x, dz = w.z - z; if (dx * dx + dz * dz > R * R) continue; const m = this.near[w.k], i = n[w.k]; if (i >= m.instanceMatrix.count) continue; n[w.k]++; o.position.set(w.x, w.y, w.z); o.rotation.set(0, w.r, 0); o.scale.set(w.s, w.s * w.hk, w.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, Flora.tint(w, this.col)); }
      this.near.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.updateMatrixWorld(); });
    }
    if (this.grassOn) this._grassUpdate(x, z);
  }

  // ───────── fűcsomók a kamera körül ─────────
  _grass() {
    const P = [], V = [], I = []; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.62, s = Math.sin(a) * 0.62, b = k * 4; P.push(-c, -0.06, -s, c, -0.06, -s * -1, c, 1, s, -c, 1, -s); V.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    this.G = 56; this.step = 1.2; const n = this.G * this.G, m = (this.gm = localInstances(new THREE.InstancedMesh(g, this.grassMat, n))); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.count = 0; m.castShadow = false; m.receiveShadow = true; this.scene.add(m);
    this.cells = Array.from({ length: n }, () => ({ i: NaN, j: NaN, on: false, x: 0, y: 0, z: 0, s: 1, r: 0, c: [1, 1, 1] })); this.gAt = null;
  }
  _grassUpdate(x, z) {
    const G = this.G, st = this.step, ci = Math.round(x / st), cj = Math.round(z / st), p = this.gAt; if (p && p[0] === ci && p[1] === cj && p[2] === ORIGIN.x && p[3] === ORIGIN.z && p[4] === this.world.rev && !this.gTodo) return; if (p && p[4] !== this.world.rev) for (const c of this.cells) if (!c.on) c.i = NaN; this.gAt = [ci, cj, ORIGIN.x, ORIGIN.z, this.world.rev];
    const H = G / 2, o = this.o, m = this.gm; let n = 0, budget = 900; this.gTodo = false; toOrigin(m);
    for (let b = -H; b < H; b++) for (let a = -H; a < H; a++) {
      const i = ci + a, j = cj + b, c = this.cells[(((j % G) + G) % G) * G + (((i % G) + G) % G)];
      if (c.i !== i || c.j !== j) { if (budget-- <= 0) { this.gTodo = true; continue; } c.i = i; c.j = j; c.x = (i + hash2(i, j) - 0.5) * st; c.z = (j + hash2(j, i * 3) - 0.5) * st; c.r = hash2(i * 7, j) * 3; c.on = this.world.grassAt(c.x, c.z, c); if (c.on) c.s = 0.75 + hash2(i, j * 5) * 0.6; }
      if (!c.on) continue; o.position.set(c.x, c.y, c.z); o.rotation.set(0, c.r, 0); o.scale.set(c.s * c.w, c.s * c.h, c.s * c.w); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.instanceColor.setXYZ(n, c.c[0], c.c[1], c.c[2]); n++;
    }
    m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.updateMatrixWorld();
  }
}
