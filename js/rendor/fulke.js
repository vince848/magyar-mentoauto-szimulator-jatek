// A járőrkocsi belseje: mai kombi műszerfala, kormánya, ajtói és a szolgálati felszerelés
// (kék fény és sziréna kezelője, rádió kézibeszélővel, tablet a járműellenőrzéshez, fedélzeti kamera).
// A méretek a karosszéria valódi ablakaihoz és motorházához igazodnak. Helyi tengelyek: +Z előre, +X balra, +Y fel; méterben.
import * as THREE from 'three';
import { Cockpit, MAT, Parts, cabinMat, canvas, font, frame, setCabin, tex } from '../vehicles/cockpit.js';
import { surfaces } from '../vehicles/carbody.js';
import { CARS } from '../vehicles/carspecs.js';
import { clamp, lerp, smoothstep, tcsIcon } from '../core/utils.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), DX = 0.36; // DX: a vezető középvonala
export const SEAT_EYE = [DX, 1.235, -0.16];
export const PANE = { y0: 0.985, z0: 1.27, y1: 1.41, z1: 0.43, b: 0.66, t: 0.53, pivots: [{ p: -0.52, len: 0.62 }, { p: 0.06, len: 0.5 }] };
const PL = Math.hypot(PANE.y1 - PANE.y0, PANE.z1 - PANE.z0);

setCabin({
  win: /* glsl */ `const vec3 WB = vec3(0.,.985,1.27), WU = vec3(0.,.4515,-.8923), WN = vec3(0.,.8923,.4515);
const vec4 W[5] = vec4[5](vec4(-.36,1.2,.86,.2), vec4(0.,1.2,.86,.2), vec4(.36,1.2,.86,.2), vec4(.72,1.17,.3,.26), vec4(-.72,1.17,.3,.26));
float seg(float v, float a, float b, float s){ return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
float win(vec3 p, vec3 d, float s){
  float v = 0., q = dot(d,WN);
  if (q>.02) { float t = dot(WB-p,WN)/q; if (t>0.) { vec3 h = p+d*t-WB; float y = dot(h,WU); v = seg(y,.03,.91,s)*(1.-smoothstep(-s,s,abs(h.x)-mix(.64,.51,y/.941))); } }
  if (abs(d.x)>.02) { float t = (sign(d.x)*.71-p.x)/d.x; if (t>0.) { vec3 h = p+d*t; v = max(v, seg(h.y,.985,1.37,s)*max(seg(h.z,-.2,mix(.88,.32,clamp((h.y-.985)/.385,0.,1.)),s),seg(h.z,-1.02,-.3,s))); } }
  return v;
}`,
  low: 'vec2(.3,.95)', glow: 'vec2(.64,.88)', lit: ['vec3(.36,.95,.58)', 'vec3(0.,.88,.62)'], shade: 'vec4(.7,.76,.88,.97)', eye: SEAT_EYE, box: [0.02, -0.95, 0.22, -1.1, 95, 62, 120],
});

const C = (c, g, s, m = 0) => ({ c, g, s, m }), { CHROME, SATIN, RUB, PIANO } = MAT;
const TOP = C(0x424548, 0.24, 0.5), LOW = C(0x4d5053, 0.32, 0.45), BLACK = C(0x25272a, 0.4, 0.25), TRIM = C(0x84898d, 0.6, 0.25, 0.55), LINER = C(0xc3c4bf, 0.05, 0.5), PILLAR = C(0xb2b3af, 0.14, 0.4), CLOTH = C(0x2c2f33, 0.08, 1), CLOTH2 = C(0x565b61, 0.08, 1), LEATHER = C(0x2a2c2e, 0.4, 0.5), CARPET = C(0x222426, 0.03, 2.4), GAP = C(0x07080a, 0, 0), WHITE = C(0xe6e7e4, 0.25, 0.1);

// ── a műszerfal keresztmetszete (z, y) a szélvédő tövétől a térdig ──
const PC = new THREE.CatmullRomCurve3([[1.27, 0.958], [1.12, 0.982], [0.98, 0.993], [0.86, 0.99], [0.765, 0.976], [0.712, 0.95], [0.692, 0.913], [0.69, 0.868], [0.698, 0.81], [0.722, 0.74], [0.77, 0.66], [0.86, 0.56], [1.0, 0.47]].map(([z, y]) => V(0, y, z)));
const dashAt = (x, u, off = 0) => { const p = PC.getPoint(u), t = PC.getTangent(u), e = smoothstep(0.5, 0.74, Math.abs(x)); return [x, p.y - t.z * off - e * 0.008 * (1 - u), p.z + t.y * off - e * e * 0.035 * smoothstep(0.2, 0.45, u)]; };
const MIRROR = { left: [0.965, 1.045, 0.78], right: [-0.965, 1.045, 0.86], mid: [0, 1.325, 0.5] }, MYAW = { left: -0.34, right: 0.52 };

export class PoliceCabin extends Cockpit {
  get mir() { return MIRROR; }

