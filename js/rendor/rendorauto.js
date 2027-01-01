// A rendőrautó: fehér kombi a magyar rendőrség valódi festésével (ferde kék mező az ajtókon, elöl sárga, hátul piros csíkok), LED-es fényhíddal.
// A karosszériát a forgalom közös rajzolója adja, így az erősítés kocsijai is ugyanígy néznek ki.
import * as THREE from 'three';
import { Ambulance, EYE } from '../vehicles/ambulance.js';
import { MIR } from '../vehicles/cockpit.js';
import { Geo, K } from '../vehicles/cars.js';
import { carMaterial } from '../vehicles/fleet.js';
import { M, U } from '../world/materials.js';
import { lerp } from '../core/utils.js';

const BLUE = '#0c63b4', GOLD = '#d9a520', RED = '#b3202c', FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';
/** Személyautó menettulajdonságai (1,5 t, kb. 190 LE): 0–100 km/h nagyjából 8 mp, végsebesség 160 km/h körül. */
export const CAR = { halfL: 2.39, halfW: 0.92, wheelbase: 2.87, reverse: 6, circles: [1.5, 0, -1.5], cr: 0.93, ax: 1.43, tr: 0.77, rail: 2.1, side: 1.0, acc: 4.7, pw: 92, late: 1, drag: 0.0011, brake: 10.2, lat: 1.5, turn: 9.3, lean: 0.8, up: [0, 9, 16, 24, 33, 99], top: [0, 11, 19, 28, 38, 50] };

/** A villogó kettős villanása: [bal, jobb] a játékidőből; ugyanezt számolja az árnyaló is. */
export const flashAt = (time) => { const f = (t) => { t = ((t % 0.72) + 0.72) % 0.72; return t < 0.05 || (t > 0.09 && t < 0.14) || (t > 0.18 && t < 0.24) ? 1 : 0; }; return [f(time), f(time - 0.36)]; };

