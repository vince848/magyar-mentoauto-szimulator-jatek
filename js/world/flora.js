// Növényzet: valódi levél- és kéregfényképekből épített fák, bokrok, fűcsomók.
// Közel részletes, ágas fa látszik, távolabb ugyanannak a fának a képe; a kettő között fokozatos az átmenet.
import * as THREE from 'three';
import { U } from './materials.js';
import { rng, clamp, hash2 } from '../core/utils.js';
import { GRID, SPECIES, growTree } from './treegen.js';
import { ORIGIN, localInstances, toOrigin } from './origin.js';

const ATLAS = 2048; // 4×4 mező, mezőnként 512 képpont
// a mintaatlasz mezői: 0–6 lomb (hárs, platán, kőris, nyír, bokor, fenyő, tuja), 7–10 kéreg, 12–15 fűcsomók (gyep, magas fű, lóhere, virágos)
export const CELL = { bark: 7, grass: 12 };
export const DROP = 0.3; // ennyivel a talaj alatt kezdődik a kép

// ───────── minták ─────────
async function picture(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close(); return { c, g };
}
/** Tartalék: rajzolt lomb, ha a képek nem érhetők el. */
function sketch(far) {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(9), W = ATLAS / GRID;
  for (let k = 0; k < 16; k++) { const x = (k % GRID) * W, y = Math.floor(k / GRID) * W; if (!far && k > 6 && k < 11) { g.fillStyle = k === 9 ? '#c9c8c2' : '#6b5642'; g.fillRect(x, y, W, W); continue; } for (let i = 0; i < 420; i++) { const t = r(), px = x + W / 2 + (r() - 0.5) * W * 0.7, py = y + W * (0.12 + 0.8 * t); g.fillStyle = `hsl(${95 + r() * 20},45%,${24 + r() * 18}%)`; g.beginPath(); g.ellipse(px, py, 15, 9, r() * 3, 0, 7); g.fill(); } }
  return g.getImageData(0, 0, ATLAS, ATLAS).data;
}
/** A képek betöltése. noveny.jpg és fakep.jpg: felső felük a szín, alsó felük az átlátszóság; -n: a felületi irányok; talaj.jpg jobb fele a föld. */
export async function loadFlora(base = 'img/') {
  const tex = (t, ani, srgb, wrap) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = ani; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const atlas = async (name, far) => { let data; try { const { g } = await picture(base + name), b = g.getImageData(0, ATLAS, ATLAS, ATLAS).data; data = g.getImageData(0, 0, ATLAS, ATLAS).data; for (let i = 0; i < data.length; i += 4) data[i + 3] = clamp((b[i] - 10) * 1.09, 0, 255); } catch { data = sketch(far); } return tex(new THREE.DataTexture(new Uint8Array(data.buffer), ATLAS, ATLAS, THREE.RGBAFormat), 4, true); };
  const flat = (col, noise) => { const c = document.createElement('canvas'), S = (c.width = c.height = noise ? 256 : 4), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, S, S); if (noise) { const r = rng(4); for (let i = 0; i < 9000; i++) { const v = 90 + r() * 80; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * S, r() * S, 2, 3); } } return c; };
  const plain = async (name, col, ani, wrap, noise) => { let c; try { c = (await picture(base + name)).c; } catch { c = flat(col, noise); } const t = tex(new THREE.CanvasTexture(c), ani, false, wrap); t.flipY = wrap; return t; };
  const dirt = async () => { let c; try { const p = await picture(base + 'talaj.jpg'), h = p.c.height; c = document.createElement('canvas'); c.width = c.height = h; c.getContext('2d').drawImage(p.c, p.c.width - h, 0, h, h, 0, 0, h, h); } catch { c = flat('#808080', true); } return tex(new THREE.CanvasTexture(c), 8, false, true); };
  const [f, fn, t, tn, g, gn, d] = await Promise.all([atlas('noveny.jpg'), plain('noveny-n.jpg', '#8080ff', 4, false), atlas('fakep.jpg', true), plain('fakep-n.jpg', '#8080ff', 2, false), plain('gyep.jpg', '#59653b', 8, true, true), plain('gyep-n.jpg', '#8080ff', 4, true), dirt()]);
  U.uFlora = { value: f }; U.uFloraN = { value: fn }; U.uTree = { value: t }; U.uTreeN = { value: tn }; U.uGrass = { value: g }; U.uGrassN = { value: gn }; U.uDirt = { value: d };
}

