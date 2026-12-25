// Baleseti helyszínek: minden esettípushoz a hozzá illő sérült, tanúk és tárgyak (karambolnál roncsok, biciklisnél kerékpár, …).
import { human, person, V } from './people.js';
import { Scene, PROPS, debris, bicycle, escooter, motorbike } from './kellek.js';

const pick = (a) => a[(Math.random() * a.length) | 0], rnd = (a, b) => a + Math.random() * (b - a);
const CARS = [0x8f959a, 0xb4babe, 0x234a80, 0x94161d, 0x1a1d21, 0xeff1f1, 0x3f5c49], TOPS = [0x9c3b34, 0x3d6b8c, 0x6f7d3c, 0xd0b48a, 0x5b4a78, 0xe4e1d8, 0x2f7a5a], PANTS = [0x39424d, 0x2a3550, 0x4a4038, 0x6a6f76];
/** Mennyi szabad úthossz kell a beteg után (m), és a helyszín kelléke. */
export const NEED = { karambol: 34, kamion: 44, borult: 32, gyalogos: 26, bicikli: 26, motor: 28 };

/** f: az eset helyi rendszere: at(s, lat) → világpont az úton (s előre a menetirányban, lat jobbra), hd: az út iránya, half: fél útszélesség. */
export function buildScene(parent, fleet, world, job) {
  const { net } = world, e = job.e, s0 = job.dir === 1 ? job.s : e.len - job.s, half = e.spec.half, walk = e.spec.walk, side = half + (walk ? 1.5 : 2.2), at = (s, lat) => { const p = net.pose(e, job.dir, Math.min(e.len - 1, Math.max(1, s0 + s)), lat); return [p.x, p.z, Math.atan2(p.tx, p.tz)]; };
  const S = new Scene(parent, fleet, job.px, job.py, job.pz, (x, z, y) => world.ground(x, z, y)), hd = job.hd, k = job.scene, folk = [];
  const male = /férfi|fiú/.test(job.who), age = parseInt(job.who, 10), old = age > 60, kid = job.child, sc = kid ? (age < 5 ? 0.6 : 0.77) : 1;
  const look = { female: !male, old, child: kid, top: pick(TOPS), pants: pick(PANTS), hair: old ? 0xbdbcb6 : pick([0x3b2a1e, 0x1e1712, 0x7b5630, 0xa67c48]), skin: pick([0xd9a582, 0xe3b392, 0xc89470]), beard: male && !kid && Math.random() < 0.35, long: Math.random() < 0.4 };
  // a sérült az úttesttől jobbra, a járdán vagy a padkán fekszik vagy ül
  const victim = (pose, o = {}, x = 0, z = 0, ry = 0, dy = 0) => { const g = human({ ...look, ...o, pose }); g.scale.setScalar(sc); const p = at(z, side + x); S.put(g, p[0], p[1], p[2] + ry, { dy: 0.012 + dy }); g.scale.setScalar(sc); S.victim = g; return g; };
  const obj = (o, z, x, ry = 0, q = {}) => { const p = at(z, side + x); return S.put(o, p[0], p[1], p[2] + ry, q); }, road = (o, z, lat, ry = 0, q = {}) => { const p = at(z, lat); return S.put(o, p[0], p[1], p[2] + ry, q); };
  const man = (o, z, x, ry, pose) => { const g = pose ? human({ ...o, pose }) : person(o); obj(g, z, x, ry); folk.push(g); return g; };
  const rl = (w) => half - w / 2 - 0.35, lane = Math.max(e.spec.lanes[e.spec.lanes.length - 1], 0.6), car = (type, color, s, lat, dh, o) => { const p = at(s, lat); return S.car(type, color, p[0], p[1], p[2] + dh, o); };
  const helper = { top: 0x2f7a5a, pants: 0x34404f, hair: 0x5b3a20, long: true }, caller = { top: 0xb3823a, pants: 0x3a3f4a, hair: 0x1d1612, female: true, jacket: 0x39465a };
  let blood = false;
  if (k === 'karambol' || k === 'kamion' || k === 'borult') {
    victim(pick(['hanyatt', 'labtoro']), { wound: { fej: 1 } }, 0, 0, rnd(-0.3, 0.3)); blood = true; const c1 = pick(CARS), c2 = pick(CARS), t1 = pick(['hatch', 'sedan', 'estate']), t2 = pick(['suv', 'sedan', 'hatch']);
    if (k === 'karambol') { car(t1, c1, 12, lane - 0.2, 0.5, { hits: [{ k: 'orr', d: 0.78, off: 0.5, side: 1 }], seed: 3, flat: 2, lost: Math.random() < 0.4 ? 2 : -1 }); car(t2, c2, 17.4, lane + 0.1, 2.75, { hits: [{ k: 'orr', d: 0.7, off: 0.55, side: 1 }, { k: 'oldal', side: 1, d: 0.3, z: 0.6 }], seed: 8, flat: 3 }); if (Math.random() < 0.6) car(pick(['city', 'hatch', 'taxi']), t1 === 'taxi' ? 0xffc400 : pick(CARS), 24, lane, 0.05, { hits: [{ k: 'far', d: 0.45, off: 0.3, side: 1 }], crack: false, seed: 5 }); }
    else if (k === 'kamion') { car('truck', 0xf0f1ef, 20.5, lane - 0.1, 0.1, { hits: [{ k: 'far', d: 0.25 }], crack: false, seed: 4 }); car(t1, c1, 12.6, lane - 0.15, -0.12, { hits: [{ k: 'orr', d: 1.05 }, { k: 'teto', d: 0.16 }], seed: 9, flat: 2 }); }
    else { car(t1, c1, 13, lane - 0.3, 0.85, { roll: Math.PI, hits: [{ k: 'teto', d: 0.3 }, { k: 'oldal', side: 1, d: 0.35, z: 0.5 }], seed: 6, hazard: false }); }
    const m = at(14.4, lane - 0.2); for (const [col, R, n] of [[c1, 3.1, 130], [c2, 2.2, 60]]) S.put(debris((Math.random() * 99) | 0, col, n, R), m[0] + rnd(-0.4, 0.4), m[1] + rnd(-0.4, 0.4), rnd(0, 6)); S.mark('olaj', 2.3, 2.9, m[0], m[1], 0.4); S.mark('viz', 3.2, 2.4, ...at(12.2, lane + 0.4)); { const p = at(3.4, lane - 1.0), q = at(3.4, lane + 0.5); S.mark('fek', 0.24, 13, p[0], p[1], p[2] + 3.1416); S.mark('fek', 0.24, 13, q[0], q[1], q[2] + 3.1416); }
    { const p = at(k === 'borult' ? 13 : 13.6, lane); S.smoke(p[0], p[1], 0.8, k === 'borult'); } road(PROPS.haromszog(), -9, lane, Math.PI); obj(PROPS.oltoKeszulek(), 8.6, -0.6); obj(PROPS.taska(0x31383f), 1.9, 0.5, 0.4);
    man(helper, -0.45, -0.82, -1.57, 'terdel'); man(caller, 2.9, 0.6, -2.4, 'telefon'); man({ top: 0x7d8790, pants: 0x2b2f36, hair: 0x2a2018, beard: true }, 6.6, 0.1, -2.7); man({ ...helper, top: 0xd6c9a8, female: true, hair: 0x9a6a35, wound: { konyok: 1 } }, 8.4, 1.0, -2.0, 'ul');
    if (half > 5.5 || !e.ow) { const p = at(33, Math.min(lane + 0.2, rl(1.9))); if (s0 + 38 < e.len - 8) S.police(p[0], p[1], p[2] + 3.4); }
  } else if (k === 'gyalogos') {
    victim('labtoro', { wound: { fej: 1, terd: 1 } }, 0, 0, 0.35); blood = true; const c1 = pick(CARS); car(pick(['sedan', 'suv', 'estate']), c1, 11, lane, -0.09, { hits: [{ k: 'orr', d: 0.2, off: 0.8, side: -1 }, { k: 'teto', d: 0.03 }], seed: 2 });
    for (const w of [-0.76, 0.76]) { const p = at(4.4, lane + w); S.mark('fek', 0.22, 9.5, p[0], p[1], p[2] + 3.1416); } S.put(debris(4, 0x2a2c2e, 45, 1.3), ...at(8.2, lane + 0.5)); road(PROPS.cipo(), 6.5, half - 0.6, 1.1); road(PROPS.cipo(), 3.2, half - 1.3, 2.4, { rz: 1.5, dy: 0.04 }); obj(PROPS.szatyor(), 2.1, 0.2, 0.8); road(PROPS.haromszog(), -9, lane, Math.PI);
    man(helper, -0.45, -0.82, -1.57, 'terdel'); man(caller, 2.8, 0.7, -2.4, 'telefon'); man({ top: 0x8a2f2a, pants: 0x2b2f36, hair: 0x2a2018 }, 7.2, -0.2, -2.6);
  } else if (k === 'bicikli') {
    victim('labtoro', { helmet: pick([0xe8eaeb, 0xc8261e, 0x2a6fb8]), wound: { konyok: 1, terd: 1 }, shorts: true, pants: 0x1d2024, shoe: 0xdfe0de }, 0, 0, 0.3); blood = true; const p = at(4.6, half - 1.0); S.put(bicycle(pick([0x1f6f8b, 0xb3261e, 0x2f6b3c, 0x23272b]), 0.075, look.female), p[0], p[1], p[2] + 0.9, { rz: 1.44, dy: 0.05 });
    car(pick(['hatch', 'city', 'suv']), pick(CARS), 11.5, lane - 0.1, -0.1, { hits: [{ k: 'orr', d: 0.16, off: 0.7, side: -1 }, { k: 'oldal', side: -1, d: 0.14, z: 1.3, len: 0.6 }], crack: false, seed: 7 }); S.put(debris(9, 0x23272b, 28, 1.0), ...at(7.4, half - 1.2)); { const q = at(5.5, lane - 0.7); S.mark('fek', 0.2, 7, q[0], q[1], q[2] + 3.1416); } obj(PROPS.taska(0x3c4a34), 1.8, 0.4, 0.5);
    man(helper, -0.45, -0.82, -1.57, 'terdel'); man(caller, 2.9, 0.6, -2.4, 'telefon');
  } else if (k === 'motor') {
    victim('hanyatt', { helmet: 0x1b1d20, long: true, top: 0x202326, pants: 0x24282d, wound: { terd: 1 } }, 0, 0, 0.25); blood = true; const p = at(5.6, half - 1.5); S.put(motorbike(pick([0xb3161c, 0x1c57a5, 0x2a2d30])), p[0], p[1], p[2] + 0.7, { rz: 1.32, dy: 0.13 }); S.solid(p[0], p[1], 0.95, 0.5, p[2] + 0.7);
    car(pick(['van', 'suv', 'sedan']), pick(CARS), 13, lane - 0.2, 0.35, { hits: [{ k: 'oldal', side: -1, d: 0.4, z: 0.4, len: 0.7 }], crack: false, seed: 12 }); S.put(debris(17, 0xb3161c, 80, 2.0), ...at(8.4, half - 1.6)); S.mark('olaj', 1.3, 1.7, ...at(5.2, half - 1.4)); { const q = at(1.5, half - 1.9); S.mark('fek', 0.16, 9, q[0], q[1], q[2] + 3.05); } road(PROPS.haromszog(), -9, lane, Math.PI);
    man(helper, -0.45, -0.82, -1.57, 'terdel'); man(caller, 2.9, 0.6, -2.4, 'telefon'); man({ top: 0x3c4b66, pants: 0x2b2f36, hair: 0x2a2018 }, 8, 0, -2.5);
  } else if (k === 'roller') {
    victim('oldalt', { wound: { fej: 1, konyok: 1 } }, 0, 0, 0.2); blood = true; obj(escooter(pick([0x39c26a, 0x2c2f31, 0xe0a100])), 2.6, -0.5, 1.1, { rz: 1.5, dy: 0.08 }); obj(PROPS.cipo(), 1.7, 0.5, 2.2); man(helper, -0.45, -0.85, -1.57, 'guggol'); man(caller, 2.7, 1.0, -2.4, 'telefon');
  } else if (k === 'letra') {
    victim('hanyatt', { top: 0x3f6fae, pants: 0x2f4468, long: true, cap: 0xe8b21c }, 0, 0, 0.2); obj(PROPS.letra(), 1.4, 1.25, 0.16); obj(PROPS.vodor(), 2.6, 0.2, 0, { rz: 1.5, dy: 0.12 }); { const p = at(3.1, side + 0.15); S.mark('viz', 1.2, 1.4, p[0], p[1], 0.3); } obj(PROPS.szerszam(), -1.9, 0.7, 0.4); man({ ...helper, top: 0x3f6fae, pants: 0x2f4468, cap: 0xe8b21c }, -0.45, -0.85, -1.57, 'guggol'); man(caller, 2.9, 0.4, -2.4, 'telefon');
  } else if (k === 'idos') {
    victim('oldalt', { top: 0x7d6f88, pants: 0x55504a, skirt: male ? null : 0x5d5663, long: true, jacket: male ? 0x6b6252 : 0x8a7f93 }, 0, 0, 0.1); obj(PROPS.bot(), 0.6, -0.95, 0.5); obj(PROPS.szatyor(), 1.9, 0.1, 0.6); man({ ...helper, female: true, hair: 0x7b5630, top: 0xa84a5f }, -0.45, -0.95, -1.57, 'guggol'); man(caller, 2.8, 0.8, -2.4, 'telefon');
  } else if (k === 'mell' || k === 'legzes' || k === 'kismama') {
    obj(PROPS.pad(), 0, 0.25, 1.5708); { const p = at(0, side + 0.3); S.solid(p[0], p[1], 0.35, 0.85, p[2]); } victim(k === 'kismama' ? 'padhas' : 'pad', { belly: k === 'kismama', long: k !== 'legzes', pants: k === 'kismama' ? 0x3e5c74 : look.pants }, 0.28, 0, 1.5708); obj(PROPS.taska(), 0.7, -0.45, 0.9); man({ ...helper, jacket: 0x46505c, top: 0xdcd8cc }, 0.25, -0.85, 1.2, 'guggol'); man(caller, 2.4, 0.4, -2.4, 'telefon');
  } else if (k === 'boka') { victim('boka', { wound: { terd: 1 } }, 0.2, 0, 1.4); obj(PROPS.taska(0x2d5a63), 0.9, 0.4, 0.4); obj(PROPS.cipo(), 0.5, -0.7, 0.9); man({ ...helper, female: true, hair: 0x2a1d15 }, 1.0, 0.5, -2.2, 'guggol'); man(caller, 2.6, 0.2, -2.4, 'telefon');
  } else if (k === 'jatszoter') { victim('oldalt', { wound: { konyok: 1 }, shorts: true, top: 0xe3a51c, pants: 0x2d4a7a }, 0, 0, 0.1); obj(PROPS.maszoka(), 3.6, 1.2, 0); { const p = at(3.6, side + 1.2); S.solid(p[0], p[1], 0.95, 0.65, p[2]); } man({ ...helper, female: true, hair: 0x7b5630, top: 0xb7606a }, -0.45, -0.8, -1.57, 'guggol'); man(caller, 1.6, -0.4, -2.2, 'telefon');
  } else { victim(kid ? 'hordagy' : pick(['hanyatt', 'oldalt']), kid ? { top: 0x9cc7dd, pants: 0xd9dfe6 } : {}, 0, 0, rnd(-0.3, 0.3)); obj(PROPS.taska(), 1.3, 0.5, 0.5); man({ ...helper, female: kid, hair: kid ? 0x6b4526 : 0x5b3a20 }, -0.45, -0.85 * (kid ? 0.8 : 1), -1.57, 'terdel'); man(caller, 2.6, 0.6, -2.4, 'telefon'); }
  if (blood) { const p = at(-0.75, side + 0.12); S.mark('ver', 0.55, 0.45, p[0], p[1], 0.6); }
  // integető járókelő: ő jelzi a mentőnek, hol álljon meg
  const w = at(-2.6, side - 0.9); S.waver = person({ top: 0xd8b02a, pants: 0x39424d, hair: 0x3b2a1e, long: true }); S.put(S.waver, w[0], w[1], hd + Math.PI); void folk; void V; return S;
}