/** A matricák egy lapon: felül a két oldal, alatta a far, a géptető és a rendszám. */
function decals() {
  const W = 2048, H = 1024, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  const S = W / 4.9, ROW = 376; // méter → képpont
  const side = (row, dir) => { // dir: 1 – az orr jobbra van a képen (jobb oldal), −1 – balra (bal oldal)
    g.save(); g.beginPath(); g.rect(0, row * ROW, W, ROW); g.clip(); const X = (z) => (dir > 0 ? z + 2.45 : 2.45 - z) * S, Y = (y) => row * ROW + (1.1 - y) * (ROW / 0.9);
    const poly = (p, col) => { g.fillStyle = col; g.beginPath(); p.forEach(([z, y], i) => (i ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y)))); g.closePath(); g.fill(); };
    poly([[-1.02, 1.1], [0.42, 1.1], [1.0, 0.3], [-0.44, 0.3]], BLUE); // az ajtók ferde kék mezeje
    const band = (z0, z1, y0, y1, sl, n, col) => { for (let i = 0; i < n; i++) { const a = lerp(z0, z1, i / n), w = ((z1 - z0) / n) * 0.52, d = (y) => lerp(y0(a), y1(a), y); poly([[a, d(1)], [a + w, d(1)], [a + w + sl, d(0)], [a + sl, d(0)]], col); } };
    band(0.62, 2.25, (z) => 0.775 - Math.max(0, z - 1.1) * 0.1, (z) => 0.86 - Math.max(0, z - 1.1) * 0.12, 0.075, 15, GOLD); band(-2.3, -1.1, () => 0.845, () => 0.955, 0.1, 10, RED);
    g.fillStyle = '#fff'; g.font = `700 86px ${FONT}`; g.fillText('RENDŐRSÉG', X(0.02), Y(0.69), 590); g.fillStyle = BLUE; g.font = `700 50px ${FONT}`; g.fillText('112', X(1.06 + 0.02), Y(0.69));
    { const x = X(-1.02), y = Y(0.6), r = 30; g.beginPath(); g.moveTo(x - r, y - r); g.quadraticCurveTo(x, y - r * 1.35, x + r, y - r); g.quadraticCurveTo(x + r, y + r * 0.7, x, y + r * 1.3); g.quadraticCurveTo(x - r, y + r * 0.7, x - r, y - r); g.fill(); g.fillStyle = '#fff'; g.font = `700 19px ${FONT}`; g.fillText('BRFK', x, y); } // pajzs
    g.restore();
  };
  side(0, -1); side(1, 1);
  const y0 = ROW * 2; // far: 1,8 m széles, 0,9 m magas; géptető: 1,5 × 0,9 m; rendszám
  { const s = 272 / 0.9, X = (x) => (x + 0.9) * s, Y = (y) => y0 + (1.4 - y) * s; g.fillStyle = BLUE; g.fillRect(X(-0.5), Y(1.0), 1.0 * s, 0.13 * s); g.fillStyle = '#fff'; g.font = `700 34px ${FONT}`; g.fillText('RENDŐRSÉG', X(0), Y(0.932)); g.fillStyle = BLUE; g.font = `700 27px ${FONT}`; g.fillText('POLICE', X(0.46), Y(0.55)); for (const d of [-1, 1]) for (let i = 0; i < 5; i++) { g.fillStyle = RED; const x = X(d * (0.56 + i * 0.07)); g.beginPath(); g.moveTo(x, Y(1.0)); g.lineTo(x + 11, Y(1.0)); g.lineTo(x + 11 + d * 8, Y(0.87)); g.lineTo(x + d * 8, Y(0.87)); g.fill(); } }
  { const x0 = 620, s = 272 / 0.9; g.fillStyle = BLUE; g.font = `700 76px ${FONT}`; g.fillText('RENDŐRSÉG', x0 + 0.75 * s, y0 + 136, 360); }
  { g.fillStyle = '#f3f4f1'; g.fillRect(1120, y0 + 8, 512, 108); g.fillStyle = '#17419b'; g.fillRect(1120, y0 + 8, 46, 108); g.fillStyle = '#fff'; g.font = `700 30px ${FONT}`; g.fillText('H', 1143, y0 + 94); g.fillStyle = '#ffd617'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.fillRect(1141 + Math.cos(a) * 13, y0 + 42 + Math.sin(a) * 13, 4, 4); } g.fillStyle = '#121417'; g.font = `700 88px ${FONT}`; g.fillText('RB 01-07', 1400, y0 + 66, 430); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false; return t;
}