// ───────── árnyalók ─────────
const UNI = { uEye: { value: new THREE.Vector3() }, uR: { value: 70 }, uGR: { value: 30 } };
const FADE = 'if (uFade>0.) { vec2 fo = cB.xz, fd = uFB-uFA; float ft = clamp(dot(fo-uFA,fd)/max(dot(fd,fd),.01),-.1,.9); shr = smoothstep(1.8,4.4,length(fo-uFA-fd*ft)); }\n';
const V_PARS = 'uniform float uFade, uR, uGR, uTime; uniform vec2 uFA, uFB; uniform vec3 uEye; varying vec2 vQ; varying float vF; varying vec3 vWN; varying vec3 vTint;\n';
const F_PARS = `uniform sampler2D FT, FN; uniform float uSnow, uWet, uNight, uCity; varying vec2 vQ; varying float vF; varying vec3 vWN; varying vec3 vTint;
// Télen a lombos fák kopaszok: közel a levelek helyén gallyak látszanak, távol áttetsző ágkorona; a fenyő, a tuja és a bokor marad.
float twig(vec2 p) { float s = p.x<.5 ? 0. : .5, x = p.x-.5+.05*sin(p.y*8.+vTint.r*40.), a = abs(x), d = a-.012*(1.2-p.y); d = min(d, max(abs(fract(p.y*4.5-a*4.+s)-.5)/6.-.005*(1.2-a), a-.5*(1.05-p.y))); d = min(d, max(abs(fract(p.y*11.+a*9.+s)-.5)/15.-.003, a-.44*(1.05-p.y))); return clamp(.5-d/max(fwidth(p.x)+fwidth(p.y),.002),0.,1.); }
float bare(inout vec4 fl) {
  if (uSnow<.3) return 0.; vec2 c = floor(vQ*4.), p = fract(vQ*4.); float k = c.x+c.y*4.; p.y = 1.-p.y;
  #ifdef FAR
  k = mod(k,8.); if (k==1. || k==5. || k==7.) return 0.; float m = smoothstep(.2,.36,p.y), l = dot(fl.rgb,vec3(.3,.6,.1)); fl.rgb = mix(fl.rgb, vec3(.2,.18,.165)+l*.45, m); return m;
  #else
  if (k<3.5) { fl.a = twig(p); fl.rgb = vec3(.3,.26,.23); return 1.; } return 0.;
  #endif
}
// távolról se ritkuljon ki a lomb: a kicsinyített mintán erősebb a fedés
float dense(float a) { vec2 q = vQ*2048., x = dFdx(q), y = dFdy(q); return a*(1.+clamp(.5*log2(max(dot(x,x),dot(y,y)))+BIAS,0.,5.)*GAIN); }
`;
// az élével felénk álló lapok eltűnnek, mert csíkká nyúlt mintát mutatnának
const ALPHA = 'vec4 fl = texture2D(FT, vQ, BIAS); fl.a = dense(fl.a);\n#ifdef EDGE\n if (vQ.y<.5 || vQ.y>.75) { vec3 en = cross(dFdx(vViewPosition),dFdy(vViewPosition)); fl.a *= smoothstep(EDGE,abs(dot(en,normalize(vViewPosition)))/max(length(en),1e-9)); }\n#endif\n float br = bare(fl), al = min(fl.a,1.)-(1.-vF)*1.02; al = clamp((al-.5)/max(fwidth(al),.002)+.5,0.,1.);\n#ifdef FAR\n if (br>0.) al *= mix(1.,clamp(.2+fl.r*.9,.22,.62),br);\n#endif\n';
const LOOK = 'fl.rgb *= vTint; fl.rgb = mix(vec3(dot(fl.rgb,vec3(.3,.6,.1))), fl.rgb, .9)*vec3(1.03,.97,1.); fl.rgb = mix(fl.rgb, vec3(.86,.9,.95), uSnow*smoothstep(-.1,.7,vWN.y)*mix(.8,.34,br)); fl.rgb *= mix(1.,.72,uWet);\n';
// a lomb áteresztő: a nap felőli és az ellenfényes oldal is világos marad
// éjjel a közvilágítás alulról, melegen világítja meg a lombot
const SOFT = 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.78,.5)*uNight*mix(.05,.42,uCity)*(.75-.35*vWN.y);\n#if NUM_DIR_LIGHTS > 0\n { vec3 sd = directionalLights[0].direction; float th = pow(max(dot(normalize(vViewPosition),-sd),0.),3.)*.16+max(dot(normal,-sd),0.)*.1; totalEmissiveRadiance += diffuseColor.rgb*vec3(1.1,1.15,.55)*directionalLights[0].color*th*LEAF; normal = normalize(normal+sd*.22); }\n#endif\n';
// közel: a levelek saját iránya a korona ívével keverve; távol: a fa képéhez tartozó irányok
const N_NEAR = `normal = normalize(vNormal);
 { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 t0 = dFdx(vQ), t1 = dFdy(vQ); vec3 fn = cross(q0,q1); float fl2 = dot(fn,fn); if (fl2>0.) { fn *= inversesqrt(fl2); vec3 a1 = cross(q1,fn), a0 = cross(fn,q0), T = a1*t0.x+a0*t1.x, B = a1*t0.y+a0*t1.y; float m = max(dot(T,T),dot(B,B)); if (m>0.) { m = inversesqrt(m); vec3 tn = texture2D(FN, vQ).xyz*2.-1.; vec3 ln = normalize(T*m*tn.x-B*m*tn.y+fn*tn.z); normal = normalize(mix(normal, ln, .5)); } } }
`;
const N_FAR = '{ vec3 tn = texture2D(FN, vQ).xyz*2.-1.; normal = normalize((viewMatrix*vec4(vRg*tn.x+vec3(0.,tn.y,0.)+vFw*tn.z,0.)).xyz); }\n';

