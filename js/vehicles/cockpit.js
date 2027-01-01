// Vezetőfülke: ívelt műszerfal, kormány, kijelzők, szirénapanel, rádió, ajtók, ülések.
// Saját fényszámítás: az ablakokon beszűrődő égfény és az üvegen áteső, kanyarodáskor vándorló napfolt.
// Helyi tengelyek (a kasztniéval közösek): +Z előre, +X balra (a vezető oldala), +Y fel.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from '../world/materials.js';
import { tcsIcon, clamp, damp, lerp, smoothstep } from '../core/utils.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const font = (px, w = 700) => `${w} ${px}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;

// ───────────────────────── anyag ─────────────────────────
const VERT = /* glsl */ `
attribute vec3 aM; varying vec3 vP, vN, vC, vM; varying vec2 vU; uniform mat4 uL;
void main(){ vec4 p = uL*vec4(position,1.); vP = p.xyz; vN = mat3(uL)*normal; vC = color; vM = aM; vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
/** A furgonfülke a fényszámításhoz: ablakok, kijelzők, a vezető szeme, a takarás térrácsa. Más kocsi saját leírást adhat (setCabin). */
const VAN = {
  win: `const vec3 WB = vec3(0.,1.33,2.265), WU = vec3(0.,.8189,-.5740), WN = vec3(0.,.5740,.8189);
const vec4 W[5] = vec4[5](vec4(-.52,1.9,1.87,.2), vec4(0.,1.9,1.87,.2), vec4(.52,1.9,1.87,.2), vec4(.9,1.84,1.2,.24), vec4(-.9,1.84,1.2,.24));
float seg(float v, float a, float b, float s){ return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
// kilát-e a p pontból d irányban valamelyik ablakon?
float win(vec3 p, vec3 d, float s){
  float v = 0., q = dot(d,WN);
  if (q>.02) { float t = dot(WB-p,WN)/q; if (t>0.) { vec3 h = p+d*t-WB; float y = dot(h,WU); v = seg(y,.03,1.27,s)*(1.-smoothstep(-s,s,abs(h.x)-mix(.87,.77,y/1.307))); } }
  if (abs(d.x)>.02) { float t = (sign(d.x)*.9-p.x)/d.x; if (t>0.) { vec3 h = p+d*t; v = max(v, seg(h.y,1.41,2.27,s)*seg(h.z,.62,mix(2.04,1.5,clamp((h.y-1.41)/.86,0.,1.)),s)); } }
  return v;
}`,
  low: 'vec2(.55,1.3)', glow: 'vec2(1.6,1.16)', lit: ['vec3(.43,1.4,1.58)', 'vec3(-.05,1.44,1.54)'], shade: 'vec4(1.66,1.72,1.1,1.2)', eye: [0.43, 1.79, 0.62], box: [0.026, -1.05, 0.36, -0.35, 82, 84, 104],
};
let CAB = VAN;
export function setCabin(c) { CAB = c; SH.uEye.value.set(...c.eye); }
const frag = (v) => /* glsl */ `
uniform vec3 uSun, uSunC, uSky, uGnd, uEye, uGlowC; uniform float uGlow; uniform sampler2D uNoise, uGrain;
#ifdef CMAP
uniform sampler2D map, gmap;
#endif
varying vec3 vP, vN, vC, vM; varying vec2 vU;
${v.win}
vec3 sky(vec3 d){ return mix(uGnd,uSky,smoothstep(-.16,.14,d.y)); }
void main(){
  vec3 n = normalize(vN), v = normalize(uEye-vP); if (dot(n,v)<0.) n = -n;
  vec3 a = abs(n); vec2 uv = a.y>a.x&&a.y>a.z ? vP.xz : a.x>a.z ? vP.zy : vP.xy;
  float g2 = texture2D(uNoise,uv*19.+.37).r;
#ifdef SIMPLE
  vec3 nn = n;
#else
  float g1 = texture2D(uNoise,uv*6.3).r, g3 = texture2D(uNoise,uv*6.3+.5).r;
  float near = 1.-smoothstep(.9,2.6,length(uEye-vP));
  // bőr- és műanyagszemcse: apró, szabálytalan párnácskák; távolabb kisimul
  vec3 gr = texture2D(uGrain,uv*7.5).rgb; vec2 gt = (gr.rg-.5)*2.; vec3 tx = a.x>a.z&&a.x>a.y ? vec3(0.,0.,1.) : vec3(1.,0.,0.), ty = a.y>a.x&&a.y>a.z ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
  vec3 nn = normalize(n+max(vM.y,0.)*near*(.045*(vec3(g1,g2,g3)-.5)+.30*(tx*gt.x+ty*gt.y)));
#endif
  vec3 alb = vC*(1.+max(vM.y,0.)*.22*(g2-.5));
#ifndef SIMPLE
  alb *= mix(1.,.62+.44*gr.b,clamp(vM.y,0.,1.)*near);
#endif
#ifdef CMAP
  alb *= texture2D(map,vU).rgb;
#endif
  vec3 E = vec3(0.);
#ifdef SIMPLE
  { vec3 l = W[1].xyz-vP; float d2 = dot(l,l); l *= inversesqrt(d2); E += sky(l)*.62*max(dot(l,WN),0.)*max(dot(nn,l)*.72+.28,0.)/(d2+.16); }
#else
  for (int i=0;i<5;i++) {
    vec3 l = W[i].xyz-vP; float d2 = dot(l,l); l *= inversesqrt(d2);
    float cw = max(i<3 ? dot(l,WN) : abs(l.x),0.);
    E += sky(l)*W[i].w*cw*max(dot(nn,l)*.72+.28,0.)/(d2+.16);
  }
#endif
  float low = smoothstep(${v.low}.x,${v.low}.y,vP.y);
  E = E*mix(.42,1.,low)+(uSky*.15+uGnd*.13+uSunC*.028)*(.72+.28*nn.y)*mix(.6,1.,low);
  // hangulatfény: éjjel a műszerfal és az ajtók alja halványan dereng
  { float dl = vP.z-${v.glow}.x, dy = vP.y-${v.glow}.y; E += uGlowC*vec3(.75,1.,1.25)*(.045+.075/(1.+9.*dl*dl+14.*dy*dy)); }
  // a kijelzők derengése
  vec3 k = ${v.lit[0]}-vP; float kd = dot(k,k); E += uGlowC*.05*max(dot(nn,k*inversesqrt(kd))*.7+.3,0.)/(kd+.06);
  k = ${v.lit[1]}-vP; kd = dot(k,k); E += uGlowC*.06*max(dot(nn,k*inversesqrt(kd))*.7+.3,0.)/(kd+.06);
  // napfény az üvegen át
  float sv = win(vP+n*.006,uSun,.008)*(1.-smoothstep(${v.shade}.x,${v.shade}.y,vP.z)*(1.-smoothstep(${v.shade}.z,${v.shade}.w,vP.y))); E += uSunC*sv*max(dot(nn,uSun),0.);
  vec3 col = alb*E;
  // tükröződés
  vec3 r = reflect(-v,nn); float gl = vM.x, f = pow(1.-max(dot(nn,v),0.),5.), wv = vM.x*vM.x<.12 ? .5 : win(vP,r,mix(.3,.02,gl));
  vec3 refl = mix(uSky*.045+uGlowC*.004,sky(r),wv);
  vec3 F = mix(vec3((.045+.6*f)*gl*gl+.012),vC,vM.z);
  col = col*(1.-.85*vM.z)+refl*F+uSunC*sv*pow(max(dot(r,uSun),0.),mix(8.,160.,gl))*gl*(.35+1.6*gl)*mix(vec3(1.),vC,vM.z);
#ifdef CMAP
  col += texture2D(gmap,vU).rgb*uGlow;
#endif
  if (vM.y<-.5) col = vC*(.10+uGlow*uGlow*1.5); // hangulatfény-csík
  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SH = { // közös uniformok
  uSun: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uGlowC: { value: new THREE.Color() },
  uEye: { value: V(0.43, 1.79, 0.62) }, uGlow: { value: 1 },
};
/** Ismétlődő bőrmintázat: RG a felület dőlése, B a mélység (a barázdák sötétebbek). */
let grainT = null;
function grain() {
  if (grainT) return grainT; const S = 256, N = 34, cs = S / N, P = [], H = new Float32Array(S * S), D = new Uint8Array(S * S * 4); let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N * N; i++) P.push([((i % N) + 0.12 + rnd() * 0.76) * cs, (((i / N) | 0) + 0.12 + rnd() * 0.76) * cs]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const cx = (x / cs) | 0, cy = (y / cs) | 0; let a = 1e9, b = 1e9; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const ix = cx + i, iy = cy + j, q = P[((iy + N) % N) * N + ((ix + N) % N)], dx = q[0] + (ix < 0 ? -S : ix >= N ? S : 0) - x, dy = q[1] + (iy < 0 ? -S : iy >= N ? S : 0) - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } H[y * S + x] = smoothstep(0, 0.42, (Math.sqrt(b) - Math.sqrt(a)) / cs); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const h = (i, j) => H[((y + j + S) % S) * S + ((x + i + S) % S)], k = (y * S + x) * 4; D[k] = clamp(128 + (h(-1, 0) - h(1, 0)) * 110, 0, 255); D[k + 1] = clamp(128 + (h(0, -1) - h(0, 1)) * 110, 0, 255); D[k + 2] = h(0, 0) * 255; D[k + 3] = 255; }
  grainT = new THREE.DataTexture(D, S, S); grainT.wrapS = grainT.wrapT = THREE.RepeatWrapping; grainT.magFilter = THREE.LinearFilter; grainT.minFilter = THREE.LinearMipmapLinearFilter; grainT.generateMipmaps = true; grainT.anisotropy = 8; grainT.needsUpdate = true; return grainT;
}
const I4 = new THREE.Matrix4();
const MATS = [];
export function cabinMat(uL = I4, map = null, gmap = null) {
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(CAB), vertexColors: true, side: THREE.DoubleSide, defines: map ? { CMAP: 1 } : {}, uniforms: { ...SH, uNoise: U.uNoise, uGrain: { value: grain() }, uL: { value: uL }, map: { value: map }, gmap: { value: gmap } } }); MATS.push(m); return m;
}