  _dash(P) {
    const HW = 0.755, strip = (x0, x1, u0, u1, off, mat, n = 40) => P.grid(n, 3, (i, j) => dashAt(lerp(x0, x1, i), lerp(u0, u1, j), off), mat);
    P.grid(64, 30, (i, j) => dashAt(lerp(-HW, HW, i), j * 0.49), TOP); P.grid(64, 22, (i, j) => dashAt(lerp(-HW, HW, i), lerp(0.49, 1, j)), LOW);
    // díszcsík krómszegéllyel az utas előtt és a kormány bal oldalán, alatta fényvonal
    for (const [a, b, n] of [[-0.5, -0.135, 30], [0.585, 0.725, 10]]) { strip(a, b, 0.515, 0.578, 0.004, TRIM, n); strip(a, b, 0.508, 0.515, 0.0055, CHROME, n); strip(a, b, 0.5795, 0.583, 0.0045, MAT.GLOW, n); }
    // illesztések: légzsák, kesztyűtartó
    for (const [a, b, c, d] of [[-0.66, -0.17, 0.2, 0.203], [-0.66, -0.17, 0.44, 0.443], [-0.66, -0.657, 0.2, 0.443], [-0.173, -0.17, 0.2, 0.443], [-0.68, -0.15, 0.625, 0.629], [-0.68, -0.15, 0.8, 0.804], [-0.68, -0.677, 0.625, 0.804], [-0.153, -0.15, 0.625, 0.804]]) strip(a, b, c, d, 0.0012, GAP, 14);
    P.box(0.085, 0.018, 0.016, 0.007, BLACK, { p: [-0.42, 0.83, 0.688] }); for (let i = 0; i < 46; i++) P.box(0.005, 0.005, 0.04, 0.002, RUB, { p: [-0.6 + i * 0.0267, 0.9835, 1.13], r: [0.16, 0] }); // páramentesítő rács
    // szellőzők: keret, lamellák, állítógomb
    const vent = (x, y, z, w, h, yaw, pitch) => { const f = frame(x, y, z, yaw, pitch), n = Math.round(h / 0.0115); P.box(w + 0.014, h + 0.014, 0.04, 0.007, CHROME, { p: [0, 0, -0.016], f }); P.box(w + 0.007, h + 0.007, 0.04, 0.005, BLACK, { p: [0, 0, -0.0135], f }); P.box(w, h, 0.003, 0.001, GAP, { p: [0, 0, 0.0072], f }); for (let i = 0; i < n; i++) P.box(w - 0.004, 0.0028, 0.014, 0.0012, MAT.HARD, { p: [0, (i - (n - 1) / 2) * 0.0115, 0.007], r: [0.3, 0], f }); P.box(0.016, 0.014, 0.012, 0.004, BLACK, { p: [0, 0, 0.0135], f }); P.box(0.0165, 0.002, 0.0125, 0.0008, SATIN, { p: [0, 0, 0.0137], f }); };
    vent(0.655, 0.92, 0.668, 0.105, 0.05, 0.06, 0.06); vent(-0.655, 0.92, 0.668, 0.105, 0.05, -0.06, 0.06); vent(0.068, 0.938, 0.686, 0.086, 0.042, 0, 0.12); vent(-0.068, 0.938, 0.686, 0.086, 0.042, 0, 0.12);
    // műszercsoport ívelt napellenzője
    const s = new THREE.Shape(), W = 0.19, H = 0.082; s.moveTo(-W, -H); s.lineTo(W, -H); s.lineTo(W, 0.02); s.bezierCurveTo(W, 0.07, W * 0.78, H - 0.004, W * 0.42, H); s.lineTo(-W * 0.42, H); s.bezierCurveTo(-W * 0.78, H - 0.004, -W, 0.07, -W, 0.02);
    const o = new THREE.Path(), w = 0.176, h = 0.068; o.moveTo(-w, -h); o.lineTo(-w, 0.016); o.bezierCurveTo(-w, 0.058, -w * 0.78, h - 0.004, -w * 0.42, h); o.lineTo(w * 0.42, h); o.bezierCurveTo(w * 0.78, h - 0.004, w, 0.058, w, 0.016); o.lineTo(w, -h); s.holes.push(o);
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.007, bevelSegments: 3, curveSegments: 16 }), q = e.attributes.position; for (let i = 0; i < q.count; i++) { const k = (q.getY(i) + H) / (2 * H), d = 1 - clamp(q.getZ(i) / 0.13, 0, 1); q.setZ(i, q.getZ(i) - (0.036 * k - 0.012) * d); } e.computeVertexNormals();
    P.add(e, TOP, { p: [DX, 0.922, 0.612] }); P.box(0.356, 0.145, 0.008, 0.003, GAP, { p: [DX, 0.92, 0.655] });
    P.grid(18, 6, (i, j) => { const a = lerp(-0.2, 0.2, i); return [DX + a, lerp(1.0035 - Math.pow(Math.abs(a) / 0.2, 5) * 0.06, 0.985, j), lerp(0.7, 0.86, j)]; }, TOP);
    // kormányoszlop burkolata, világításkapcsoló
    P.box(0.11, 0.09, 0.26, 0.03, BLACK, { p: [DX, 0.776, 0.585], r: [0.42, 0] }); { const f = frame(0.63, 0.815, 0.69, 0.03, 0); P.box(0.1, 0.075, 0.02, 0.01, BLACK, { f }); P.cyl(0.026, 0.028, 0.02, LOW, { r: [PI / 2, 0], p: [0.008, 0, 0.018], f }, 32); P.ring(0.0265, 0.0015, CHROME, { p: [0.008, 0, 0.028], f }, 32); P.box(0.005, 0.03, 0.008, 0.002, SATIN, { p: [0.008, 0.006, 0.029], f }); }
    // középkonzol: zongoralakk keret, klímapanel tekerőkkel, kapcsolósor, rádió fülkéje
    { const f = frame(0, 0.842, 0.684, 0, 0.1); P.box(0.262, 0.152, 0.03, 0.01, PIANO, { f }); for (const [x, y, w, h] of [[0, 0.077, 0.264, 0.0025], [0, -0.077, 0.264, 0.0025], [0.132, 0, 0.0025, 0.155], [-0.132, 0, 0.0025, 0.155]]) P.box(w, h, 0.032, 0.001, SATIN, { p: [x, y, 0], f }); for (const x of [0.1175, -0.1175]) { P.cyl(0.0105, 0.0115, 0.014, BLACK, { r: [PI / 2, 0], p: [x, -0.052, 0.02], f }, 28); P.ring(0.0108, 0.0012, CHROME, { p: [x, -0.052, 0.0268], f }, 28); } }
    { const f = frame(0, 0.733, 0.694, 0, 0.2); P.box(0.252, 0.056, 0.03, 0.009, BLACK, { f }); for (const x of [0.092, -0.092]) { P.cyl(0.0215, 0.0235, 0.018, LOW, { r: [PI / 2, 0], p: [x, 0, 0.022], f }, 36); P.ring(0.0218, 0.0016, CHROME, { p: [x, 0, 0.031], f }, 36); for (let i = 0; i < 24; i++) { const a = (i * PI) / 12; P.box(0.0016, 0.0016, 0.015, 0.0006, BLACK, { p: [x + Math.cos(a) * 0.0228, Math.sin(a) * 0.0228, 0.022], f }); } } }
    { const f = frame(0, 0.685, 0.708, 0, 0.3); P.box(0.246, 0.03, 0.026, 0.006, BLACK, { f }); }
    { const f = frame(0, 0.628, 0.725, 0, 0.36); P.box(0.246, 0.078, 0.03, 0.01, BLACK, { f }); P.box(0.186, 0.056, 0.03, 0.005, RUB, { p: [0, 0, 0.012], f }); P.cyl(0.0095, 0.011, 0.016, LOW, { r: [PI / 2, 0], p: [-0.079, 0.006, 0.033], f }, 24); P.box(0.011, 0.008, 0.006, 0.002, C(0xe0611a, 0.4, 0), { p: [0.08, 0.016, 0.0285], f }); }
    for (const q of [1, -1]) P.beam([q * 0.138, 0.9, 0.7], [q * 0.142, 0.6, 0.75], 0.018, 0.05, 0.006, BLACK, [1, 0, 0]);
    // alagút: burkolat, automata váltókar, elektromos rögzítőfék, pohártartó, könyöklő
    P.grid(10, 22, (i, j) => { const a = lerp(-1, 1, i), z = lerp(0.74, -0.75, j), y = lerp(0.6, 0.545, smoothstep(0.74, 0.3, z)); return [a * 0.125, y - 0.34 * Math.pow(Math.abs(a), 7), z]; }, LOW); for (const q of [1, -1]) P.beam([q * 0.108, 0.598, 0.66], [q * 0.108, 0.556, 0.02], 0.007, 0.007, 0.002, SATIN);
    P.box(0.13, 0.012, 0.2, 0.006, PIANO, { p: [0, 0.583, 0.42], r: [0.1, 0] }); P.grid(24, 9, (i, j) => { const a = i * 2 * PI, r = lerp(0.045, 0.0165, Math.pow(j, 0.8)) * (1 + 0.06 * Math.sin(a * 4 + j * 8) * (1 - j)); return [0.012 + Math.cos(a) * r, 0.588 + j * 0.075, 0.42 + Math.sin(a) * r * 1.15 - j * 0.008]; }, LEATHER); P.box(0.046, 0.066, 0.05, 0.02, LEATHER, { p: [0.012, 0.69, 0.408], r: [-0.14, 0] }); P.box(0.03, 0.05, 0.006, 0.003, SATIN, { p: [0.012, 0.692, 0.382], r: [-0.14, 0] }); P.box(0.014, 0.01, 0.014, 0.004, CHROME, { p: [0.033, 0.708, 0.408] });
    P.box(0.04, 0.012, 0.035, 0.004, BLACK, { p: [0.03, 0.573, 0.27] }); P.box(0.026, 0.01, 0.024, 0.004, SATIN, { p: [0.03, 0.581, 0.27], r: [-0.25, 0] }); P.box(0.032, 0.012, 0.03, 0.004, BLACK, { p: [-0.03, 0.574, 0.27] });
    for (const z of [0.18, 0.09]) { P.cyl(0.038, 0.034, 0.05, GAP, { p: [-0.02, 0.542, z] }, 28); P.ring(0.0385, 0.0022, SATIN, { p: [-0.02, 0.5675, z], r: [PI / 2, 0] }, 32); } P.cyl(0.031, 0.029, 0.13, C(0x9fc3d8, 0.9, 0), { p: [-0.02, 0.6, 0.09] }, 24); P.cyl(0.031, 0.031, 0.045, C(0x2a64b8, 0.5, 0), { p: [-0.02, 0.61, 0.09] }, 24); P.cyl(0.013, 0.014, 0.02, WHITE, { p: [-0.02, 0.685, 0.09] }, 16);
    P.box(0.15, 0.05, 0.34, 0.022, LEATHER, { p: [0, 0.71, -0.2] }); P.box(0.13, 0.14, 0.32, 0.02, LOW, { p: [0, 0.62, -0.2] });
    // rádió kézibeszélője a konzol jobb oldalán, spirálzsinórral
    { const f = frame(-0.172, 0.79, 0.668, 0.16, 0.16); P.box(0.05, 0.06, 0.016, 0.005, RUB, { p: [0, 0.01, -0.012], f }); P.box(0.053, 0.1, 0.028, 0.012, RUB, { p: [0, 0, 0.008], f }); P.box(0.038, 0.034, 0.008, 0.004, LOW, { p: [0, 0.024, 0.021], f }); for (let i = 0; i < 5; i++) P.box(0.027, 0.0024, 0.002, 0.0008, GAP, { p: [0, 0.013 + i * 0.0055, 0.0255], f }); P.box(0.009, 0.042, 0.016, 0.004, C(0x3a3d40, 0.3, 0.5), { p: [-0.028, 0.006, 0.01], f });
      const A = V(-0.172, 0.738, 0.662), B = V(-0.19, 0.56, 0.58), D = V(-0.1, 0.61, 0.69), bz = new THREE.QuadraticBezierCurve3(A, B, D), pts = [], N = 30 * 8; for (let i = 0; i <= N; i++) { const c = bz.getPoint(i / N), a = (i * PI) / 4; pts.push([c.x + Math.cos(a) * 0.0058, c.y + Math.sin(a) * 0.003, c.z + Math.sin(a) * 0.005]); } P.tube(pts, 0.0017, RUB, N); }
    // tablet tartója a műszerfalon; igazoltatási mappa és toll az utas előtt
    P.cyl(0.03, 0.036, 0.014, BLACK, { p: [-0.25, 0.99, 0.82] }, 28); P.beam([-0.25, 0.995, 0.82], [-0.225, 1.045, 0.69], 0.018, 0.018, 0.006, BLACK); P.add(new THREE.SphereGeometry(0.017, 18, 12), BLACK, { p: [-0.225, 1.045, 0.69] });
    P.box(0.2, 0.006, 0.27, 0.003, C(0x1c2f57, 0.35, 0.6), { p: [-0.52, 0.995, 0.93], r: [-0.05, 0.16] }); P.box(0.065, 0.01, 0.018, 0.004, CHROME, { p: [-0.495, 1.004, 1.05], r: [-0.05, 0.16] }); P.cyl(0.0042, 0.0042, 0.13, C(0x1b4fb0, 0.6, 0), { p: [-0.4, 1.001, 0.9], r: [PI / 2 - 0.05, 0.5] }, 10);
  }

  _frame(P) {
    P.grid(20, 26, (i, j) => [lerp(-0.76, 0.76, i), 0.3, lerp(-1.1, 0.95, j)], CARPET); P.grid(20, 10, (i, j) => [lerp(-0.76, 0.76, i), lerp(0.3, 0.7, j), lerp(0.95, 1.08, j)], CARPET);
    for (const s of [1, -1]) { P.box(0.44, 0.012, 0.5, 0.005, BLACK, { p: [s * 0.4, 0.31, 0.62] }); for (let i = 0; i < 9; i++) P.box(0.38, 0.008, 0.015, 0.003, BLACK, { p: [s * 0.4, 0.318, 0.42 + i * 0.05] }); }
    P.box(0.11, 0.055, 0.018, 0.007, RUB, { p: [DX + 0.03, 0.49, 0.86], r: [0.5, 0] }); P.box(0.045, 0.14, 0.016, 0.007, SATIN, { p: [DX - 0.1, 0.44, 0.88], r: [0.6, 0] }); P.box(0.08, 0.17, 0.02, 0.008, RUB, { p: [0.66, 0.45, 0.86], r: [0.7, 0] });
    for (const s of [1, -1]) {
      const a = [s * 0.752, 0.945, 0.995], b = [s * 0.592, 1.392, 0.31], at = (t, dx, dy = 0) => [lerp(a[0], b[0], t) - s * dx, lerp(a[1], b[1], t) + dy, lerp(a[2], b[2], t)];
      P.beam(a, b, 0.062, 0.034, 0.014, PILLAR, [s, 0, 0.75]); P.beam(at(0, -0.026, 0.002), at(1, -0.026, 0.002), 0.03, 0.016, 0.005, RUB, [s, 0, 0.75]); P.beam(at(0.03, 0.036, 0.004), at(0.99, 0.03, 0.006), 0.012, 0.012, 0.004, RUB, [s, 0, 0.75]); { const f = at(0.4, 0.026); P.box(0.02, 0.011, 0.002, 0.001, LOW, { p: f, r: [0.5, -s * 0.9] }); }
      // háromszög a tükörnél, tetősín, B-oszlop, öv, kapaszkodó, napellenző
      P.grid(4, 4, (i, j) => [s * lerp(0.775, 0.735, j), lerp(0.95, lerp(1.075, 0.955, i), j), lerp(0.72, 0.965, i)], BLACK);
      P.beam([s * 0.592, 1.388, 0.32], [s * 0.6, 1.385, -1.1], 0.06, 0.045, 0.016, PILLAR); P.beam([s * 0.765, 0.94, -0.265], [s * 0.605, 1.39, -0.265], 0.03, 0.115, 0.012, PILLAR); P.beam([s * 0.79, 0.3, -0.265], [s * 0.765, 0.95, -0.265], 0.05, 0.13, 0.016, PILLAR);
      P.box(0.022, 0.075, 0.034, 0.007, BLACK, { p: [s * 0.634, 1.26, -0.262] }); P.beam([s * 0.628, 1.245, -0.258], [s * 0.685, 0.42, -0.2], 0.0025, 0.046, 0.001, C(0x1d1f21, 0.12, 1.5), [0, 0, 1]);
      P.tube([[s * 0.598, 1.362, 0.2], [s * 0.575, 1.335, 0.18], [s * 0.573, 1.333, 0.1], [s * 0.575, 1.335, 0.02], [s * 0.598, 1.362, 0]], 0.0095, PILLAR, 24); P.beam([s * 0.66, 1.34, -1.0], [s * 0.74, 0.9, -1.08], 0.05, 0.2, 0.02, PILLAR);
      P.box(0.35, 0.145, 0.014, 0.006, LINER, { p: [s * 0.335, 1.386, 0.325], r: [1.5, 0], k: 0.9 }); P.tube([[s * 0.15, 1.397, 0.4], [s * 0.51, 1.393, 0.4]], 0.005, PILLAR, 4); P.box(0.1, 0.05, 0.002, 0.0008, C(0xd9c23a, 0.15, 0), { p: [s * 0.44, 1.377, 0.325], r: [1.5, 0] });
    }
    P.beam([-0.57, 1.402, 0.425], [0.57, 1.402, 0.425], 0.045, 0.035, 0.014, PILLAR, [0, 1, 0]); P.grid(16, 16, (i, j) => { const x = lerp(-0.62, 0.62, i); return [x, 1.415 - 0.03 * Math.pow(Math.abs(x) / 0.62, 4), lerp(0.43, -1.15, j)]; }, LINER);
    P.box(0.21, 0.028, 0.15, 0.012, PILLAR, { p: [0, 1.398, 0.275] }); for (const s of [1, -1]) P.box(0.055, 0.008, 0.035, 0.004, WHITE, { p: [s * 0.06, 1.383, 0.29] }); P.box(0.035, 0.008, 0.03, 0.004, PIANO, { p: [0, 1.383, 0.24] });
    P.grid(8, 8, (i, j) => [lerp(-0.76, 0.76, i), lerp(0.3, 0.93, j), lerp(-1.02, -1.12, j)], CLOTH); P.beam([-0.62, 1.38, -1.15], [0.62, 1.38, -1.15], 0.06, 0.05, 0.02, PILLAR, [0, 1, 0]);
  }

  _doors(P) {
    const c = new THREE.CatmullRomCurve3([[0.752, 0.3], [0.772, 0.48], [0.765, 0.63], [0.752, 0.74], [0.757, 0.83], [0.772, 0.905], [0.768, 0.948], [0.792, 0.962]].map(([x, y]) => V(x, y, 0)));
    for (const s of [1, -1]) {
      const at = (z, u, off = 0) => { const p = c.getPoint(u); return [s * (p.x - off), p.y, z]; }; P.grid(24, 26, (i, j) => at(lerp(-0.24, 1.1, i), j), LOW); P.grid(20, 10, (i, j) => at(lerp(-0.24, 1.08, i), lerp(0.66, 0.97, j), 0.003), TOP); P.grid(12, 14, (i, j) => at(lerp(-1.08, -0.3, i), j), LOW);
      P.beam([s * 0.785, 0.962, -0.22], [s * 0.782, 0.962, 0.74], 0.012, 0.028, 0.004, RUB, [0, 1, 0]); P.grid(16, 4, (i, j) => at(lerp(0.1, 0.78, i), lerp(0.655, 0.715, j), 0.007), TRIM); P.tube([at(0.1, 0.65, 0.008), at(0.45, 0.65, 0.008), at(0.78, 0.65, 0.008)], 0.0018, CHROME, 16); P.tube([at(0.1, 0.722, 0.007), at(0.45, 0.722, 0.007), at(0.78, 0.722, 0.007)], 0.0016, MAT.GLOW, 16);
      // könyöklő ablakkapcsolókkal, kilincs, hangszóró, zseb
      P.box(0.085, 0.05, 0.56, 0.02, LEATHER, { p: [s * 0.722, 0.752, 0.12] }); P.box(0.052, 0.01, s > 0 ? 0.15 : 0.07, 0.004, PIANO, { p: [s * 0.716, 0.779, 0.3], r: [0.06, 0] }); for (const [x, z] of s > 0 ? [[0.729, 0.335], [0.703, 0.335], [0.729, 0.295], [0.703, 0.295]] : [[0.716, 0.3]]) P.box(0.018, 0.009, 0.026, 0.003, BLACK, { p: [s * x, 0.786, z], r: [0.16, 0] }); if (s > 0) { P.cyl(0.009, 0.01, 0.012, BLACK, { p: [0.716, 0.786, 0.255] }, 20); P.ring(0.0095, 0.001, CHROME, { p: [0.716, 0.792, 0.255], r: [PI / 2, 0] }, 20); }
      P.box(0.014, 0.05, 0.13, 0.008, GAP, { p: [s * 0.759, 0.868, 0.38] }); P.box(0.014, 0.017, 0.105, 0.006, CHROME, { p: [s * 0.748, 0.872, 0.385] }); P.tube([[s * 0.748, 0.765, 0.36], [s * 0.708, 0.79, 0.37], [s * 0.708, 0.825, 0.41], [s * 0.752, 0.845, 0.46]], 0.0105, BLACK, 20);
      P.cyl(0.072, 0.075, 0.01, BLACK, { p: [s * 0.762, 0.52, 0.66], r: [0, 0, PI / 2] }, 32); P.ring(0.072, 0.003, SATIN, { p: [s * 0.756, 0.52, 0.66], r: [0, PI / 2] }); for (let i = 0; i < 6; i++) P.ring(0.011 + i * 0.0105, 0.0015, GAP, { p: [s * 0.756, 0.52, 0.66], r: [0, PI / 2] }, 26);
      P.box(0.055, 0.12, 0.62, 0.016, LOW, { p: [s * 0.735, 0.42, 0.2] }); P.cyl(0.017, 0.02, 0.26, C(0x15171a, 0.6, 0.3), { p: [s * 0.735, 0.5, 0.1], r: [PI / 2 - 0.15, 0] }, 20); // zseblámpa a zsebben
    }
  }

  _seats(P) {
    for (const x of [DX, -DX]) {
      P.box(0.34, 0.12, 0.48, 0.045, CLOTH, { p: [x, 0.55, -0.1], r: [-0.14, 0] }); P.box(0.3, 0.02, 0.42, 0.01, CLOTH2, { p: [x, 0.613, -0.09], r: [-0.14, 0] }); P.box(0.42, 0.54, 0.12, 0.05, CLOTH, { p: [x, 0.86, -0.4], r: [-0.34, 0] }); P.box(0.26, 0.44, 0.02, 0.01, CLOTH2, { p: [x, 0.865, -0.338], r: [-0.34, 0] });
      for (const s of [1, -1]) { P.box(0.07, 0.14, 0.46, 0.032, CLOTH, { p: [x + s * 0.195, 0.575, -0.1], r: [-0.14, 0], k: 0.85 }); P.box(0.07, 0.5, 0.15, 0.032, CLOTH, { p: [x + s * 0.205, 0.85, -0.36], r: [-0.34, 0], k: 0.85 }); P.cyl(0.005, 0.005, 0.1, CHROME, { p: [x + s * 0.05, 1.155, -0.5], r: [-0.3, 0] }, 8); P.tube([[x + s * 0.155, 0.625, 0.12], [x + s * 0.155, 0.6, -0.1], [x + s * 0.155, 0.575, -0.28]], 0.0011, C(0x9aa0a5, 0.1, 0), 10); }
      P.box(0.25, 0.16, 0.085, 0.036, CLOTH, { p: [x, 1.215, -0.515], r: [-0.25, 0] }); P.box(0.38, 0.2, 0.44, 0.02, BLACK, { p: [x, 0.41, -0.12], k: 0.7 });
    }
    P.box(1.3, 0.14, 0.44, 0.05, CLOTH, { p: [0, 0.55, -0.83] }); P.box(1.3, 0.56, 0.12, 0.05, CLOTH, { p: [0, 0.85, -1.05], r: [-0.3, 0] });
    P.box(0.28, 0.035, 0.24, 0.014, C(0x8f9f1c, 0.1, 0.8), { p: [-DX, 0.64, -0.06], r: [-0.14, 0.1] }); P.box(0.282, 0.0355, 0.035, 0.006, C(0x9ba0a3, 0.4, 0.2, 0.3), { p: [-DX, 0.641, -0.03], r: [-0.14, 0.1] }); // láthatósági mellény
  }

  /** A saját motorháztető, a szélvédőn át ez látszik belőle; a külső napfényt kapja. */
  _bonnet() {
    const F = surfaces(CARS.estate), nx = 34, nz = 26, P = [], I = [], x0 = 0.86; for (let j = 0; j <= nz; j++) { const z = lerp(1.24, 2.34, j / nz), w = Math.min(x0, F.rim(z)[0] - 0.004); for (let i = 0; i <= nx; i++) { const x = lerp(-w, w, i / nx); P.push(x, F.deckY(Math.abs(x), z), z); } }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xdfe1e2, roughness: 0.28, metalness: 0, envMapIntensity: 0.9, side: THREE.DoubleSide })); m.receiveShadow = true; m.frustumCulled = false; this.g.add(m);
    const Q = new Parts(); Q.grid(24, 3, (i, j) => { const x = lerp(-0.7, 0.7, i); return [x, 0.972 - 0.03 * Math.pow(Math.abs(x) / 0.7, 3) + j * 0.004, lerp(1.24, 1.335 - 0.05 * Math.pow(Math.abs(x) / 0.7, 2), j)]; }, RUB); this.g.add(Q.mesh(cabinMat())); // vízgyűjtő rács a háztető mögött
  }

  _screens() {
    [this.dash, this.dg] = canvas(1024, 368); this.dashTex = tex(this.dash); [this.back] = canvas(1024, 368); this._gauges(); this._bonnet();
    const lit = (w, h, t, f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.applyMatrix4(f); m.frustumCulled = false; this.g.add(m); return m.material; }, ahead = (f, z, x = 0, y = 0) => f.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    this.dashMat = lit(0.334, 0.12, this.dashTex, frame(DX, 0.9, 0.6455, 0, 0.16));
    this.navMat = lit(0.2, 0.125, null, frame(0, 0.8465, 0.6665, 0, 0.1)); this.navMat.color.set(0x111111);
    // feliratok: navigáció melletti gombok, klíma, kapcsolósor, rádió, váltó, világításkapcsoló
    const both = (g, e, f) => { f(g, '#c3cace', 1); f(e, '#7f898f', 0); }, T = (q, t, x, y, px, a = 'center', w = 600) => { q.font = font(px, w); q.textAlign = a; q.textBaseline = 'middle'; q.fillText(t, x, y); };
    for (const s of [1, -1]) this._panel(0.022, 0.085, 88, 340, ahead(frame(0, 0.842, 0.684, 0, 0.1), 0.0157, s * 0.1172, 0.026), (g, e, w, h) => { g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, w, h); both(g, e, (q, c) => { q.fillStyle = c; (s < 0 ? ['RADIO', 'MEDIA', 'TEL'] : ['NAV', 'CAR', 'MENU']).forEach((t, i) => T(q, t, w / 2, 58 + i * 108, 24)); }); });
    const fc = frame(0, 0.733, 0.694, 0, 0.2); this._panel(0.118, 0.042, 708, 252, ahead(fc, 0.0156), (g, e, w, h) => { g.fillStyle = '#101215'; g.fillRect(0, 0, w, h); both(g, e, (q, c, d) => { q.fillStyle = d ? '#f2f5f6' : '#a9b6bd'; T(q, '21,5°', 120, 74, 76); T(q, '21,5°', w - 120, 74, 76); q.fillStyle = c; T(q, 'AUTO', w / 2, 74, 46); ['A/C', 'MAX', 'SYNC', '◂  ▸'].forEach((t, i) => T(q, t, 92 + i * 175, 190, 40)); }); });
    this._panel(0.232, 0.022, 1160, 110, ahead(frame(0, 0.685, 0.708, 0, 0.3), 0.0134), (g, e, w, h) => { g.fillStyle = '#131518'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = '#1e2124'; g.beginPath(); g.roundRect(8 + i * 192, 8, 184, h - 16, 10); g.fill(); } both(g, e, (q, c) => { ['START', 'P((•', 'ESC', '', '((!))', 'USB'].forEach((t, i) => { q.fillStyle = c; if (t) T(q, t, 100 + i * 192, h / 2 + 2, 38, 'center', 700); }); q.strokeStyle = '#ff3a2c'; q.lineWidth = 7; q.lineJoin = 'round'; const x = 100 + 3 * 192; q.beginPath(); q.moveTo(x, 26); q.lineTo(x + 38, 86); q.lineTo(x - 38, 86); q.closePath(); q.stroke(); q.beginPath(); q.moveTo(x, 50); q.lineTo(x + 15, 74); q.lineTo(x - 15, 74); q.closePath(); q.stroke(); }); });
    this._panel(0.128, 0.046, 768, 276, ahead(frame(0, 0.628, 0.725, 0, 0.36), 0.0275), (g, e, w, h) => { g.fillStyle = '#0d1113'; g.fillRect(0, 0, w, h); g.fillStyle = '#16242b'; g.beginPath(); g.roundRect(14, 12, w - 28, h - 24, 12); g.fill(); for (const q of [g, e]) { const d = q === g; q.fillStyle = d ? '#9fc0ce' : '#5d8292'; T(q, this.look.net, w / 2, 58, 38); q.fillStyle = d ? '#eaf6fb' : '#a9cfde'; T(q, this.look.call, w / 2, 142, 94, 'center', 700); q.fillStyle = d ? '#59d488' : '#319a5c'; T(q, 'KAPCSOLÓDVA', w / 2, 222, 34); } });
    this._panel(0.022, 0.085, 88, 340, new THREE.Matrix4().compose(V(-0.045, 0.5905, 0.425), new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2 + 0.1, PI, 0, 'YXZ')), V(1, 1, 1)), (g, e, w, h) => { g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, w, h); ['P', 'R', 'N', 'D', 'S'].forEach((t, i) => { for (const q of [g, e]) { q.fillStyle = t === 'D' ? '#ff5a40' : q === g ? '#d5dadd' : '#838d93'; T(q, t, w / 2, 40 + i * 64, 46, 'center', 700); } }); });
    // megkülönböztető jelzés kezelője a műszerfal tetején
    { const f = frame(0.052, 1.022, 0.735, 0.28, 0.34), Q = new Parts(); Q.box(0.172, 0.074, 0.03, 0.009, BLACK, { p: [0, 0, -0.012], f }); Q.box(0.05, 0.03, 0.06, 0.008, BLACK, { p: [0.05, 0.985, 0.765] }); this.g.add(Q.mesh(cabinMat())); this.drawSiren = this._panel(0.164, 0.066, 984, 396, ahead(f, 0.0034), (g, e, w, h, s = {}) => this._sirenPanel(g, e, w, h, s)); }
    // tablet: járműellenőrzés
    { const f = frame(-0.212, 1.045, 0.66, 0.5, 0.14), Q = new Parts(); Q.box(0.232, 0.152, 0.014, 0.0065, RUB, { p: [0, 0, -0.004], f }); Q.box(0.22, 0.14, 0.012, 0.005, PIANO, { f }); for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) Q.box(0.026, 0.026, 0.02, 0.006, RUB, { p: [x * 0.107, y * 0.067, -0.003], f }); this.g.add(Q.mesh(cabinMat()));
      [this.pad, this.pg] = canvas(896, 560); this.padTex = tex(this.pad); this.padMat = lit(0.2016, 0.126, this.padTex, ahead(f, 0.0066)); this.terminal({ head: 'Járműellenőrzés', plate: '' }); }
  }

  /** A jelzéskezelő hat gombja: a bekapcsolt világít. */
  _sirenPanel(g, e, w, h, s) {
    g.fillStyle = '#101214'; g.fillRect(0, 0, w, h); const B = [['KÉK FÉNY', s.beacons, '#2f86ff'], ['SZIRÉNA', s.siren, '#ff4a33'], [(s.tone || 'Né-nó').toUpperCase(), s.siren, '#ffb01f'], ['DUDA', s.horn, '#ff4a33'], ['FÉNYSZÓRÓ', s.head, '#3fdc78'], ['ABLAKTÖRLŐ', s.wiper > 0, '#ffd21a']];
    B.forEach(([t, on, c], i) => { const x = 14 + (i % 3) * 322, y = 14 + ((i / 3) | 0) * 188; for (const q of [g, e]) { const d = q === g; if (d || on) { q.fillStyle = on ? c : '#22262a'; q.beginPath(); q.roundRect(x, y, 312, 178, 18); q.fill(); } q.fillStyle = on ? '#0c0e10' : d ? '#d3dade' : '#79848b'; q.font = font(t.length > 9 ? 50 : 58, 800); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, x + 156, y + 76, 290); q.fillStyle = on ? '#ffffff' : d ? '#3a4046' : '#14171a'; q.fillRect(x + 116, y + 128, 80, 12); } });
  }

  /** A tablet képe. d: {head, col, plate, name, rows: [[címke, érték, szín]], warn: [szöveg], foot}; csak változáskor rajzol. */
  terminal(d) {
    const k = JSON.stringify(d); if (k === this.padKey) return; this.padKey = k; const g = this.pg, w = 896, h = 560, T = (t, x, y, px, c, a = 'left', wt = 600, max) => { g.font = font(px, wt); g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y, max); };
    g.fillStyle = '#0d151c'; g.fillRect(0, 0, w, h); g.fillStyle = d.col || '#0c63b4'; g.fillRect(0, 0, w, 78); T(d.head, 30, 41, 46, '#fff', 'left', 700, 600); T(this.look.call, w - 30, 41, 36, 'rgba(255,255,255,.85)', 'right'); let y = 104;
    if (d.plate) { g.fillStyle = '#f3f4f1'; g.beginPath(); g.roundRect(30, y, 420, 96, 10); g.fill(); g.fillStyle = '#17419b'; g.beginPath(); g.roundRect(30, y, 52, 96, [10, 0, 0, 10]); g.fill(); T('H', 56, y + 72, 32, '#fff', 'center', 700); T(d.plate, 268, y + 51, 82, '#121417', 'center', 700, 350); T(d.name || '', 480, y + 48, 44, '#dfe8ee', 'left', 600, 390); y += 122; }
    else if (d.name) { T(d.name, 30, y + 34, 56, '#eef4f8', 'left', 700, w - 60); y += 84; } else { T('Nincs autó előtted', w / 2, 290, 48, '#7f929f', 'center'); }
    for (const [a, b, c] of d.rows || []) { T(a, 30, y + 28, 40, '#8ea2af'); T(b, w - 30, y + 28, 52, c || '#eef4f8', 'right', 700, 560); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(30, y + 60, w - 60, 2); y += 68; }
    for (const t of d.warn || []) { g.fillStyle = '#ffcf1f'; g.beginPath(); g.moveTo(52, y + 10); g.lineTo(74, y + 48); g.lineTo(30, y + 48); g.closePath(); g.fill(); g.fillStyle = '#14181b'; g.fillRect(50, y + 23, 5, 13); g.fillRect(50, y + 39, 5, 5); T(t, 92, y + 31, 44, '#ffd84a', 'left', 700, w - 120); y += 58; }
    if (d.foot) { g.fillStyle = '#7a1420'; g.fillRect(0, h - 66, w, 66); T(d.foot, 30, h - 32, 38, '#ffdfe0', 'left', 700, w - 60); } this.padTex.needsUpdate = true;
  }

  /** A műszerek álló része: két számlap fehér osztással. */
  _gauges() {
    const g = this.back.getContext('2d'); g.fillStyle = '#040608'; g.fillRect(0, 0, 1024, 368);
    const dial = (cx, max, step, sub, label, fmt, red) => {
      const cy = 184, R = 168, A = (v) => lerp(PI * 0.75, PI * 2.25, v / max), bg = g.createRadialGradient(cx, cy, 10, cx, cy, R); bg.addColorStop(0, '#171d23'); bg.addColorStop(0.8, '#0a0d11'); bg.addColorStop(1, '#14191e'); g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = '#a9b2b7'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#2b3238'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 84, 0, 7); g.stroke();
      if (red) { g.strokeStyle = '#d5202a'; g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, R - 14, A(red), A(max)); g.stroke(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(31, 700);
      for (let v = 0; v <= max + 1e-6; v += sub) { const a = A(v), big = Math.abs(v / step - Math.round(v / step)) < 1e-6, c = Math.cos(a), s = Math.sin(a); g.strokeStyle = big ? '#f4f7f8' : '#aab4ba'; g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(cx + c * (R - 9), cy + s * (R - 9)); g.lineTo(cx + c * (R - (big ? 29 : 20)), cy + s * (R - (big ? 29 : 20))); g.stroke(); if (big) { g.fillStyle = '#f4f7f8'; g.fillText(fmt(v), cx + c * (R - 53), cy + s * (R - 51)); } }
      g.font = font(23, 600); g.fillStyle = '#94a1a9'; g.fillText(label, cx, cy + 62);
    };
    dial(178, 7, 1, 0.25, '1/min ×1000', (v) => v, 6); dial(846, 240, 40, 10, 'km/h', (v) => v);
  }

  drawDash(s) {
    const g = this.dg; g.drawImage(this.back, 0, 0); const T = (t, x, y, px, c, a = 'center', w = 600) => { g.font = font(px, w); g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y); };
    const needle = (cx, v) => { const a = lerp(PI * 0.75, PI * 2.25, clamp(v, 0, 1)), c = Math.cos(a), q = Math.sin(a); g.strokeStyle = '#ff3b28'; g.lineCap = 'round'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx + c * 30, 184 + q * 30); g.lineTo(cx + c * 142, 184 + q * 142); g.stroke(); g.fillStyle = '#191e23'; g.beginPath(); g.arc(cx, 184, 31, 0, 7); g.fill(); g.strokeStyle = '#5c6770'; g.lineWidth = 3; g.stroke(); };
    needle(178, s.rpm / 7); needle(846, s.kmh / 240);
    // középső kijelző
    g.fillStyle = '#0b1116'; g.beginPath(); g.roundRect(362, 62, 300, 244, 14); g.fill(); g.strokeStyle = '#232c33'; g.lineWidth = 2; g.stroke(); T(s.clock, 378, 88, 28, '#a9b6bd', 'left'); T(s.temp + ' °C', 646, 88, 28, '#a9b6bd', 'right');
    T(Math.round(s.kmh), 512, 156, 104, '#fff', 'center', 700); T('km/h', 512, 216, 25, '#94a1a9'); T(s.gear, 404, 160, 50, '#fff', 'center', 700); g.fillStyle = '#fff'; g.beginPath(); g.arc(620, 160, 29, 0, 7); g.fill(); g.strokeStyle = '#d5202a'; g.lineWidth = 7; g.stroke(); T(s.limit, 620, 162, 31, '#111', 'center', 800);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(378, 236, 268, 2); if (s.nav) T(s.nav.dist, 512, 270, 40, s.nav.color, 'center', 700); else T('Járőrszolgálat', 512, 270, 30, '#7fb4e8');
    // visszajelzők felül, üzemanyag alul
    for (const d of [-1, 1]) { const X = (q) => 512 + d * q; g.fillStyle = s.ind === d && s.blink ? '#35e07a' : '#1a2026'; g.beginPath(); g.moveTo(X(146), 32); g.lineTo(X(120), 10); g.lineTo(X(120), 23); g.lineTo(X(98), 23); g.lineTo(X(98), 41); g.lineTo(X(120), 41); g.lineTo(X(120), 54); g.closePath(); g.fill(); }
    tcsIcon(g, 540, 32, 46, s.tcs ? '#ffb01f' : '#1a2026'); g.fillStyle = g.strokeStyle = s.head ? '#49d683' : '#1a2026'; g.lineWidth = 4; g.beginPath(); g.arc(484, 32, 15, -1.57, 1.57); g.closePath(); g.stroke(); for (const y of [-10, 0, 10]) { g.beginPath(); g.moveTo(476, 32 + y); g.lineTo(456, 36 + y); g.stroke(); }
    { const f = clamp(s.fuel ?? 1, 0, 1), c = f < 0.12 ? '#ff4b3e' : f < 0.34 ? '#ffd21a' : '#e6edf0'; T('E', 378, 336, 24, '#a9b6bd'); T('F', 646, 336, 24, '#a9b6bd'); for (let i = 0; i < 12; i++) { g.fillStyle = i < Math.ceil(f * 12) ? c : '#1d242a'; g.fillRect(396 + i * 20, 326, 15, 20); } }
    this.dashTex.needsUpdate = true;
  }

  _wheel() {
    const piv = (this.piv = new THREE.Group()); piv.position.set(DX, 0.895, 0.325); piv.rotation.x = 0.42; this.g.add(piv); const sw = (this.steer = new THREE.Group()); piv.add(sw); this.wm = new THREE.Matrix4(); const P = new Parts(), R = 0.18, PAD = C(0x303235, 0.24, 1), RW = C(0x222325, 0.4, 1.1);
    { const t = new THREE.TorusGeometry(R, 0.0158, 16, 120), q = t.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), a = Math.atan2(y, x), k = 1 + 0.17 * Math.exp(-Math.pow(Math.min(Math.abs(a - 0.5), Math.abs(a - PI + 0.5)) * 3.4, 2)), cx = Math.cos(a) * R, cy = Math.sin(a) * R; q.setXYZ(i, cx + (x - cx) * k, cy + (y - cy) * k, q.getZ(i) * k); } t.computeVertexNormals(); P.add(t, RW); }
    for (let i = 0; i < 110; i++) { const a = (i / 110) * 2 * PI, b = a + 0.034, r = R - 0.0155; P.beam([Math.cos(a) * r, Math.sin(a) * r, -0.003], [Math.cos(b) * r, Math.sin(b) * r, 0.003], 0.0015, 0.0015, 0.0005, C(0x55595d, 0.1, 0), [0, 0, 1]); }
    // kerekded légzsákfedél krómgyűrűvel
    const s = new THREE.Shape(); s.moveTo(-0.062, 0.046); s.quadraticCurveTo(0, 0.066, 0.062, 0.046); s.bezierCurveTo(0.08, 0.02, 0.074, -0.024, 0.05, -0.05); s.quadraticCurveTo(0, -0.07, -0.05, -0.05); s.bezierCurveTo(-0.074, -0.024, -0.08, 0.02, -0.062, 0.046);
    P.add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.014, bevelSegments: 6, curveSegments: 20 }), PAD, { p: [0, 0, -0.012] }); P.cyl(0.046, 0.055, 0.1, BLACK, { p: [0, 0, 0.06], r: [PI / 2, 0] }); P.cyl(0.0215, 0.0225, 0.004, PIANO, { p: [0, 0.006, -0.0262], r: [PI / 2, 0] }, 36); P.ring(0.0218, 0.002, CHROME, { p: [0, 0.006, -0.0274] }, 44);
    for (const q of [1, -1]) {
      const k = new THREE.Shape(); k.moveTo(0.05, 0.036); k.quadraticCurveTo(0.11, 0.04, 0.172, 0.034); k.lineTo(0.174, -0.01); k.quadraticCurveTo(0.12, -0.016, 0.055, -0.04); const e = new THREE.ExtrudeGeometry(k, { depth: 0.01, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 10 }); if (q < 0) e.scale(-1, 1, 1); P.add(e, PAD, { p: [0, 0, 0.001] });
      P.box(0.064, 0.036, 0.008, 0.003, PIANO, { p: [q * 0.122, 0.011, -0.0045], r: [0, 0, q * -0.03] }); P.box(0.067, 0.0022, 0.01, 0.0008, CHROME, { p: [q * 0.122, 0.0298, -0.0045], r: [0, 0, q * -0.03] }); P.box(0.067, 0.0022, 0.01, 0.0008, CHROME, { p: [q * 0.122, -0.0078, -0.0045], r: [0, 0, q * -0.03] }); P.cyl(0.0052, 0.0052, 0.013, SATIN, { p: [q * 0.136, 0.011, -0.0085], r: [0, 0, PI / 2] }, 16);
      P.beam([q * 0.02, -0.055, 0.006], [q * 0.028, -0.168, 0.002], 0.014, 0.014, 0.005, SATIN);
    }
    P.beam([0, -0.05, 0.008], [0, -0.17, 0.004], 0.032, 0.012, 0.005, PAD); this.wheelMat = cabinMat(this.wm); sw.add(P.mesh(this.wheelMat));
    const face = (x, y, z, r = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI, r)), V(1, 1, 1));
    this._panel(0.036, 0.009, 200, 50, face(0, -0.032, -0.0266), (g, e, w, h) => { g.fillStyle = '#26282b'; g.fillRect(0, 0, w, h); g.fillStyle = '#131415'; g.font = font(32, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AIRBAG', w / 2, h / 2 + 1); void e; }, this.wm, sw);
    for (const q of [1, -1]) this._panel(0.032, 0.03, 256, 240, face(q * 0.11, 0.0114, -0.0087, q * 0.03), (g, e, w, h) => { g.fillStyle = '#0d0f11'; g.fillRect(0, 0, w, h); for (const c of [g, e]) { c.fillStyle = c === g ? '#ccd3d7' : '#828c92'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(58, 700); (q > 0 ? ['CRUISE', 'SET'] : ['◂ ▸', 'OK']).forEach((t, i) => c.fillText(t, w / 2, 66 + i * 112, w - 20)); } }, this.wm, sw);
    const Q = new Parts(), F = new THREE.Matrix4().compose(piv.position, piv.quaternion, V(1, 1, 1)); for (const q of [1, -1]) { Q.beam([q * 0.045, 0.022, 0.075], [q * 0.17, 0.045, 0.058], 0.011, 0.015, 0.005, BLACK, [0, 1, 0]); Q.box(0.045, 0.018, 0.022, 0.007, LOW, { p: [q * 0.185, 0.048, 0.056] }); Q.box(0.02, 0.06, 0.006, 0.003, SATIN, { p: [q * 0.118, 0.048, 0.03], r: [0, 0, q * -0.3] }); } Q.box(0.11, 0.1, 0.14, 0.026, BLACK, { p: [0, -0.008, 0.13] }); for (const g of Q.list) g.applyMatrix4(F); this.g.add(Q.mesh(cabinMat()));
  }

  _glass() {
    const B = PANE.b + 0.02, L = PL, w = 1024, h = 720, [c, g] = canvas(w, h), X = (x) => ((x + B) / (2 * B)) * w, Y = (y) => h - (y / L) * h, path = (m) => { g.beginPath(); g.moveTo(X(-PANE.b - 0.02 + m), Y(m)); g.lineTo(X(PANE.b + 0.02 - m), Y(m)); g.lineTo(X(PANE.t + 0.02 - m), Y(L - m)); g.lineTo(X(-PANE.t - 0.02 + m), Y(L - m)); g.closePath(); };
    g.fillStyle = '#060708'; path(0); g.fill(); g.globalCompositeOperation = 'destination-out'; path(0.034); g.fill(); g.globalCompositeOperation = 'source-over'; const gr = g.createLinearGradient(0, Y(L), 0, Y(L - 0.15)); gr.addColorStop(0, 'rgba(18,40,52,.6)'); gr.addColorStop(1, 'rgba(18,40,52,0)'); g.fillStyle = gr; g.save(); path(0.02); g.clip(); g.fillRect(0, 0, w, h * 0.17); g.restore();
    for (let k = 0; k < 14; k++) { path(0.033 + k * 0.0014); g.strokeStyle = `rgba(6,7,8,${0.62 * Math.pow(1 - k / 14, 1.6)})`; g.lineWidth = 1.6; g.stroke(); } g.fillStyle = '#060708'; g.beginPath(); g.roundRect(X(-0.075), Y(L), X(0.075) - X(-0.075), 130, 14); g.fill();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * B, L), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.set(0, L / 2, 0.01); m.renderOrder = 7; this.frit = m;
  }

  _mirrors() {
    const P = new Parts(), [mx, my, mz] = MIRROR.mid, mid = () => frame(mx, my, mz, 0.3, -0.06); P.box(0.252, 0.072, 0.026, 0.012, BLACK, { p: [0, 0, -0.008], f: mid() }); P.cyl(0.008, 0.01, 0.075, BLACK, { p: [0, my + 0.03, mz + 0.045], r: [0.9, 0] }, 12); P.box(0.09, 0.035, 0.1, 0.014, BLACK, { p: [0, 1.362, 0.56], r: [0.47, 0] });
    { const f = frame(-0.1, 1.345, 0.56, 0, 0); P.box(0.06, 0.036, 0.045, 0.01, RUB, { p: [0, 0, 0], f }); P.cyl(0.011, 0.012, 0.02, PIANO, { p: [0, -0.002, -0.028], r: [PI / 2, 0], f }, 20); P.box(0.005, 0.005, 0.003, 0.001, C(0xff4632, 0.2, 0), { p: [0.02, 0.008, 0.0235], f }); } // fedélzeti kamera
    for (const s of [1, -1]) { const k = s > 0 ? 'left' : 'right', F = () => frame(...MIRROR[k], MYAW[k], 0.02); P.box(0.215, 0.15, 0.075, 0.034, WHITE, { p: [0, 0, -0.008], f: F() }); P.box(0.198, 0.134, 0.01, 0.005, GAP, { p: [0, 0, 0.0275], f: F() }); P.beam([s * 0.79, 0.965, MIRROR[k][2] - 0.02], [s * 0.9, 0.985, MIRROR[k][2]], 0.05, 0.03, 0.012, BLACK, [0, 0, 1]); }
    this.g.add(P.mesh(cabinMat())); this.mirrorMats = {};
    const add = (k, w, h, f, z) => { const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); const m = new THREE.Mesh(p, (this.mirrorMats[k] = new THREE.MeshBasicMaterial({ color: 0x55606a }))); m.applyMatrix4(f.multiply(new THREE.Matrix4().makeTranslation(0, 0, z))); m.frustumCulled = false; this.g.add(m); }; // vízszintesen tükrözött kép
    add('mid', 0.234, 0.0561, mid(), 0.0058); for (const k of ['left', 'right']) add(k, 0.186, 0.1225, frame(...MIRROR[k], MYAW[k], 0.02), 0.0332);
  }

  update(dt, s) { super.update(dt, s); this.padMat.color.copy(this.dashMat.color); }
}