function shader(mat, key, vertex, fragment, { bias = 0, gain = 0.2, far = false, leaf = 1, edge = null } = {}) {
  const f1 = (v) => v.toFixed(3), D = `#define BIAS ${f1(bias)}\n#define GAIN ${f1(gain)}\n#define LEAF ${f1(leaf)}\n#define FT ${far ? 'uTree' : 'uFlora'}\n${edge ? `#define EDGE ${edge}\n` : ''}#define FN ${far ? 'uTreeN' : 'uFloraN'}\n${far ? '#define FAR\n' : ''}`;
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, UNI); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + D + F_PARS); vertex(s); fragment(s); };
  mat.customProgramCacheKey = () => 'flora-' + key; return mat;
}
const put = (s, stage, at, text) => { const k = `#include <${at}>`; s[stage] = s[stage].replace(k, k + '\n' + text); };
const swap = (s, stage, at, text) => { s[stage] = s[stage].replace(`#include <${at}>`, text); };
// a lombon belüli árnyékfoltok enyhítve: különben apró, vibráló pettyek lennének
const SHADE = THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\( directionalShadowMap.*\)) : 1\.0;/, '? mix(.45, 1., $1) : 1.0;');
const leafFrag = (nr) => (s) => { swap(s, 'fragmentShader', 'lights_fragment_begin', SHADE); swap(s, 'fragmentShader', 'color_fragment', ALPHA + 'if (al<.03) discard;\n' + LOOK + 'diffuseColor = vec4(fl.rgb, al);\n'); put(s, 'fragmentShader', 'normal_fragment_begin', nr + SOFT); };
const depthFrag = (s) => put(s, 'fragmentShader', 'map_fragment', 'if (vF<.02) discard; vec4 fd = texture2D(FT, vQ); fd.a = dense(fd.a); float bd = bare(fd);\n#ifdef FAR\n if (bd>.5 && fract(dot(floor(gl_FragCoord.xy),vec2(.5,.25)))>.45) discard;\n#endif\n diffuseColor.a = fd.a;\n');