// ───────────────────────── alkatrész-gyűjtő ─────────────────────────
const lin = new Map(), color = (c) => { if (!lin.has(c)) lin.set(c, new THREE.Color(c)); return lin.get(c); };
/** Anyagfajták: c szín, g fényesség, s szemcse, m fémesség. */
const SOFT = { c: 0x4a4c50, g: 0.3, s: 1, m: 0 }, HARD = { c: 0x5a5c5f, g: 0.38, s: 0.8, m: 0 }, DARK = { c: 0x24272a, g: 0.4, s: 0.5, m: 0 }, PIANO = { c: 0x0d0f11, g: 0.95, s: 0, m: 0 };
const CHROME = { c: 0xc9ced1, g: 0.85, s: 0, m: 1 }, SATIN = { c: 0xb4b9bc, g: 0.55, s: 0.2, m: 0.75 }, GREY = { c: 0xb2b3b0, g: 0.2, s: 0.8, m: 0 }, CLOTH = { c: 0xb4b5b0, g: 0.05, s: 1.6, m: 0 }, SEAT = { c: 0x222325, g: 0.4, s: 1.2, m: 0 }, RUB = { c: 0x17191b, g: 0.25, s: 0.4, m: 0 };
const STITCH = { c: 0xd8452c, g: 0.1, s: 0, m: 0 }; // a varrás a mentő pirosa
const GLOW = { c: 0x4aa8ff, g: 0, s: -1, m: 0 };
export const MAT = { SOFT, HARD, DARK, PIANO, CHROME, SATIN, GREY, CLOTH, SEAT, RUB, GLOW };
const LIGHT = { c: 0xa8a59d, g: 0.18, s: 1, m: 0 }, LEATHER = { c: 0x3a3a3b, g: 0.3, s: 1.2, m: 0 }, WHITE = { c: 0xe8e8e4, g: 0.2, s: 0.2, m: 0 };

export class Parts {
  constructor() { this.list = []; }
  /** o: {p: hely, r: [x,y,z] fok nélkül (YXZ), q: kvaternió} */
  add(g, mat, o = {}) {
    if (g.index) g = g.toNonIndexed();
    if (o.q) g.applyQuaternion(o.q); else if (o.r) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(o.r[0], o.r[1], o.r[2] || 0, 'YXZ')));
    if (o.p) g.translate(o.p[0], o.p[1], o.p[2]);
    if (o.f) g.applyMatrix4(o.f);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const n = g.attributes.position.count, C = new Float32Array(n * 3), A = new Float32Array(n * 3), c = color(mat.c), k = o.k ?? 1;
    for (let i = 0; i < n; i++) { C[i * 3] = c.r * k; C[i * 3 + 1] = c.g * k; C[i * 3 + 2] = c.b * k; A[i * 3] = mat.g; A[i * 3 + 1] = mat.s; A[i * 3 + 2] = mat.m; }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.BufferAttribute(A, 3)); g.morphAttributes = {};
    this.list.push(g); return this;
  }
  box(w, h, d, r, mat, o) { return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, o); }
  cyl(r0, r1, h, mat, o, seg = 20) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), mat, o); }
  ring(r, t, mat, o, seg = 32) { return this.add(new THREE.TorusGeometry(r, t, 8, seg), mat, o); }
  tube(pts, r, mat, seg = 24, o = {}) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, 7), mat, o); }
  /** Lekerekített gerenda két pont között; nx: a szélesség iránya. */
  beam(a, b, w, d, r, mat, nx = [1, 0, 0]) {
    const A = V(...a), B = V(...b), y = B.clone().sub(A), l = y.length(); y.normalize(); const x = V(...nx); x.addScaledVector(y, -x.dot(y)).normalize();
    const m = new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)), g = new RoundedBoxGeometry(w, l, d, 2, r); g.applyMatrix4(m); const c = A.add(B).multiplyScalar(0.5); return this.add(g, mat, { p: [c.x, c.y, c.z] });
  }
  /** Rácsfelület: f(i, j) → [x, y, z], i: 0..nu, j: 0..nv. */
  grid(nu, nv, f, mat, o) {
    const P = [], I = [], w = nv + 1; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(...f(i / nu, j / nv));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return this.add(g, mat, o);
  }
  mesh(mat) { const m = new THREE.Mesh(mergeGeometries(this.list), mat); m.frustumCulled = false; this.list = []; return m; }
}

/** Környezeti takarás: térrács alapján a zugok, illesztések, árkok sötétebbek (betöltéskor, csúcsonként). */
function occlude(geo) {
  const [S, X0, Y0, Z0, NX, NY, NZ] = CAB.box, [ex, ey, ez] = CAB.eye, G = new Uint8Array(NX * NY * NZ), p = geo.attributes.position.array, n = geo.attributes.normal.array, c = geo.attributes.color.array;
  const id = (x, y, z) => { const i = ((x - X0) / S) | 0, j = ((y - Y0) / S) | 0, k = ((z - Z0) / S) | 0; return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : (k * NY + j) * NX + i; };
  for (let t = 0; t < p.length; t += 9) {
    const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
    const a = Math.min(90, Math.ceil(Math.hypot(ux, uy, uz) / S / 0.8)), b = Math.min(90, Math.ceil(Math.hypot(vx, vy, vz) / S / 0.8));
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const u = i / a, v = (j / b) * (1 - u), q = id(p[t] + ux * u + vx * v, p[t + 1] + uy * u + vy * v, p[t + 2] + uz * u + vz * v); if (q >= 0) G[q] = 1; }
  }
  const D = []; for (let i = 0; i < 22; i++) { const y = 1 - (i + 0.5) / 11, r = Math.sqrt(1 - y * y), a = i * 2.39996; D.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const memo = new Map();
  for (let i = 0; i < p.length; i += 3) {
    let nx = n[i], ny = n[i + 1], nz = n[i + 2]; const x = p[i], y = p[i + 1], z = p[i + 2];
    if (nx * (ex - x) + ny * (ey - y) + nz * (ez - z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const key = Math.round(x * 250) + ',' + Math.round(y * 250) + ',' + Math.round(z * 250) + ',' + Math.round(nx * 4) + ',' + Math.round(ny * 4) + ',' + Math.round(nz * 4); let o = memo.get(key);
    if (o === undefined) {
      let w = 0, h = 0; const sx = x + nx * S * 1.6, sy = y + ny * S * 1.6, sz = z + nz * S * 1.6;
      for (const d of D) { const k = d[0] * nx + d[1] * ny + d[2] * nz; if (k < 0.12) continue; w += k; for (let s = 0; s < 9; s++) { const l = S * (0.6 + s * 1.15), q = id(sx + d[0] * l, sy + d[1] * l, sz + d[2] * l); if (q < 0) break; if (G[q]) { h += k * (1 - s / 10); break; } } }
      o = 1 - 0.72 * (w ? h / w : 0); memo.set(key, o);
    }
    c[i] *= o; c[i + 1] *= o; c[i + 2] *= o;
  }
}

/** Kerettranszformáció: helyi X a néző jobb keze felé, Y fel, Z a néző felé. */
export const frame = (x, y, z, yaw = 0, pitch = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, PI - yaw, 0, 'YXZ')), V(1, 1, 1));

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
export function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// ── a műszerfal keresztmetszete ──
const PROF = [[2.29, 1.285], [2.12, 1.312], [1.94, 1.328], [1.78, 1.33], [1.67, 1.312], [1.612, 1.27], [1.592, 1.205], [1.596, 1.12], [1.622, 1.02], [1.665, 0.92], [1.73, 0.8], [1.84, 0.68], [2.05, 0.6]].map(([z, y]) => V(0, y, z));
const PC = new THREE.CatmullRomCurve3(PROF);
const dashAt = (x, u, off = 0) => {
  const p = PC.getPoint(u), t = PC.getTangent(u), e = smoothstep(0.66, 0.97, Math.abs(x)), c = (1 - smoothstep(0.17, 0.3, Math.abs(x + 0.05))) * smoothstep(0.42, 0.56, u) * (1 - smoothstep(0.86, 1, u));
  return [x, p.y - t.z * off - e * 0.012, p.z + t.y * off + e * e * 0.13 - c * 0.045];
};

/** A tükörlapok közepe; a jobb oldali kicsit előrébb ül, hogy a vezetőülésből is rálátni. */
export const MIR = { left: [1.175, 1.6, 1.96], right: [-1.13, 1.6, 2.06], mid: [0.02, 1.992, 1.462] };

/** A fülke jármű szerint változó részei: rádió kiírása, a külső fényezés színe, kormányembléma. */
const LOOK = { net: 'URH  ·  BUDAPEST 1', call: 'OMSZ 104', paint: 0xd8c010, star: true };

export class Cockpit {
  constructor(body, look = LOOK) {
    this.look = look; this.g = new THREE.Group(); body.add(this.g); this.body = body; this.st = '';
    this._q = new THREE.Quaternion(); this._v = V(0, 0, 0); this._c = new THREE.Color();
    const P = new Parts(); this._dash(P); this._frame(P); this._doors(P); this._seats(P);
    const m = P.mesh(cabinMat()); occlude(m.geometry); this.g.add(m);
    this._screens(); this._wheel(); this._glass(); this._mirrors();
    this.g.traverse((o) => { if (o.isMesh) o.renderOrder = -6; }); // elsőként rajzolva kitakarja a mögötte lévő várost, így az nem kerül számításba
  }