/** A forgalmi autók anyaga rendőrségi matricákkal; iCol: r = villog-e, g = kosz. */
function policeMaterial() {
  const m = carMaterial(), base = m.onBeforeCompile; m.defines = { ...m.defines, CABIN: 1 };
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.uPol = { value: decals() }; const R = (a, b) => { if (!s.fragmentShader.includes(a)) throw new Error('árnyaló: ' + a); s.fragmentShader = s.fragmentShader.replace(a, b); };
    R('vec4 gM; float gGl', 'uniform sampler2D uPol; vec4 gM; float gFoil = 0., gGl');
    R('float cL = floor(vM.w + .5);', 'float cL = floor(vM.w + .5), cB = cL > 19.5 ? cL - 19. : 0.; if (cB > .5) cL = 0.;');
    R('diffuseColor.rgb *= mix(vec3(1.), vCol.rgb, gM.x); gGl = step(gM.y, .06);', `diffuseColor.rgb *= mix(vec3(1.), vec3(.9, .905, .91), gM.x); gGl = step(gM.y, .06);
{ vec3 p = vOp, n = vUpN; vec4 d = vec4(0.); bool paint = vM.x > .5 && gGl < .5;
  vec2 uv = vec2(-1.);
  if (paint && abs(n.x) > .5 && p.y < 1.08 && p.y > .2) uv = vec2(p.x > 0. ? 2.45 - p.z : p.z + 2.45, 1.1 - p.y) / vec2(4.9, .9) * vec2(1., .3672) + vec2(0., p.x > 0. ? 0. : .3672);
  else if (paint && n.y > .5 && p.z > 1.25 && p.z < 2.15 && abs(p.x) < .74) uv = vec2((620. + (p.x + .75) * 302.2) / 2048., (752. + (p.z - 1.25) * 302.2) / 1024.);
  else if (paint && n.z < -.3 && p.z < -1.9 && p.y > .5 && p.y < 1.1) uv = vec2((.9 - p.x) * 302.2 / 2048., (752. + (1.4 - p.y) * 302.2) / 1024.);
  float pz = p.z > 0. ? .375 : .7; if (!paint && abs(p.z) > 2.2 && abs(n.z) > .7 && abs(p.x) < .257 && abs(p.y - pz) < .0535) uv = vec2((1120. + (.256 + (p.z > 0. ? p.x : -p.x)) * 1000.) / 2048., (760. + (.054 - p.y + pz) * 1000.) / 1024.);
  if (uv.x >= 0.) { d = texture2D(uPol, vec2(uv.x, 1. - uv.y)); diffuseColor.rgb = mix(diffuseColor.rgb, d.rgb, d.a); gFoil = d.a; } }`);
    R('float dirt = (.16 + .5 * cId * cId)', 'float dirt = (.05 + 1.1 * vCol.g)');
    R('{ float L = cL; vec3 c = diffuseColor.rgb;', `totalEmissiveRadiance += diffuseColor.rgb * gFoil * uNight * .09; // fényvisszaverő fólia
if (cB > .5) { float T = mod(uTime - (cB > 1.5 ? .36 : 0.), .72), on = step(.5, vCol.r) * (T < .05 || (T > .09 && T < .14) || (T > .18 && T < .24) ? 1. : 0.); vec2 lp = fract(vec2(vOp.x + vOp.z, vOp.y) * 24.) - .5; totalEmissiveRadiance += vec3(.05, .2, 1.) * (on * (1.5 + 9. * smoothstep(.45, .1, length(lp))) + .02 + .1 * step(.5, vCol.r)) + vec3(.55, .75, 1.) * on * 5. * smoothstep(.22, .05, length(lp)); }
{ float L = cL; vec3 c = diffuseColor.rgb;`);
  };
  m.customProgramCacheKey = () => 'rendor1'; return m;
}

/** LED-es fényhíd a tetőn, kék villanók a hűtőrácsban és a hátsó ablaknál. */
function bar(lod) {
  const g = new Geo(), L = (c) => K(0x0d2a96, 0, 0.22, 0, c), BASE = K(0x17191b, 0, 0.5), CLEAR = K(0xc9d2d8, 0, 0.16), y = 1.5, z = -0.1;
  if (lod > 1) { g.box(0.03, y, z - 0.13, 0.56, y + 0.1, z + 0.13, L(20)); g.box(-0.56, y, z - 0.13, -0.03, y + 0.1, z + 0.13, L(21)); return g.build(0.5); }
  g.box(-0.57, y, z - 0.135, 0.57, y + 0.025, z + 0.135, BASE); for (const s of [1, -1]) { g.box(s * 0.46, y - 0.045, z - 0.05, s * 0.54, y + 0.005, z + 0.05, BASE); g.box(s * 0.19, y + 0.025, z - 0.13, s * 0.565, y + 0.095, z + 0.13, L(s > 0 ? 20 : 21)); g.box(s * 0.565, y + 0.025, z - 0.1, s * 0.6, y + 0.088, z + 0.1, L(s > 0 ? 20 : 21)); }
  g.box(-0.185, y + 0.025, z - 0.125, 0.185, y + 0.09, z + 0.125, CLEAR); g.box(-0.55, y + 0.095, z - 0.12, 0.55, y + 0.108, z + 0.12, BASE);
  for (const s of [1, -1]) { g.box(s * 0.2, 0.545, 2.3, s * 0.3, 0.585, 2.42, L(s > 0 ? 21 : 20)); g.box(s * 0.28, 1.3, -2.06, s * 0.42, 1.335, -2.03, L(s > 0 ? 21 : 20)); }
  return g.build(0.5);
}
/** A 'rendor' járműtípus felvétele a forgalom rajzolójába. */
export function registerPolice(fleet) { fleet.extend('rendor', { ...fleet.types.estate }, policeMaterial(), 'estate', bar, 8); }