/** Részletes fa: összehúzódik, ha a kamera és a kocsi közé esne; a koronája alig láthatóan ring. */
const nearVert = (depth) => (s) => {
  if (!depth) swap(s, 'vertexShader', 'color_vertex', 'vTint = color*instanceColor;');
  put(s, 'vertexShader', 'begin_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float shr = 1.; ${depth ? 'vTint = vec3(1.); vWN = vec3(0.,1.,0.);' : FADE + 'vWN = normalize(mat3(instanceMatrix)*normal);'}
    float hq = max(transformed.y-1.5,0.); transformed.xz += vec2(sin(uTime*1.1+cB.x*.7),cos(uTime*.9+cB.z*.6))*hq*hq*.0016; transformed *= shr; float tS = length(instanceMatrix[0].xyz), tr = length(position.xz); transformed.xz *= mix(1./max(1.,pow(tS,.75)), 1., smoothstep(.45,1.3,tr)); vQ = uv; vF = 1.-smoothstep(uR,uR+8.,distance(cB.xz,uEye.xz));`);
};
/** Távoli fa: a kamera felé forduló kép; a faj sorszáma a mátrix kihasználatlan elemében utazik. */
const farVert = (depth) => (s) => {
  if (!depth) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRg, vFw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRg, vFw;'); }
  if (!depth) swap(s, 'vertexShader', 'color_vertex', 'vTint = instanceColor;');
  swap(s, 'vertexShader', 'project_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz, fw = isOrthographic ? vec3(viewMatrix[0][2],0.,viewMatrix[2][2]) : vec3(cameraPosition.x-cB.x,0.,cameraPosition.z-cB.z); fw = normalize(fw+vec3(1e-5,0.,0.)); vec3 rg = vec3(fw.z,0.,-fw.x);
    vF = smoothstep(uR-9.,uR-2.,distance(cB.xz,uEye.xz)); float on = step(.001,vF), k = floor(instanceMatrix[2][0]+.5); vec2 q = vec2(position.x, position.y);
    vec4 mvPosition = modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); mvPosition.xyz += mat3(viewMatrix)*(rg*q.x*instanceMatrix[0][0]+vec3(0.,q.y*instanceMatrix[1][1],0.))*on; gl_Position = projectionMatrix*mvPosition;
    vQ = (vec2(mod(k,4.),floor(k/4.))+vec2(clamp(q.x+.5,.01,.99),clamp(1.-q.y,.01,.99)))/4.; ${depth ? 'vWN = vec3(0.); vTint = vec3(1.);' : 'vRg = rg*sign(instanceMatrix[0][0]); vFw = fw; vWN = vec3(1.,q.y*1.6-.7,0.); vNormal = normalize(mat3(viewMatrix)*(fw+vec3(0.,.4,0.)));'}`);
};
const grassVert = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;');
  swap(s, 'vertexShader', 'color_vertex', 'vTint = instanceColor*mix(.8,1.1,uv.y);');
  put(s, 'vertexShader', 'begin_vertex', `vec3 cB = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float gd = distance(cB.xz,uEye.xz), gk = 1.-smoothstep(uGR*.6,uGR,gd); transformed.y *= gk; transformed.xz += vec2(sin(uTime*1.7+cB.x*.9),cos(uTime*1.4+cB.z*.8))*position.y*position.y*.12;
    vWN = vec3(0.,1.,0.); float gc = floor(aCell), gw = gc<.5 ? .5 : 1.; vQ = (vec2(gc,3.)+vec2(clamp(uv.x*gw+fract(aCell)*(1.-gw),.01,.99),clamp(1.-uv.y,.01,.985)))/4.; vF = step(.02,gk);`);
  put(s, 'vertexShader', 'normal_vertex', 'vNormal = normalize(mat3(viewMatrix)*vec3(0.,1.,0.));');
};