  /** Síkfelirat saját textúrával; a „glow” réteg éjjel világít. */
  _panel(w, h, pw, ph, f, draw, uL = I4, parent = this.g) {
    const [c, g] = canvas(pw, ph), [c2, g2] = canvas(pw, ph), t = tex(c), t2 = tex(c2), q = new Parts();
    q.add(new THREE.PlaneGeometry(w, h), { c: 0xffffff, g: 0.35, s: 0, m: 0 }, { f });
    const m = q.mesh(cabinMat(uL, t, t2)); parent.add(m);
    const redraw = (...a) => { g2.fillStyle = '#000'; g2.fillRect(0, 0, pw, ph); draw(g, g2, pw, ph, ...a); t.needsUpdate = t2.needsUpdate = true; };
    redraw(); return redraw;
  }

  _dash(P) {
    const UD = 0.6; P.grid(64, 34, (i, j) => dashAt(lerp(-0.965, 0.965, i), j * UD), SOFT); P.grid(64, 22, (i, j) => dashAt(lerp(-0.965, 0.965, i), lerp(UD, 1, j)), LIGHT); P.grid(64, 2, (i, j) => dashAt(lerp(-0.965, 0.965, i), lerp(UD - 0.006, UD + 0.004, j), 0.003), RUB);
    const strip = (x0, x1, u0, u1, off, mat, n = 40) => P.grid(n, 3, (i, j) => dashAt(lerp(x0, x1, i), lerp(u0, u1, j), off), mat);
    // díszléc, varrás, kesztyűtartó, légzsák körvonala
    strip(-0.93, -0.3, 0.448, 0.482, 0.004, PIANO); strip(-0.93, -0.3, 0.442, 0.448, 0.0055, CHROME); strip(-0.93, -0.3, 0.482, 0.488, 0.0055, CHROME); strip(0.72, 0.94, 0.448, 0.482, 0.004, PIANO, 14); strip(0.72, 0.94, 0.442, 0.448, 0.0055, CHROME, 14); strip(0.72, 0.94, 0.482, 0.488, 0.0055, CHROME, 14);
    strip(-0.93, -0.3, 0.4895, 0.4945, 0.0045, GLOW); strip(0.72, 0.94, 0.4895, 0.4945, 0.0045, GLOW, 14);
    const sew = (x0, x1, u) => { const n = Math.round((x1 - x0) / 0.0125); for (let i = 0; i < n; i++) { const a = dashAt(x0 + i * 0.0125, u, 0.0022), b = dashAt(x0 + i * 0.0125 + 0.0078, u, 0.0022); P.beam(a, b, 0.0022, 0.0018, 0.0007, STITCH, [0, 0, 1]); } };
    sew(-0.92, -0.3, 0.4); sew(-0.92, -0.3, 0.386); strip(-0.92, -0.3, 0.3925, 0.394, 0.0012, { c: 0x0a0b0c, g: 0, s: 0, m: 0 }); // kettős varrás
    for (const [a, b, c, d] of [[-0.84, -0.32, 0.545, 0.5495], [-0.84, -0.32, 0.71, 0.7145], [-0.84, -0.835, 0.545, 0.7145], [-0.325, -0.32, 0.545, 0.7145], [-0.8, -0.36, 0.2, 0.204], [-0.8, -0.36, 0.3, 0.304], [-0.8, -0.796, 0.2, 0.304], [-0.364, -0.36, 0.2, 0.304]]) strip(a, b, c, d, 0.0015, { c: 0x0a0b0c, g: 0, s: 0, m: 0 }, 14);
    P.box(0.09, 0.02, 0.02, 0.008, DARK, { p: [-0.58, 1.075, 1.592] }); // kesztyűtartó fogantyúja
    // páramentesítő rács a szélvédő tövében
    for (let i = 0; i < 40; i++) P.box(0.006, 0.006, 0.05, 0.002, RUB, { p: [-0.8 + i * 0.041, 1.318, 2.09], r: [0.12, 0] });
    // álló szellőzők vízszintes lamellákkal
    const vent = (x, y, z, w, h, yaw, pitch) => {
      const f = frame(x, y, z, yaw, pitch); P.box(w + 0.018, h + 0.018, 0.05, 0.01, DARK, { p: [0, 0, -0.012], f }); P.box(w, h, 0.004, 0.002, RUB, { p: [0, 0, 0.0135], f }); const n = Math.round(h / 0.0165);
      for (let i = 0; i < n; i++) P.box(w - 0.004, 0.0035, 0.02, 0.0015, HARD, { p: [0, (i - (n - 1) / 2) * 0.0165, 0.014], r: [0.35, 0], f }); P.box(0.03, 0.012, 0.016, 0.004, HARD, { p: [0, -0.008, 0.024], f });
    };
    for (const [x, y, z, w, h, yaw, pt] of [[0.815, 1.225, 1.64, 0.075, 0.125, -0.15, 0.1], [-0.83, 1.225, 1.64, 0.075, 0.125, 0.15, 0.1], [0.115, 1.235, 1.582, 0.075, 0.115, -0.05, 0.12], [-0.225, 1.235, 1.582, 0.075, 0.115, 0.05, 0.12]]) { const f = frame(x, y, z, yaw, pt); for (const q of [-1, 1]) { P.box(w + 0.024, 0.003, 0.006, 0.0012, SATIN, { p: [0, (q * (h + 0.021)) / 2, 0.014], f }); P.box(0.003, h + 0.024, 0.006, 0.0012, SATIN, { p: [(q * (w + 0.021)) / 2, 0, 0.014], f }); } }
    vent(0.815, 1.225, 1.64, 0.075, 0.125, -0.15, 0.1); vent(-0.83, 1.225, 1.64, 0.075, 0.125, 0.15, 0.1); vent(0.115, 1.235, 1.582, 0.075, 0.115, -0.05, 0.12); vent(-0.225, 1.235, 1.582, 0.075, 0.115, 0.05, 0.12);
    // műszercsoport: napellenzős burkolat
    const s = new THREE.Shape(), W = 0.265, H = 0.115; s.moveTo(-W, -H); s.lineTo(W, -H); s.lineTo(W, 0.035); s.bezierCurveTo(W, 0.105, W * 0.72, H, W * 0.45, H + 0.006); s.lineTo(-W * 0.45, H + 0.006); s.bezierCurveTo(-W * 0.72, H, -W, 0.105, -W, 0.035);
    const o = new THREE.Path(), w = 0.243, h = 0.095; o.moveTo(-w, -h); o.lineTo(-w, 0.03); o.bezierCurveTo(-w, 0.088, -w * 0.72, h, -w * 0.45, h + 0.003); o.lineTo(w * 0.45, h + 0.003); o.bezierCurveTo(w * 0.72, h, w, 0.088, w, 0.03); o.lineTo(w, -h); s.holes.push(o);
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.17, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 14 }), ep = e.attributes.position;
    for (let i = 0; i < ep.count; i++) { const k = (ep.getY(i) + H) / (2 * H); ep.setZ(i, ep.getZ(i) - (0.055 * k - 0.02) * (1 - ep.getZ(i) / 0.17)); } e.computeVertexNormals();
    P.add(e, SOFT, { p: [0.43, 1.402, 1.545] }); P.box(0.52, 0.03, 0.2, 0.008, SOFT, { p: [0.43, 1.297, 1.63] }); P.box(0.49, 0.2, 0.01, 0.004, PIANO, { p: [0.43, 1.396, 1.594] });
    // középkonzol és alagút
    P.box(0.36, 0.5, 0.36, 0.04, HARD, { p: [-0.05, 0.7, 1.62], r: [-0.12, 0] }); P.box(0.3, 0.14, 0.42, 0.035, SOFT, { p: [-0.05, 0.86, 1.38] });
    P.box(0.2, 0.012, 0.13, 0.005, PIANO, { p: [-0.05, 0.933, 1.33] });
    // pohártartó kávéval, telefon
    const cup = [-0.15, 0.95, 1.46]; P.cyl(0.046, 0.046, 0.02, RUB, { p: [cup[0], 0.935, cup[2]] }); P.cyl(0.039, 0.028, 0.11, { c: 0xd9d2c4, g: 0.25, s: 0.3, m: 0 }, { p: [cup[0], cup[1] + 0.04, cup[2]] }, 24); P.cyl(0.041, 0.041, 0.012, { c: 0x2b1a12, g: 0.5, s: 0, m: 0 }, { p: [cup[0], cup[1] + 0.098, cup[2]] }, 24); P.cyl(0.0385, 0.035, 0.045, { c: 0x7a4a26, g: 0.1, s: 1, m: 0 }, { p: [cup[0], cup[1] + 0.045, cup[2]] }, 24);
    P.box(0.07, 0.009, 0.145, 0.004, PIANO, { p: [-0.12, 0.944, 1.3], r: [0, 0.2] });
    // hatfokozatú kézi váltó bőrszoknyával
    const G0 = [0.07, 0.95, 1.4]; P.box(0.15, 0.03, 0.17, 0.014, LIGHT, { p: [G0[0], 0.945, G0[2]] }); P.grid(28, 12, (i, j) => { const a = i * 2 * PI, r = lerp(0.066, 0.02, Math.pow(j, 0.75)) * (1 + 0.07 * Math.sin(a * 5 + j * 9) * (1 - j)); return [G0[0] + Math.cos(a) * r, G0[1] + 0.005 + j * 0.105 + 0.006 * Math.sin(j * 19), G0[2] + Math.sin(a) * r * 1.1 - j * 0.012]; }, { ...LEATHER, c: 0x1a1b1d, g: 0.5 });
    P.cyl(0.017, 0.02, 0.026, SATIN, { p: [G0[0], 1.07, 1.388] }); P.add(new THREE.SphereGeometry(0.031, 24, 16), { c: 0x1c1d1f, g: 0.6, s: 0.3, m: 0 }, { p: [G0[0], 1.102, 1.384] });
    // URH-rádió kézibeszélővel és spirálzsinórral
    const f = frame(-0.36, 1.17, 1.578, 0.12, 0.2); P.box(0.075, 0.13, 0.02, 0.008, DARK, { f }); P.box(0.062, 0.165, 0.034, 0.015, RUB, { p: [0, 0.006, 0.026], f }); P.box(0.048, 0.05, 0.02, 0.008, HARD, { p: [0, 0.055, 0.04], f }); for (let i = 0; i < 5; i++) P.box(0.034, 0.003, 0.004, 0.001, RUB, { p: [0, 0.04 + i * 0.0075, 0.051], f }); P.box(0.012, 0.05, 0.016, 0.005, { c: 0xc7631a, g: 0.4, s: 0, m: 0 }, { p: [-0.034, 0.012, 0.03], f }); P.cyl(0.003, 0.004, 0.12, RUB, { p: [0.03, 0.13, 0], f }, 8);
    const A = V(-0.36, 1.085, 1.55), B = V(-0.27, 0.86, 1.4), C = V(-0.22, 0.93, 1.5), pts = [], bz = new THREE.QuadraticBezierCurve3(A, B, C), N = 34 * 8;
    for (let i = 0; i <= N; i++) { const t = i / N, c = bz.getPoint(t), q = i * PI / 4; pts.push([c.x + Math.cos(q) * 0.0075, c.y + Math.sin(q) * 0.004, c.z + Math.sin(q) * 0.0065]); }
    P.tube(pts, 0.0021, RUB, N, {});
    // a műszerfalon: kesztyűs doboz, iratos mappa, matricák
    P.box(0.235, 0.075, 0.115, 0.004, { c: 0xe9eef2, g: 0.15, s: 0.2, m: 0 }, { p: [-0.74, 1.368, 1.95], r: [0, 0.12] }); P.box(0.236, 0.028, 0.116, 0.004, { c: 0x1f63b5, g: 0.15, s: 0.2, m: 0 }, { p: [-0.74, 1.372, 1.95], r: [0, 0.12] }); P.box(0.09, 0.02, 0.035, 0.008, { c: 0x7f9fd6, g: 0.1, s: 1, m: 0 }, { p: [-0.74, 1.412, 1.95], r: [0.1, 0.3] });
    P.box(0.23, 0.006, 0.31, 0.003, { c: 0x5a3a22, g: 0.3, s: 0.8, m: 0 }, { p: [-0.3, 1.341, 1.93], r: [-0.03, -0.18] }); P.box(0.09, 0.012, 0.022, 0.004, CHROME, { p: [-0.275, 1.35, 2.065], r: [-0.03, -0.18] });
    // középkonzol: rádió helye, gombsor vészvillogóval, három nagy klímagomb
    { const f = frame(-0.055, 1.205, 1.558, 0, 0.1); P.box(0.2, 0.112, 0.03, 0.006, DARK, { f }); }
    { const f = frame(-0.055, 1.108, 1.556, 0, 0.16); P.box(0.27, 0.04, 0.03, 0.006, DARK, { f }); }
    { const f = frame(-0.055, 1.035, 1.572, 0, 0.24); P.box(0.3, 0.088, 0.04, 0.012, DARK, { f }); for (const x of [-0.1, 0, 0.1]) { P.cyl(0.034, 0.036, 0.012, RUB, { r: [PI / 2, 0], p: [x, 0, 0.022], f }, 32); P.cyl(0.027, 0.03, 0.026, { c: 0x2a2c2e, g: 0.45, s: 0.3, m: 0 }, { r: [PI / 2, 0], p: [x, 0, 0.034], f }, 32); P.ring(0.0295, 0.0022, CHROME, { p: [x, 0, 0.044], f }, 32); } }
    // rádiókészülék a műszerfal tetején: forgógomb, kijelző, narancs segélygomb
    { const f = frame(-0.56, 1.372, 1.74, -0.35, 0.2); P.box(0.2, 0.07, 0.09, 0.008, RUB, { p: [0, 0, -0.03], f }); P.cyl(0.017, 0.019, 0.026, DARK, { r: [PI / 2, 0], p: [-0.076, 0.012, 0.026], f }, 24); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; P.box(0.003, 0.003, 0.024, 0.001, HARD, { p: [-0.076 + Math.cos(a) * 0.0185, 0.012 + Math.sin(a) * 0.0185, 0.027], f }); } P.box(0.012, 0.009, 0.01, 0.003, { c: 0xe0611a, g: 0.4, s: 0, m: 0 }, { p: [-0.08, -0.022, 0.018], f }); P.box(0.17, 0.02, 0.1, 0.006, DARK, { p: [0, -0.045, -0.03], f }); }
  }

  _frame(P) {
    // padló, lábtér, pedálok
    const CARPET = { c: 0x26282a, g: 0.03, s: 2.4, m: 0 }, MAT = { c: 0x1b1c1e, g: 0.22, s: 0.6, m: 0 };
    P.grid(26, 26, (i, j) => [lerp(-1.0, 1.0, i), 0.455, lerp(-0.22, 2.0, j)], CARPET); P.grid(26, 12, (i, j) => [lerp(-1.0, 1.0, i), lerp(0.455, 0.95, j), lerp(1.96, 2.12, j)], CARPET);
    for (const s of [1, -1]) { P.box(0.52, 0.016, 0.62, 0.007, MAT, { p: [s * 0.52, 0.466, 1.45] }); for (let i = 0; i < 11; i++) P.box(0.45, 0.01, 0.018, 0.004, MAT, { p: [s * 0.52, 0.477, 1.2 + i * 0.05] }); }
    P.box(0.08, 0.1, 0.02, 0.008, RUB, { p: [0.4, 0.66, 1.86], r: [0.5, 0] }); P.box(0.055, 0.17, 0.02, 0.008, SATIN, { p: [0.27, 0.63, 1.88], r: [0.6, 0] }); P.box(0.09, 0.2, 0.03, 0.01, RUB, { p: [0.6, 0.62, 1.9], r: [0.7, 0] });
    for (const s of [1, -1]) {
      const a = [s * 0.918, 1.3, 2.235], b = [s * 0.812, 2.44, 1.47], at = (t, dx, dz) => [lerp(a[0], b[0], t) - s * dx, lerp(a[1], b[1], t), lerp(a[2], b[2], t) - dz];
      P.beam(a, b, 0.075, 0.05, 0.02, GREY, [s, 0, 0.55]); P.beam(at(0.02, 0.012, 0.02), at(0.98, 0.012, 0.02), 0.014, 0.06, 0.006, RUB, [s, 0, 0.55]);
      P.beam(at(0.0, -0.045, -0.005), at(1, -0.045, -0.005), 0.03, 0.03, 0.01, { c: this.look.paint, g: 0.6, s: 0, m: 0 }, [s, 0, 0.55]);
      P.tube([at(0.4, 0.03, 0.02), at(0.42, 0.065, 0.045), at(0.56, 0.068, 0.047), at(0.7, 0.065, 0.045), at(0.72, 0.03, 0.02)], 0.013, GREY, 26); // kapaszkodó
      P.beam([s * 0.84, 2.37, 1.52], [s * 0.86, 2.37, 0.3], 0.09, 0.1, 0.03, GREY); P.beam([s * 0.925, 1.28, 0.44], [s * 0.86, 2.44, 0.44], 0.09, 0.2, 0.03, GREY, [1, 0, 0]);
      P.beam([s * 0.905, 1.38, 0.55], [s * 0.865, 2.33, 0.55], 0.02, 0.03, 0.008, RUB); P.beam([s * 0.862, 2.32, 0.55], [s * 0.85, 2.32, 1.55], 0.02, 0.025, 0.008, RUB);
      // biztonsági öv a B-oszlopon
      P.box(0.03, 0.09, 0.045, 0.008, HARD, { p: [s * 0.835, 2.02, 0.42] }); P.beam([s * 0.82, 2.0, 0.42], [s * 0.86, 0.8, 0.34], 0.004, 0.046, 0.0015, { c: 0x26282b, g: 0.1, s: 1.5, m: 0 });
      // napellenző
      P.box(0.44, 0.15, 0.018, 0.008, CLOTH, { p: [s * 0.41, 2.375, 1.385], r: [1.18, 0], k: 0.92 }); P.tube([[s * 0.17, 2.41, 1.46], [s * 0.66, 2.41, 1.46]], 0.006, SATIN, 4);
    }
    P.beam([-0.84, 2.42, 1.5], [0.84, 2.42, 1.5], 0.07, 0.07, 0.025, GREY, [0, 1, 0]);
    P.grid(18, 14, (i, j) => { const x = lerp(-0.87, 0.87, i); return [x, 2.475 - 0.05 * Math.pow(Math.abs(x) / 0.87, 4), lerp(1.52, -0.22, j)]; }, CLOTH);
    // fejkonzol olvasólámpákkal
    P.box(0.3, 0.045, 0.2, 0.018, GREY, { p: [0, 2.435, 1.33] }); for (const s of [1, -1]) P.box(0.075, 0.012, 0.05, 0.005, WHITE, { p: [s * 0.085, 2.41, 1.33] }); P.box(0.05, 0.012, 0.045, 0.005, PIANO, { p: [0, 2.41, 1.33] });
    // hátfal kisablakkal
    P.box(1.86, 2.05, 0.04, 0.01, GREY, { p: [0, 1.45, -0.22], k: 0.8 }); P.box(0.62, 0.42, 0.03, 0.03, RUB, { p: [0, 1.95, -0.2] }); P.box(0.56, 0.36, 0.03, 0.02, PIANO, { p: [0, 1.95, -0.193] });
  }

  _doors(P) {
    for (const s of [1, -1]) {
      const pr = [[0.965, 0.44], [0.95, 0.72], [0.925, 0.9], [0.915, 1.04], [0.93, 1.16], [0.935, 1.3], [0.9, 1.372], [0.935, 1.395]].map(([x, y]) => V(x, y, 0)), c = new THREE.CatmullRomCurve3(pr);
      const at = (z, u, off = 0) => { const p = c.getPoint(u); return [s * (p.x - off), p.y, z]; };
      P.grid(24, 26, (i, j) => at(lerp(0.36, 2.16, i), j), HARD); P.grid(10, 8, (i, j) => at(lerp(0.4, 2.1, i), lerp(0.02, 0.66, j), 0.004), LIGHT);
      P.beam([s * 0.905, 1.392, 0.4], [s * 0.905, 1.392, 2.1], 0.022, 0.05, 0.008, RUB, [0, 1, 0]);
      P.grid(12, 6, (i, j) => at(lerp(0.44, 1.46, i), lerp(0.655, 0.8, j), 0.007), { c: 0x3b3e42, g: 0.08, s: 1.5, m: 0 }); for (const u of [0.65, 0.805]) P.tube([at(0.44, u, 0.008), at(0.95, u, 0.008), at(1.46, u, 0.008)], 0.0026, SATIN, 16); P.tube([at(0.44, 0.64, 0.009), at(0.95, 0.64, 0.009), at(1.46, 0.64, 0.009)], 0.0022, GLOW, 16); for (let i = 0; i < 80; i++) P.beam(at(0.45 + i * 0.0125, 0.785, 0.009), at(0.4578 + i * 0.0125, 0.785, 0.009), 0.0022, 0.0018, 0.0007, STITCH, [0, 1, 0]);
      // könyöklő, húzó, kilincs, hangszóró, térképzseb
      P.box(0.11, 0.06, 0.72, 0.024, LIGHT, { p: [s * 0.87, 1.04, 1.02] }); P.box(0.06, 0.012, 0.12, 0.005, PIANO, { p: [s * 0.862, 1.072, 1.27], r: [0.08, 0] }); for (const q of [-0.026, 0.026]) P.box(0.036, 0.012, 0.04, 0.004, DARK, { p: [s * 0.862, 1.079, 1.27 + q], r: [0.16, 0] });
      if (s > 0) { P.box(0.03, 0.1, 0.17, 0.004, { c: 0x8ec9e6, g: 0.12, s: 0.6, m: 0 }, { p: [0.862, 0.72, 1.28], r: [0.1, 0, 0.12] }); P.box(0.028, 0.1, 0.17, 0.004, { c: 0xa9d8ee, g: 0.12, s: 0.6, m: 0 }, { p: [0.835, 0.71, 1.24], r: [0.02, 0.05, 0.1] }); } P.tube([[s * 0.9, 1.05, 1.5], [s * 0.845, 1.1, 1.47], [s * 0.845, 1.17, 1.42], [s * 0.905, 1.21, 1.38]], 0.013, DARK, 20);
      P.box(0.02, 0.05, 0.13, 0.009, DARK, { p: [s * 0.915, 1.235, 1.2] }); P.box(0.016, 0.022, 0.1, 0.007, CHROME, { p: [s * 0.9, 1.238, 1.205] });
      P.cyl(0.085, 0.09, 0.012, DARK, { p: [s * 0.94, 0.75, 1.72], r: [0, 0, PI / 2] }, 32); P.ring(0.086, 0.004, SATIN, { p: [s * 0.933, 0.75, 1.72], r: [0, PI / 2] });
      for (let i = 0; i < 6; i++) P.ring(0.013 + i * 0.0125, 0.0018, RUB, { p: [s * 0.932, 0.75, 1.72], r: [0, PI / 2] }, 26);
      P.box(0.075, 0.17, 0.8, 0.02, LIGHT, { p: [s * 0.885, 0.62, 1.1] });
    }
  }

  _seats(P) {
    const seat = (x, w, z = 0) => {
      P.box(w, 0.15, 0.52, 0.055, SEAT, { p: [x, 0.86, 0.6 + z], r: [-0.08, 0] }); P.box(w * 0.62, 0.02, 0.44, 0.01, { ...SEAT, c: 0x2b2c2f }, { p: [x, 0.938, 0.6 + z], r: [-0.08, 0] });
      for (const s of [1, -1]) { P.box(0.075, 0.17, 0.5, 0.035, SEAT, { p: [x + s * (w / 2 - 0.03), 0.875, 0.6 + z], r: [-0.08, 0], k: 0.8 }); P.box(0.075, 0.62, 0.17, 0.035, SEAT, { p: [x + s * (w / 2 - 0.03), 1.22, 0.24 + z], r: [-0.14, 0], k: 0.8 }); }
      P.box(w, 0.66, 0.13, 0.05, SEAT, { p: [x, 1.24, 0.225 + z], r: [-0.14, 0] }); P.box(w * 0.6, 0.52, 0.02, 0.01, { ...SEAT, c: 0x2b2c2f }, { p: [x, 1.25, 0.292 + z], r: [-0.14, 0] });
      for (const s of [1, -1]) for (const o of [0, 0.013]) { const e = x + s * (w * 0.315 + o); P.tube([[e, 0.951 - 0.02, 0.38 + z], [e, 0.951, 0.6 + z], [e, 0.951 + 0.014, 0.82 + z]], 0.0013, { c: 0xd8452c, g: 0.1, s: 0, m: 0 }, 10); P.tube([[e, 1.0, 0.345 + z], [e, 1.25, 0.309 + z], [e, 1.5, 0.27 + z]], 0.0013, { c: 0xd8452c, g: 0.1, s: 0, m: 0 }, 10); }
      for (const s of [1, -1]) P.cyl(0.006, 0.006, 0.12, CHROME, { p: [x + s * 0.06, 1.6, 0.17 + z] }, 8); P.box(0.27, 0.17, 0.09, 0.04, SEAT, { p: [x, 1.7, 0.175 + z] });
      P.box(w * 0.9, 0.36, 0.5, 0.03, HARD, { p: [x, 0.62, 0.55 + z], k: 0.6 });
    };
    seat(-0.52, 0.52); seat(0.43, 0.54, -0.1);
    P.box(0.3, 0.05, 0.4, 0.02, SOFT, { p: [-0.05, 0.98, 0.5] }); // középső könyöklő
  }

  _screens() {
    // műszeregység
    [this.dash, this.dg] = canvas(1024, 368); this.dashTex = tex(this.dash); [this.back] = canvas(1024, 368); this._gauges();
    const lit = (w, h, t, f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.applyMatrix4(f); m.frustumCulled = false; this.g.add(m); return m.material; };
    this.dashMat = lit(0.442, 0.1588, this.dashTex, frame(0.43, 1.388, 1.5865, 0, 0.04));
    // középső érintőképernyő
    const f = frame(-0.225, 1.44, 1.5, -0.44, 0.15), P = new Parts();
    P.box(0.412, 0.264, 0.016, 0.0075, PIANO, { f }); P.box(0.396, 0.246, 0.026, 0.012, DARK, { p: [0, 0, -0.014], f }); P.box(0.1, 0.1, 0.12, 0.03, SOFT, { p: [-0.26, 1.35, 1.6] });
    P.cyl(0.0085, 0.0085, 0.004, CHROME, { p: [0.196, 0, 0.009], r: [Math.PI / 2, 0], f }, 16);
    this.g.add(P.mesh(cabinMat())); this.navMat = lit(0.376, 0.235, null, f.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0085))); this.navMat.color.set(0x111111);

    const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, ctr = (g, px, w) => { g.font = font(px, w); g.textAlign = 'center'; g.textBaseline = 'middle'; };
    // középkonzol feliratai
    this._panel(0.186, 0.098, 744, 392, frame(-0.055, 1.2065, 1.5415, 0, 0.1), (g, e, w, h) => {
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, w, h); g.fillStyle = '#14171a'; rr(g, 92, 24, w - 116, h - 48, 10); g.fill(); g.strokeStyle = '#2b2f33'; g.lineWidth = 3; g.stroke();
      ['MIC', 'RST', '⏻', '⌂', '◂', '+', '−'].forEach((t, i) => { for (const q of [g, e]) { q.fillStyle = q === g ? '#aab2b7' : '#6f7a80'; ctr(q, i < 2 ? 17 : 28, 600); if (t === '⏻' || t === '⌂') { q.strokeStyle = q.fillStyle; q.lineWidth = 3; q.beginPath(); if (t === '⏻') { q.arc(46, 142, 11, -1, 4.14); q.moveTo(46, 126); q.lineTo(46, 142); } else { q.moveTo(33, 194); q.lineTo(46, 181); q.lineTo(59, 194); q.moveTo(37, 192); q.lineTo(37, 206); q.lineTo(55, 206); q.lineTo(55, 192); } q.stroke(); } else q.fillText(t, 46, 42 + i * 51); } });
      for (const q of [g, e]) { q.fillStyle = q === g ? '#8fa3ad' : '#5d727d'; ctr(q, 30, 600); q.fillText(this.look.net, w / 2 + 40, 96); q.fillStyle = q === g ? '#dfe8ec' : '#9fb4be'; ctr(q, 92, 600); q.fillText(this.look.call, w / 2 + 40, 196); q.fillStyle = q === g ? '#4fc27a' : '#2f8a55'; ctr(q, 28, 600); q.fillText('KAPCSOLÓDVA', w / 2 + 40, 296); }
    });
    this._panel(0.262, 0.033, 1048, 132, frame(-0.055, 1.109, 1.5405, 0, 0.16), (g, e, w, h) => {
      g.fillStyle = '#15171a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { const x = 8 + i * 148; g.fillStyle = '#1f2225'; rr(g, x, 8, 140, h - 16, 10); g.fill(); for (const q of [g, e]) { q.strokeStyle = q.fillStyle = i === 3 ? '#ff3a2c' : q === g ? '#c8ced2' : '#737b80'; q.lineWidth = 5; q.lineJoin = 'round'; q.beginPath(); if (i === 3) { q.moveTo(x + 70, 34); q.lineTo(x + 102, 92); q.lineTo(x + 38, 92); q.closePath(); q.stroke(); q.beginPath(); q.moveTo(x + 70, 58); q.lineTo(x + 82, 80); q.lineTo(x + 58, 80); q.closePath(); q.stroke(); } else { ctr(q, 34, 700); q.fillText(['P', '((!))', 'A/C', '', 'OFF', 'REST', 'MAX'][i], x + 70, h / 2 + 2); } } }
    });
    this._panel(0.29, 0.016, 1160, 64, frame(-0.055, 1.0815, 1.5525, 0, 0.24), (g, e, w, h) => { g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, w, h); ['MAX', 'AUTO', 'REAR'].forEach((t, i) => { for (const q of [g, e]) { q.fillStyle = q === g ? '#d5dadd' : '#7c858a'; ctr(q, 42, 600); q.fillText(t, w / 2 + (i - 1) * 400, h / 2 + 2); } }); });
    // megkülönböztető jelzés kezelőpanelje a kormány mellett: ikonok narancs és piros gombokkal
    { const f2 = frame(0.078, 1.462, 1.492, -0.2, 0.16), Q = new Parts(); Q.box(0.19, 0.176, 0.018, 0.0085, PIANO, { f: f2 }); Q.box(0.176, 0.162, 0.03, 0.01, DARK, { p: [0, 0, -0.014], f: f2 }); Q.cyl(0.012, 0.016, 0.16, DARK, { p: [0.078, 1.36, 1.56], r: [0.5, 0] }, 14); this.g.add(Q.mesh(cabinMat()));
      this.drawSiren = this._panel(0.18, 0.166, 900, 830, f2.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0096)), (g, e, w, h, s = {}) => this._sirenPanel(g, e, w, h, s)); }
    // feliratok: kesztyűs doboz, eset-lap
    this._panel(0.2, 0.026, 400, 52, frame(-0.748, 1.372, 1.891, -0.12, 0), (g, e, w, h) => { g.fillStyle = '#1f63b5'; g.fillRect(0, 0, w, h); ctr(g, 34, 800); g.fillStyle = '#fff'; g.fillText('NITRIL KESZTYŰ  ·  L', w / 2, h / 2 + 2); void e; });
    const pf = new THREE.Matrix4().compose(V(-0.302, 1.3455, 1.915), new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2 - 0.03, PI - 0.18, 0, 'YXZ')), V(1, 1, 1));
    this._panel(0.2, 0.27, 400, 540, pf, (g, e, w, h) => {
      g.fillStyle = '#b9b7ae'; g.fillRect(0, 0, w, h); g.fillStyle = '#a81c23'; g.fillRect(0, 0, w, 58); ctr(g, 34, 800); g.fillStyle = '#fff'; g.fillText('ESETLAP', w / 2, 31); g.strokeStyle = '#8f979b'; g.lineWidth = 2; ctr(g, 20, 600); g.textAlign = 'left'; g.fillStyle = '#3a4146';
      ['Név', 'Kor', 'Helyszín', 'Vérnyomás', 'Pulzus', 'SpO2', 'Ellátás', '', '', 'Kórház'].forEach((t, i) => { const y = 92 + i * 42; g.fillText(t, 22, y); g.beginPath(); g.moveTo(t ? 130 : 22, y + 12); g.lineTo(w - 22, y + 12); g.stroke(); }); void e;
    });
  }

  _sirenPanel(g, e, w, h, s) {
    g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, w, h); const OR = '#ff6a2b', RE = '#ff3424', WH = '#dfe5e8', T = (q, t, x, y, px, a = 'center', wt = 600) => { q.font = font(px, wt); q.textAlign = a; q.textBaseline = 'middle'; q.fillText(t, x, y); };
    const both = (f) => { f(g, 1); f(e, 0); };
    both((q, d) => { q.strokeStyle = q.fillStyle = d ? WH : '#8d979c'; q.lineWidth = 4; q.beginPath(); q.roundRect(36, 40, 214, 150, 8); q.stroke(); T(q, '12.61 V', 54, 76, 36, 'left'); T(q, '12.28 V', 54, 116, 36, 'left'); T(q, '22 °C', 54, 156, 36, 'left'); q.fillRect(196, 66, 34, 14); q.fillRect(203, 56, 20, 12); q.fillRect(210, 102, 7, 28); q.fillRect(199, 112, 29, 7); });
    // ikonmező: [oszlop, sor, rajz, ég-e, szín]
    const X = (i) => 316 + i * 138, Y = [112, 232, 352, 472];
    const D = {
      beacon: (q) => { q.moveTo(-24, 22); q.lineTo(24, 22); q.moveTo(-17, 20); q.lineTo(-17, 2); q.arc(0, 2, 17, Math.PI, 0); q.lineTo(17, 20); for (const a of [-2.5, -1.57, -0.64]) { q.moveTo(Math.cos(a) * 24, 2 + Math.sin(a) * 24); q.lineTo(Math.cos(a) * 34, 2 + Math.sin(a) * 34); } },
      horn: (q) => { q.moveTo(-28, -8); q.lineTo(-10, -8); q.lineTo(14, -22); q.lineTo(14, 22); q.lineTo(-10, 8); q.lineTo(-28, 8); q.closePath(); for (const r of [10, 20]) { q.moveTo(20 + r * 0.6, -r); q.arc(16, 0, r * 1.15, -0.9, 0.9); } },
      head: (q) => { q.moveTo(4, -20); q.arc(4, 0, 20, -1.57, 1.57); q.closePath(); for (const y of [-14, 0, 14]) { q.moveTo(-6, y); q.lineTo(-30, y + 6); } },
      wiper: (q) => { q.moveTo(-28, -10); q.quadraticCurveTo(0, -30, 28, -10); q.lineTo(16, 18); q.quadraticCurveTo(0, 8, -16, 18); q.closePath(); q.moveTo(0, 24); q.lineTo(14, -14); },
      work: (q) => { q.rect(-16, -22, 32, 22); for (const x of [-14, 0, 14]) { q.moveTo(x, 8); q.lineTo(x * 1.6, 28); } },
      door: (q) => { q.rect(-20, -26, 40, 52); q.moveTo(0, -26); q.lineTo(0, 26); q.moveTo(-6, 0); q.lineTo(-6, 6); q.moveTo(6, 0); q.lineTo(6, 6); },
      man: (q) => { q.arc(0, -18, 7, 0, 6.3); q.moveTo(0, -10); q.lineTo(0, 8); q.lineTo(-10, 26); q.moveTo(0, 8); q.lineTo(10, 26); q.moveTo(-14, -2); q.lineTo(14, -2); }, tool: (q) => { q.moveTo(-20, 20); q.lineTo(20, -20); q.moveTo(-20, -20); q.lineTo(20, 20); },
    };
    const icon = (x, y, k, on, c, off = WH) => both((q, d) => { q.save(); q.translate(x, y); q.globalAlpha = d ? 1 : on ? 1 : 0.4; if (on) { q.fillStyle = c; q.beginPath(); q.roundRect(-46, -46, 92, 92, 10); q.fill(); } q.strokeStyle = on ? '#0b0c0e' : off; q.lineWidth = 4.5; q.lineJoin = q.lineCap = 'round'; if (!on) { q.beginPath(); q.roundRect(-46, -46, 92, 92, 10); q.stroke(); } q.beginPath(); D[k](q); q.stroke(); q.restore(); });
    icon(X(0), Y[0], 'beacon', s.beacons, '#39c5ff'); icon(X(1), Y[0], 'horn', s.siren, '#ff4a33'); icon(X(2), Y[0], 'head', s.head, '#3fdc78'); both((q) => { q.strokeStyle = q.fillStyle = OR; q.lineWidth = 6; q.beginPath(); q.arc(X(3) + 12, Y[0], 44, 0, 7); q.stroke(); T(q, 'ok', X(3) + 12, Y[0] - 2, 52, 'center', 700); });
    icon(X(0) - 230, Y[1] + 30, 'work', false, WH); icon(X(1), Y[1], 'tool', false, WH, RE); icon(X(3) + 6, Y[1], 'man', false, WH, RE);
    icon(X(0), Y[2] - 10, 'door', true, '#dfe5e8'); icon(X(2), Y[2] - 10, 'wiper', s.wiper > 0, '#ffd21a'); both((q) => { q.fillStyle = '#ffcf1f'; q.beginPath(); q.moveTo(X(3) + 6, Y[2] - 60); q.lineTo(X(3) + 62, Y[2] + 38); q.lineTo(X(3) - 50, Y[2] + 38); q.closePath(); q.fill(); q.strokeStyle = '#14161a'; q.lineWidth = 5; q.save(); q.translate(X(3) + 6, Y[2] + 6); q.scale(0.85, 0.85); q.beginPath(); D.man(q); q.stroke(); q.restore(); });
    both((q) => { q.strokeStyle = q.fillStyle = OR; q.lineWidth = 5; const x = X(1), y = Y[2] - 10; q.beginPath(); q.arc(x, y, 40, 0, 7); q.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), z = Math.sin(a); q.beginPath(); q.moveTo(x + c * 32, y + z * 32); q.lineTo(x + c * 16 - z * 11, y + z * 16 + c * 11); q.lineTo(x + c * 16 + z * 11, y + z * 16 - c * 11); q.fill(); } });
    // a kiválasztott szirénahang kiírva
    both((q, d) => { const on = s.siren || s.horn; q.fillStyle = on ? '#ff4a33' : d ? '#24282c' : '#000'; q.beginPath(); q.roundRect(40, 424, w - 80, 92, 14); q.fill(); q.fillStyle = on ? '#0c0d0f' : d ? '#c9d1d5' : '#7d878c'; T(q, (s.horn ? 'DUDA' : s.tone || 'NÉ-NÓ').toUpperCase(), w / 2, 472, 66, 'center', 800); });
    // alsó gombsor iránygombbal
    both((q, d) => { q.strokeStyle = q.fillStyle = OR; q.globalAlpha = d ? 1 : 0.75; q.lineWidth = 7; for (const x of [96, 204, w - 204, w - 96]) { q.beginPath(); q.roundRect(x - 44, 566, 88, 88, 26); q.stroke(); q.beginPath(); q.arc(x, 610, 26, 0, 7); q.stroke(); } q.beginPath(); q.arc(w / 2, 672, 104, 0, 7); q.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), z = Math.sin(a), x = w / 2, y = 672; q.beginPath(); q.moveTo(x + c * 84, y + z * 84); q.lineTo(x + c * 52 - z * 20, y + z * 52 + c * 20); q.lineTo(x + c * 52 + z * 20, y + z * 52 - c * 20); q.fill(); } q.lineWidth = 4; for (const [x, t] of [[w / 2 - 176, 'esc'], [w / 2 + 176, 'ok']]) { q.beginPath(); q.ellipse(x, 742, 42, 26, 0, 0, 7); q.stroke(); T(q, t, x, 741, 30); } q.globalAlpha = 1; });
    e.fillStyle = '#e8eef1'; g.fillStyle = '#e8eef1'; g.beginPath(); g.arc(w - 60, h - 44, 9, 0, 7); g.fill();
  }

  /** A műszerek álló része (skála, feliratok) egyszer készül el. */
  _gauges() {
    const g = this.back.getContext('2d'); g.fillStyle = '#05070a'; g.fillRect(0, 0, 1024, 368);
    const dial = (cx, max, step, sub, label, fmt, red) => {
      const cy = 190, R = 160, a0 = PI * 0.78, a1 = PI * 2.22, A = (v) => lerp(a0, a1, v / max), bg = g.createRadialGradient(cx, cy, 20, cx, cy, R); bg.addColorStop(0, '#141a21'); bg.addColorStop(1, '#090c10');
      g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); const rg = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); rg.addColorStop(0, '#eef2f4'); rg.addColorStop(0.45, '#6d767c'); rg.addColorStop(0.7, '#b9c1c5'); rg.addColorStop(1, '#4b5257'); g.strokeStyle = rg; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      if (red) { g.strokeStyle = '#d5202a'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, R - 17, A(red), a1); g.stroke(); }
      g.strokeStyle = '#e8eef1'; g.fillStyle = '#eef3f5'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(30, 600);
      for (let v = 0; v <= max + 1e-6; v += sub) { const a = A(v), big = Math.abs(v / step - Math.round(v / step)) < 1e-6, c = Math.cos(a), s = Math.sin(a); g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(cx + c * (R - 12), cy + s * (R - 12)); g.lineTo(cx + c * (R - (big ? 32 : 23)), cy + s * (R - (big ? 32 : 23))); g.stroke(); if (big) g.fillText(fmt(v), cx + c * (R - 56), cy + s * (R - 54)); }
      g.font = font(22, 500); g.fillStyle = '#93a0a8'; g.fillText(label, cx, cy - 62);
    };
    dial(180, 6, 1, 0.25, '1/min ×1000', (v) => v || '', 5); dial(844, 200, 20, 10, 'km/h', (v) => v || '');
    // kis mutatók: hűtővíz és üzemanyag
    for (const [cx, a, b] of [[180, '50', '130'], [844, '0', '1/1']]) { g.fillStyle = '#0a0d11'; g.beginPath(); g.arc(cx, 292, 43, 0, 7); g.fill(); g.strokeStyle = '#7f8a91'; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, 292, 40, PI * 1.0, PI * 2.0); g.stroke(); g.strokeStyle = '#e8eef1'; for (let i = 0; i <= 4; i++) { const t = PI * (1 + i / 4), l = i % 2 ? 7 : 11; g.beginPath(); g.moveTo(cx + Math.cos(t) * 40, 292 + Math.sin(t) * 40); g.lineTo(cx + Math.cos(t) * (40 - l), 292 + Math.sin(t) * (40 - l)); g.stroke(); } g.font = font(17, 600); g.fillStyle = '#c6cfd4'; g.fillText(a, cx - 32, 306); g.fillText(b, cx + 32, 306); }
  }

  /** s: {kmh, rpm, gear, beacons, siren, head, wiper, nav, clock, temp, limit, trip} */
  drawDash(s) {
    const g = this.dg; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.back, 0, 0);
    const needle = (cx, v, max) => { const a = lerp(PI * 0.78, PI * 2.22, clamp(v / max, 0, 1)), c = Math.cos(a), q = Math.sin(a); g.strokeStyle = '#ff4a30'; g.lineCap = 'round'; g.lineWidth = 7; g.shadowColor = '#ff3a20'; g.shadowBlur = 12; g.beginPath(); g.moveTo(cx - c * 24, 190 - q * 24); g.lineTo(cx + c * 134, 190 + q * 134); g.stroke(); g.shadowBlur = 0; g.fillStyle = '#1b2025'; g.beginPath(); g.arc(cx, 190, 21, 0, 7); g.fill(); g.strokeStyle = '#59646c'; g.lineWidth = 3; g.stroke(); };
    needle(180, s.rpm, 6); needle(844, s.kmh, 200);
    for (const [cx, v] of [[180, 0.5], [844, clamp(s.fuel ?? 1, 0, 1)]]) { const a = PI * (1 + v), c = Math.cos(a), q = Math.sin(a); g.strokeStyle = '#ff4a30'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, 292); g.lineTo(cx + c * 32, 292 + q * 32); g.stroke(); g.fillStyle = '#20262b'; g.beginPath(); g.arc(cx, 292, 7, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = font(112, 700); g.fillText(Math.round(s.kmh), 512, 128); g.font = font(26, 500); g.fillStyle = '#93a0a8'; g.fillText('km/h', 512, 192);
    for (const d of [-1, 1]) { const on = s.ind === d && s.blink, X = (q) => 512 + d * q; g.fillStyle = on ? '#35e07a' : '#1c2227'; g.beginPath(); g.moveTo(X(142), 84); g.lineTo(X(118), 62); g.lineTo(X(118), 75); g.lineTo(X(98), 75); g.lineTo(X(98), 93); g.lineTo(X(118), 93); g.lineTo(X(118), 106); g.closePath(); g.fill(); } // irányjelző
    tcsIcon(g, 392, 160, 52, s.tcs ? '#ffb01f' : '#1c2227'); // kipörgésgátló
    g.fillStyle = '#93a0a8'; g.font = font(24, 600); g.textAlign = 'left'; g.fillText(s.clock, 372, 32); g.textAlign = 'right'; g.fillText(s.temp + ' °C', 652, 32);
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.beginPath(); g.moveTo(372, 216); g.lineTo(652, 216); g.stroke();
    // fokozat, megengedett sebesség, útvonal
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = font(50, 700); g.fillText(s.gear, 412, 256); g.fillStyle = '#fff'; g.beginPath(); g.arc(612, 256, 27, 0, 7); g.fill(); g.strokeStyle = '#d5202a'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#111'; g.font = font(30, 800); g.fillText(s.limit, 612, 258);
    if (s.nav) { g.fillStyle = s.nav.color; g.font = font(34, 700); g.fillText(s.nav.dist, 512, 258); }
    // üzemanyagszint
    { const f = clamp(s.fuel ?? 1, 0, 1), c = f < 0.12 ? '#ff4b3e' : f < 0.34 ? '#ffd21a' : '#dfe7ea'; g.strokeStyle = c; g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeRect(382, 287, 9, 14); g.beginPath(); g.moveTo(391, 293); g.lineTo(396, 293); g.lineTo(396, 299); g.stroke(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(406, 290, 246, 9); g.fillStyle = c; g.fillRect(406, 290, 246 * f, 9); }
    // visszajelzők
    [['KÉK', s.beacons, '#3f86ff'], ['SZIR', s.siren, '#ff4b3e'], ['FÉNY', s.head, '#49d683'], ['TÖRLŐ', s.wiper > 0, '#ffd21a']].forEach(([l, on, c], i) => { g.fillStyle = on ? c : '#1c2227'; g.beginPath(); g.roundRect(364 + i * 75, 308, 70, 36, 8); g.fill(); g.fillStyle = on ? '#0b0e10' : '#5b666d'; g.font = font(23, 800); g.fillText(l, 399 + i * 75, 327); });
    this.dashTex.needsUpdate = true;
  }

  _wheel() {
    const piv = new THREE.Group(); piv.position.set(0.43, 1.172, 1.37); piv.rotation.x = 0.42; this.g.add(piv); const sw = (this.steer = new THREE.Group()); piv.add(sw); this.piv = piv; this.wm = new THREE.Matrix4(); // a kormány mátrixa a fülkéhez képest
    const P = new Parts(), R = 0.196;
    // lapított aljú karima
    const ringAt = (a, k = 1) => { const r = R * k, x = Math.cos(a) * r, y = Math.sin(a) * r, f = -0.152 * k; return [x * (1 + 0.05 * smoothstep(-0.05, -0.16, y)), y < f + 0.03 ? f + 0.03 - (f + 0.03 - y) * 0.32 : y]; };
    const RW = { ...LEATHER, c: 0x2f2f30 }, rimg = (r0, k) => { const pts = []; for (let i = 0; i < 72; i++) { const [x, y] = ringAt((i / 72) * 2 * PI, k); pts.push(V(x, y, 0)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 144, r0, 14, true); };
    { const t = rimg(0.0172, 1), q = t.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), a = Math.atan2(y, x), [cx, cy] = ringAt(a), k = 1 + 0.16 * Math.exp(-Math.pow((a > 0 ? Math.min(Math.abs(a - 0.45), Math.abs(a - PI + 0.45)) : 9) * 3.2, 2)); q.setXY(i, cx + (x - cx) * k, cy + (y - cy) * k); } t.computeVertexNormals(); P.add(t, RW); }
    for (let i = 0; i < 118; i++) { const a = (i / 118) * 2 * PI, [x, y] = ringAt(a, 0.914), [u, v] = ringAt(a + 0.032, 0.914); P.beam([x, y, -0.003], [u, v, 0.003], 0.0017, 0.0017, 0.0006, STITCH, [0, 0, 1]); } // keresztöltés a karima belső oldalán
    // pajzs alakú légzsákfedél, széles oldalküllők, kettős alsó küllő
    const PAD = { ...SOFT, c: 0x424448, g: 0.22 }, s = new THREE.Shape(); s.moveTo(-0.082, 0.058); s.quadraticCurveTo(0, 0.078, 0.082, 0.058); s.bezierCurveTo(0.095, 0.03, 0.09, -0.01, 0.07, -0.045); s.quadraticCurveTo(0.055, -0.072, 0.034, -0.078); s.lineTo(-0.034, -0.078); s.quadraticCurveTo(-0.055, -0.072, -0.07, -0.045); s.bezierCurveTo(-0.09, -0.01, -0.095, 0.03, -0.082, 0.058);
    P.add(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.014, bevelSegments: 5, curveSegments: 14 }), PAD, { p: [0, 0, -0.012] });
    P.cyl(0.05, 0.06, 0.09, HARD, { p: [0, 0, 0.06], r: [PI / 2, 0] }); P.cyl(0.03, 0.031, 0.004, PIANO, { p: [0, 0.012, -0.0262], r: [PI / 2, 0] }, 32); P.ring(0.03, 0.0026, CHROME, { p: [0, 0.012, -0.0272] }, 40); if (this.look.star) for (let i = 0; i < 3; i++) P.box(0.042, 0.0085, 0.003, 0.0012, CHROME, { p: [0, 0.012, -0.0285], r: [0, 0, (i * PI) / 3 + PI / 2] });
    // küllők: oldalt kezelőgombokkal, lent két szatén ág
    for (const q of [1, -1]) {
      const k = new THREE.Shape(); k.moveTo(0.06, 0.052); k.quadraticCurveTo(0.12, 0.05, 0.188, 0.046); k.lineTo(0.19, -0.012); k.quadraticCurveTo(0.13, -0.012, 0.062, -0.048); const e = new THREE.ExtrudeGeometry(k, { depth: 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 8 }); if (q < 0) e.scale(-1, 1, 1); P.add(e, PAD, { p: [0, 0, 0.0] });
      P.beam([q * 0.031, -0.06, 0.006], [q * 0.05, -0.15, 0.003], 0.026, 0.016, 0.006, SATIN); P.beam([q * 0.092, -0.0205, -0.0055], [q * 0.176, -0.0085, -0.0055], 0.006, 0.004, 0.0015, SATIN);
    }
    P.box(0.1, 0.02, 0.016, 0.007, PAD, { p: [0, -0.136, 0.003] });
    this.wheelMat = cabinMat(this.wm); const w = P.mesh(this.wheelMat); sw.add(w);
    this._panel(0.05, 0.012, 200, 48, new THREE.Matrix4().compose(V(0, -0.036, -0.0268), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI, 0)), V(1, 1, 1)), (g, e, W, H) => { g.fillStyle = '#333436'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b1c1d'; g.font = font(30, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = '4px'; g.fillText('AIRBAG', W / 2, H / 2 + 1); void e; }, this.wm, sw);
    // bajuszkapcsolók és kormányoszlop: nem forognak a kormánnyal
    const Q = new Parts(), F = new THREE.Matrix4().compose(piv.position, piv.quaternion, V(1, 1, 1));
    for (const q of [1, -1]) { Q.beam([q * 0.05, 0.03, 0.07], [q * 0.2, 0.055, 0.055], 0.012, 0.016, 0.005, DARK, [0, 1, 0]); Q.box(0.05, 0.02, 0.024, 0.008, HARD, { p: [q * 0.215, 0.058, 0.054] }); } Q.box(0.13, 0.13, 0.14, 0.03, HARD, { p: [0, -0.01, 0.14] });
    for (const g of Q.list) g.applyMatrix4(F); this.g.add(Q.mesh(cabinMat()));
  }

  /** A szélvédő fekete pontozott kerete, felső árnyékoló sávja és matricái. */
  _glass() {
    const L = 1.3067, w = 1024, h = 752, [c, g] = canvas(w, h), X = (x) => ((x + 0.92) / 1.84) * w, Y = (y) => h - (y / L) * h;
    const path = (m) => { g.beginPath(); g.moveTo(X(-0.89 + m), Y(m)); g.lineTo(X(0.89 - m), Y(m)); g.lineTo(X(0.79 - m), Y(L - m)); g.lineTo(X(-0.79 + m), Y(L - m)); g.closePath(); };
    g.fillStyle = '#060708'; path(0); g.fill(); g.globalCompositeOperation = 'destination-out'; path(0.032); g.fill(); g.globalCompositeOperation = 'source-over';
    const gr = g.createLinearGradient(0, Y(L), 0, Y(L - 0.2)); gr.addColorStop(0, 'rgba(18,40,52,.62)'); gr.addColorStop(1, 'rgba(18,40,52,0)'); g.fillStyle = gr; g.save(); path(0.02); g.clip(); g.fillRect(0, 0, w, h * 0.17); g.restore();
    for (let k = 0; k < 14; k++) { path(0.031 + k * 0.0016); g.strokeStyle = `rgba(6,7,8,${0.62 * Math.pow(1 - k / 14, 1.6)})`; g.lineWidth = 1.6; g.stroke(); } g.fillStyle = '#060708'; // a kerámiakeret puha széle
    g.beginPath(); g.roundRect(X(-0.085), Y(L), X(0.085) - X(-0.085), 118, 14); g.fill(); // esőérzékelő és kamera
    const t = tex(c), m = new THREE.Mesh(new THREE.PlaneGeometry(1.84, L), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(0, L / 2, 0.012); m.renderOrder = 7; this.frit = m;
  }

  _mirrors() {
    const P = new Parts();
    P.box(0.315, 0.09, 0.03, 0.014, DARK, { p: [0.02, 1.992, 1.462], r: [0.1, 0] }); P.cyl(0.011, 0.011, 0.1, DARK, { p: [0.015, 2.062, 1.505], r: [0.7, 0] }, 12); P.box(0.11, 0.05, 0.09, 0.02, DARK, { p: [0, 2.14, 1.58], r: [-0.6, 0] });
    for (const s of [1, -1]) { const F = () => frame(...MIR[s > 0 ? 'left' : 'right'], s * -0.36, 0); P.box(0.235, 0.42, 0.075, 0.034, RUB, { f: F() }); P.box(0.212, 0.395, 0.01, 0.005, PIANO, { p: [0, 0, 0.034], f: F() }); P.beam([s * 0.97, 1.42, 1.98], [s * 1.12, 1.45, 1.98], 0.05, 0.06, 0.018, RUB, [0, 1, 0]); P.beam([s * 0.93, 1.38, 1.84], [s * 0.93, 1.38, 2.12], 0.03, 0.12, 0.012, RUB, [1, 0, 0]); }
    this.g.add(P.mesh(cabinMat()));
    this.mirrorMats = {}; const mir = (k, w, h, f) => { const u0 = 1, u1 = 0, v0 = 0, v1 = 1, mm = (this.mirrorMats[k] = new THREE.MeshBasicMaterial({ color: 0x55606a })); // a kép vízszintesen tükrözve kerül a lapra
      const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i))); const m = new THREE.Mesh(p, mm); m.applyMatrix4(f); m.frustumCulled = false; this.g.add(m); };
    const off = (f, z) => f.multiply(new THREE.Matrix4().makeTranslation(0, 0, z));
    mir('mid', 0.292, 0.07, off(new THREE.Matrix4().compose(V(0.02, 1.992, 1.462), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, PI, 0, 'YXZ')), V(1, 1, 1)), 0.0165));
    mir('left', 0.196, 0.378, off(frame(...MIR.left, -0.36, 0), 0.0405)); mir('right', 0.196, 0.378, off(frame(...MIR.right, 0.36, 0), 0.0405));
  }

  /** Alacsony grafikánál egyszerűbb fényszámítás. */
  simple(on) { for (const m of MATS) if (!!m.defines.SIMPLE !== on) { if (on) m.defines.SIMPLE = 1; else delete m.defines.SIMPLE; m.needsUpdate = true; } }

  /** Fények és mozgó részek. s: {steer, w: időjárás, tunnel, flash, night, lamp} */
  update(dt, s) {
    const c = s.w.cur, t = (this.tun = damp(this.tun ?? 0, s.tunnel ? 1 : 0, 6, dt)), n = s.w.night; this.steer.rotation.z = -s.steer * 7;
    this.steer.updateMatrix(); this.piv.updateMatrix(); this.wm.multiplyMatrices(this.piv.matrix, this.steer.matrix);
    this.body.getWorldQuaternion(this._q).invert(); SH.uSun.value.copy(s.w.sunDir).applyQuaternion(this._q);
    SH.uSunC.value.copy(c.sun).multiplyScalar((c.si / PI) * 1.5 * (1 - t));
    const k = lerp(1.75, 2.1, n) * (1 - 0.8 * t), sk = SH.uSky.value.copy(c.hor).lerp(c.hs, 0.4), l0 = sk.r * 0.3 + sk.g * 0.55 + sk.b * 0.15; sk.lerp(this._c.setRGB(l0, l0, l0), 0.55).multiplyScalar(k); SH.uGnd.value.copy(c.hg).multiplyScalar(0.55 * k);
    if (t > 0.01) { const l = 0.16 * t; SH.uSky.value.r += l; SH.uSky.value.g += l * 0.85; SH.uSky.value.b += l * 0.6; }
    const lamp = s.lamp * n; SH.uSky.value.r += lamp * 0.2; SH.uSky.value.g += lamp * 0.13; SH.uSky.value.b += lamp * 0.06; // elsuhanó utcai lámpák
    const f = s.flash * lerp(0.1, 0.16, n); SH.uSky.value.r += f * 0.15; SH.uSky.value.g += f * 0.4; SH.uSky.value.b += f * 1.6;
    const g = lerp(0.12, 1, Math.max(n, t)); SH.uGlow.value = lerp(0.35, 0.85, Math.max(n, t)); SH.uGlowC.value.setRGB(0.32 * g, 0.42 * g, 0.55 * g);
    const b = lerp(1, 0.72, n); this.dashMat.color.setScalar(b); if (this.navMat.map) this.navMat.color.setScalar(b);
  }
  /** A szirénapanel gombjainak fénye: csak változáskor rajzol. */
  buttons(s) { const k = [s.beacons, s.siren, s.head, s.wiper > 0, s.horn, s.tone].join(); if (k !== this.st) { this.st = k; this.drawSiren(s); } }
}