/** Egy saját vezetésű kocsi (Drive) adatai a forgalmi rajzolónak. */
export function guest(type, color, t) { return { id: 0, type, color, l: t.l, w: t.w, x: 0, y: 0, z: 0, hd: 0, pitch: 0, dive: 0, roll: 0, heave: 0, v: 0, steer: 0, odo: 0, spin: 0, blur: 0, look: 0.31, rimc: 0xb4babe, hit: 0, ind: 0, brake: false }; }
export function follow(g, d, dt) { Object.assign(g, { x: d.x, y: d.y, z: d.z, hd: d.h, pitch: d.gPitch, dive: d.pitch, roll: d.roll + d.gRoll, heave: d.heave, v: Math.abs(d.v), steer: d.steer, brake: d.braking, hit: Math.max(0, g.hit - dt) }); g.odo += d.v * dt; }

const SC = 0.8, AT = new THREE.Vector3(0.36, 1.22, -0.05); // a fülke mérete és a vezető szeme a személyautóban
const inCar = ([x, y, z]) => [(x - EYE.x) * SC + AT.x, (y - EYE.y) * SC + AT.y, (z - EYE.z) * SC + AT.z];

export class PoliceCar extends Ambulance {
  constructor(scene) { super(scene); this.eye = AT.clone(); this.dist = 0.86; }
  /** A forgalom rajzolójához csatlakozik. */
  join(type) { this.guest = guest('rendor', 0, type); }
  _shell() {
    this.look = { net: 'EDR  ·  BUDAPEST', call: 'BRFK 107', paint: 0xd6d8d8, star: false }; this.lamps = new THREE.Vector4(); this.blue = new THREE.Vector3(); this.uDirt = { value: 0 }; this.housing = new THREE.Group();
    this.inner = new THREE.Group(); this.inner.scale.setScalar(SC); this.inner.position.set(AT.x - EYE.x * SC, AT.y - EYE.y * SC, AT.z - EYE.z * SC); this.body.add(this.inner);
    this.views = { left: { p: [1.0, 1.02, 0.74], yaw: -0.15, pitch: -0.05, asp: 0.52, hf: 28 }, right: { p: [-1.0, 1.02, 0.74], yaw: 0.15, pitch: -0.05, asp: 0.52, hf: 28 }, mid: { p: [0, 1.3, -2.45], yaw: 0, pitch: -0.03, asp: 4.17, hf: 42 } };
  }
  _roll() { /* a kerekeket a forgalom rajzolója forgatja */ }
  _interior() { super._interior(); this.mirrors.at = Object.fromEntries(Object.entries(MIR).map(([k, p]) => [k, inCar(p)])); }
  _lights() {
    const spr = (x, y, z, s, c) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); m.position.set(x, y, z); m.scale.setScalar(s); this.body.add(m); return m; };
    this.halos = [[0.38, 1.56, -0.1, 2.1, 0], [-0.38, 1.56, -0.1, 2.1, 1], [0.25, 0.565, 2.44, 0.6, 1], [-0.25, 0.565, 2.44, 0.6, 0]].map(([x, y, z, s, grp]) => ({ m: spr(x, y, z, s, 0x3f7dff), grp }));
    this.headHalos = [0.66, -0.66].map((x) => spr(x, 0.66, 2.3, 1.0, 0xfff0cf));
    this.pl = [new THREE.PointLight(0x2a62ff, 0, 70, 1.35), new THREE.PointLight(0x2a62ff, 0, 70, 1.35)]; this.pl[0].position.set(1.5, 3.2, 0.2); this.pl[1].position.set(-1.5, 3.2, 0.2); this.root.add(...this.pl);
    this.spot = new THREE.SpotLight(0xfff1d8, 0, 120, 0.56, 0.85, 0.95); this.spot.position.set(0, 0.75, 2.2); this.spot.target.position.set(0, -1.2, 22); this.root.add(this.spot, this.spot.target);
  }
  update(dt, s) { this.fl = (((U.uTime.value - dt) % 0.72) + 0.72) % 0.72; super.update(dt, s); }
}