export class Flora {
  constructor(world, scene) {
    this.world = world; this.scene = scene; const L = (o) => new THREE.MeshLambertMaterial({ alphaToCoverage: true, side: THREE.DoubleSide, ...o }), D = () => new THREE.MeshDepthMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
    const NO = { bias: 0.25, gain: 0.2 }, FO = { bias: -0.2, gain: 0.12, far: true };
    this.nearMat = shader(L({ vertexColors: true }), 'near', nearVert(false), leafFrag(N_NEAR), { ...NO, edge: '.06,.3' }); this.nearDepth = shader(D(), 'near-d', nearVert(true), depthFrag, NO);
    this.farMat = shader(L(), 'far', farVert(false), leafFrag(N_FAR), FO); this.farDepth = shader(D(), 'far-d', farVert(true), depthFrag, FO);
    this.grassMat = shader(L(), 'grass', grassVert, leafFrag(N_NEAR), { bias: 0.1, gain: 0.22, leaf: 0.5, edge: '.12,.5' });
    const q = (this.quad = new THREE.BufferGeometry()); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.near = SPECIES.map((_, k) => { const m = localInstances(new THREE.InstancedMesh(growTree(k), this.nearMat, 420)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = this.nearDepth; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
    this._grass(); this.o = new THREE.Object3D(); this.col = new THREE.Color(); this.at = null; this.set(70, 30);
  }
  /** Hatótávok: részletes fák és fű. */
  set(trees, grass) { UNI.uR.value = trees; UNI.uGR.value = Math.max(1, grass); this.grassOn = grass > 0; this.at = null; if (this.gm) this.gm.visible = this.grassOn; }
  static tint(a, out) { const v = 0.84 + ((a.r * 7) % 1) * 0.34; return out.setRGB(v * (0.92 + ((a.r * 3) % 1) * 0.26), v, v * (0.82 + ((a.r * 11) % 1) * 0.2)); }
  /** Egy csempe fáinak képei egyetlen rajzolásban. */
  tile(t, list) {
    const im = new THREE.InstancedMesh(this.quad, this.farMat, list.length), e = new THREE.Matrix4(), a = e.elements; let lo = 1e9, hi = -1e9;
    list.forEach((w, i) => { const S = SPECIES[w.k].size * w.s; a[0] = S * (w.r % 0.02 > 0.01 ? 1 : -1); a[5] = S * w.hk; a[8] = w.k + (w.r % 0.05 > 0.025 ? 8 : 0); a[10] = 1; a[12] = w.x - t.cx; a[13] = w.y - DROP * w.s; a[14] = w.z - t.cz; im.setMatrixAt(i, e); im.setColorAt(i, Flora.tint(w, this.col)); lo = Math.min(lo, w.y); hi = Math.max(hi, w.y + S * 1.2); });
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
    // cellánként egy vizsgálat, de több csomó: így összefüggő gyep lesz belőlük
    this.G = 56; this.step = 1.2; this.K = 5; const n = this.G * this.G, N = 11000, m = (this.gm = localInstances(new THREE.InstancedMesh(g, this.grassMat, N))); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.gCell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCell', this.gCell); m.frustumCulled = false; m.count = 0; m.castShadow = false; m.receiveShadow = true; this.scene.add(m);
    this.cells = Array.from({ length: n }, () => ({ i: NaN, j: NaN, on: false, y: 0, c: [1, 1, 1], m: new Float32Array(this.K * 16), t: new Float32Array(this.K) })); this.gAt = null;
  }
  /** Egy cella csomói: helyük, dőlésük és fajtájuk a cella sorszámából adódik, ezért visszatérve ugyanaz a rét fogad. */
  _tufts(c, i, j, x, z) {
    const geo = this.world.geo, st = this.step, o = this.o, low = c.h < 0.24; c.x = x; c.z = z;
    for (let k = 0; k < this.K; k++) {
      const a = hash2(i * 5 + k, j * 7 - k * 3), b = hash2(j * 5 - k * 2, i * 11 + k), e = hash2(i + k * 17, j - k * 13), px = x + (((k % 2) + a) / 2 - 0.5) * st, pz = z + (((k * 2) % 5) / 5 + b / 5 - 0.5) * st;
      // nyírt gyepen főleg fű és kevés here, máshol magasabb, kalászos csomók és néha virág
      const t = low ? (e < 0.9 ? 0 : e < 0.994 ? 2 : 3) : e < 0.6 ? 0 : e < 0.86 ? 1 : e < 0.985 ? 2 : 3, s = 0.8 + a * 0.5, h = c.h * s * [1.75, 1.4, 1.35, 1.6][t], w = Math.min(c.w, 0.42 + c.h) * (0.9 + b * 0.5);
      o.position.set(px, geo.heightAt(px, pz), pz); o.rotation.set(0, b * 6.28, 0); o.scale.set(w, h, w); o.updateMatrix(); c.m.set(o.matrix.elements, k * 16); c.t[k] = t + b * 0.99; // a tört rész a kép kivágását tolja el
    }
  }
  _grassUpdate(x, z) {
    const G = this.G, st = this.step, ci = Math.round(x / st), cj = Math.round(z / st), p = this.gAt; if (p && p[0] === ci && p[1] === cj && p[2] === ORIGIN.x && p[3] === ORIGIN.z && p[4] === this.world.rev && !this.gTodo) return; if (p && p[4] !== this.world.rev) for (const c of this.cells) if (!c.on) c.i = NaN; this.gAt = [ci, cj, ORIGIN.x, ORIGIN.z, this.world.rev];
    const H = G / 2, m = this.gm, M = m.instanceMatrix.array, C = m.instanceColor.array, T = this.gCell.array, R2 = (UNI.uGR.value + 1.5) ** 2; let n = 0, budget = 900; this.gTodo = false; toOrigin(m);
    for (let b = -H; b < H; b++) for (let a = -H; a < H; a++) {
      const i = ci + a, j = cj + b, c = this.cells[(((j % G) + G) % G) * G + (((i % G) + G) % G)];
      if (c.i !== i || c.j !== j) { if (budget-- <= 0) { this.gTodo = true; continue; } c.i = i; c.j = j; c.x = (i + hash2(i, j) - 0.5) * st; c.z = (j + hash2(j, i * 3) - 0.5) * st; c.on = this.world.grassAt(c.x, c.z, c); if (c.on) this._tufts(c, i, j, c.x, c.z); }
      if (!c.on || n + this.K > this.gCell.count) continue; const dx = c.x - x, dz = c.z - z, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
      const kn = d2 > R2 * 0.4 ? 3 : this.K; M.set(kn === this.K ? c.m : c.m.subarray(0, kn * 16), n * 16);
      for (let k = 0; k < kn; k++, n++) { M[n * 16 + 12] -= ORIGIN.x; M[n * 16 + 14] -= ORIGIN.z; T[n] = c.t[k]; const v = c.t[k] >= 3 ? 0.35 : 1; for (let q = 0; q < 3; q++) C[n * 3 + q] = 1 + (c.c[q] - 1) * v; }
    }
    m.count = n; m.visible = n > 0; this.gCell.needsUpdate = m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.updateMatrixWorld();
  }
}
