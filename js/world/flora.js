// Növényzet: valódi levél- és kéregfényképekből épített fák, bokrok, fűcsomók.
// Közel részletes, ágas fa látszik, távolabb ugyanannak a fának a képe; a kettő között fokozatos az átmenet.
import * as THREE from 'three';
import { U } from './materials.js';
import { rng, clamp, hash2 } from '../core/utils.js';
import { GRID, SPECIES, growTree } from './treegen.js';
import { ORIGIN, localInstances, toOrigin } from './origin.js';

const ATLAS = 2048; // 4×4 mező, mezőnként 512 képpont
export const CELL = { round: 0, ash: 1, aspen: 2, pine: 3, barkOak: 4, barkPine: 5, barkBirch: 6, grass: 7, tree: 8 };
export const DROP = 0.3; // ennyivel a talaj alatt kezdődik a kép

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
  for (let k = 0; k < 16; k++) { const x = (k % GRID) * W, y = Math.floor(k / GRID) * W; if (k > 3 && k < 7) { g.fillStyle = k === 6 ? '#c9c8c2' : '#6b5642'; g.fillRect(x, y, W, W); continue; } for (let i = 0; i < 420; i++) { const t = r(), px = x + W / 2 + (r() - 0.5) * W * 0.7, py = y + W * (0.12 + 0.8 * t); g.fillStyle = `hsl(${95 + r() * 20},45%,${24 + r() * 18}%)`; g.beginPath(); g.ellipse(px, py, 15, 9, r() * 3, 0, 7); g.fill(); } }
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
const F_PARS = `uniform sampler2D uFlora; uniform float uSnow, uWet, uNight, uCity; varying vec2 vQ; varying float vF; varying vec3 vWN; varying vec3 vTint;
// Télen a lombos fák kopaszok: közel a levélcsomók helyén gallyak látszanak, távol áttetsző ágkorona; a fenyő, a tuja és a bokor marad.
float twig(vec2 p) { float s = p.x<.5 ? 0. : .5, x = p.x-.5+.05*sin(p.y*8.+vTint.r*40.), a = abs(x), d = a-.02*(1.2-p.y); d = min(d, max(abs(fract(p.y*4.5-a*4.+s)-.5)/6.-.008*(1.2-a), a-.5*(1.05-p.y))); d = min(d, max(abs(fract(p.y*11.+a*9.+s)-.5)/15.-.0045, a-.44*(1.05-p.y))); return clamp(.5-d/max(fwidth(p.x)+fwidth(p.y),.002),0.,1.); }
float bare(inout vec4 fl) {
  if (uSnow<.3) return 0.; vec2 c = floor(vQ*4.), p = fract(vQ*4.); float k = c.x+c.y*4.; p.y = 1.-p.y;
  if (k<2.5) { fl.a = twig(p); fl.rgb = vec3(.3,.26,.23); return 1.; }
  if (k<7.5 || k==9. || k==13. || k==15.) return 0.;
  float m = smoothstep(.2,.36,p.y), l = dot(fl.rgb,vec3(.3,.6,.1)); fl.rgb = mix(fl.rgb, vec3(.2,.18,.165)+l*.45, m); return m;
}
`;
// a kissé elmosott minta nyugodtabb képet ad menet közben, mint a tűéles
const ALPHA = 'vec4 fl = texture2D(uFlora, vQ, BIAS); float br = bare(fl), al = fl.a-(1.-vF)*1.02; al = clamp((al-.5)/max(fwidth(al),.002)+.5,0.,1.); if (br>0. && vQ.y>=.5) al *= mix(1.,clamp(.2+fl.r*.9,.22,.62),br);\n';
const LOOK = 'fl.rgb *= vTint; fl.rgb = mix(vec3(dot(fl.rgb,vec3(.3,.6,.1))), fl.rgb, .68)*vec3(1.02,.94,1.); fl.rgb = mix(fl.rgb, vec3(.86,.9,.95), uSnow*smoothstep(-.1,.7,vWN.y)*mix(.8,.34,br)); fl.rgb *= mix(1.,.72,uWet);\n';
// a lomb áteresztő: a nap felőli és az ellenfényes oldal is világos marad
// éjjel a közvilágítás alulról, melegen világítja meg a lombot
const SOFT = 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.78,.5)*uNight*mix(.05,.42,uCity)*(.75-.35*vWN.y);\n#if NUM_DIR_LIGHTS > 0\n normal = normalize(normal+directionalLights[0].direction*.3); totalEmissiveRadiance += diffuseColor.rgb*directionalLights[0].color*pow(max(dot(normalize(vViewPosition),-directionalLights[0].direction),0.),3.)*.12;\n#endif\n';

function shader(mat, key, vertex, fragment) {
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, UNI); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F_PARS); vertex(s); fragment(s); };
  mat.customProgramCacheKey = () => 'flora-' + key; return mat;
}
const put = (s, stage, at, text) => { const k = `#include <${at}>`; s[stage] = s[stage].replace(k, k + '\n' + text); };
const swap = (s, stage, at, text) => { s[stage] = s[stage].replace(`#include <${at}>`, text); };
// a lombon belüli árnyékfoltok enyhítve: különben apró, vibráló pettyek lennének
const SHADE = THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\( directionalShadowMap.*\)) : 1\.0;/, '? mix(.45, 1., $1) : 1.0;');
const leafFrag = (bias) => (s) => { swap(s, 'fragmentShader', 'lights_fragment_begin', SHADE); swap(s, 'fragmentShader', 'color_fragment', ALPHA.replace('BIAS', bias) + 'if (al<.03) discard;\n' + LOOK + 'diffuseColor = vec4(fl.rgb, al);\n'); put(s, 'fragmentShader', 'normal_fragment_begin', 'normal = normalize(vNormal);\n' + SOFT); };
const depthFrag = (s) => put(s, 'fragmentShader', 'map_fragment', 'vec4 fd = texture2D(uFlora, vQ); float bd = bare(fd); if (vF<.02) discard; if (bd>.5 && vQ.y>=.5 && fract(dot(floor(gl_FragCoord.xy),vec2(.5,.25)))>.45) discard; diffuseColor.a = fd.a;\n');

/** Részletes fa: összehúzódik, ha a kamera és a kocsi közé esne; a koronája alig láthatóan ring. */
const nearVert = (depth) => (s) => {
  if (!depth) swap(s, 'vertexShader', 'color_vertex', 'vTint = color*instanceColor;');
  put(s, 'vertexShader', 'begin_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float shr = 1.; ${depth ? 'vTint = vec3(1.); vWN = vec3(0.,1.,0.);' : FADE + 'vWN = normalize(mat3(instanceMatrix)*normal);'}
    float hq = max(transformed.y-1.5,0.); transformed.xz += vec2(sin(uTime*1.1+cB.x*.7),cos(uTime*.9+cB.z*.6))*hq*hq*.0016; transformed *= shr; float tS = length(instanceMatrix[0].xyz), tr = length(position.xz); transformed.xz *= mix(1./max(1.,pow(tS,.75)), 1., smoothstep(.45,1.3,tr)); vQ = uv; vF = 1.-smoothstep(uR,uR+8.,distance(cB.xz,uEye.xz));`);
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
    if (this.grassOn && U.uSnow.value < 0.5) this._grassUpdate(x, z); else if (this.gm) { this.gm.visible = false; this.gAt = null; } // a füvet betakarja a hó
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
