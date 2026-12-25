// A kicsinyített Magyarország adatai: vetítés, országhatár, folyók, hegyek, városok, utak, vasutak.
// Koordináták: x = kelet, z = dél, y = magasság; Budapest (Lánchíd, pesti hídfő) van a középpontban.
import { BP } from '../terkep.js';
import { BP_WORLD, BP_HOSPITALS, BP_STATION, BP_TRAMS } from './bpadat.js';

const K = 3200, S0 = 150;
/** Földrajzi koordináta → játékvilág. "Halszem" vetítés: Budapest környéke fel van nagyítva. */
export function project(lon, lat) {
  const x = (lon - 19.04) * 1000, z = -(lat - 47.5) * 1475;
  const r = Math.hypot(x, z);
  const f = 1 + K / (r + S0);
  return [x * f, z * f];
}
const P = (list) => list.map((p) => (p.length === 3 ? [p[0], p[1]] : project(p[0], p[1])));
// a hármas ([x, z, 1]) közvetlen világkoordináta

/** A főváros 1:1-ben marad, azon kívül egyre nagyobbak a távolságok (országos nagyítás). */
const WIDE0 = 1750, WIDE = 0.24;
export function widen(x, z) { const r = Math.hypot(x, z); if (r <= WIDE0) return [x, z]; const f = (r + WIDE * (r - WIDE0)) / r; return [x * f, z * f]; }

export const WORLD = BP ? BP_WORLD : { minX: -7200, maxX: 8480, minZ: -4960, maxZ: 6880, cell: 10 };

const BORDER_ = P([
  [16.11, 46.87], [16.45, 47.05], [16.48, 47.4], [16.7, 47.55], [16.42, 47.67], [16.7, 47.75], [17.05, 47.72],
  [17.12, 48.02], [17.5, 47.9], [17.85, 47.79], [18.1, 47.79], [-3100, -2380, 1], [-2760, -3080, 1], [-2300, -3430, 1],
  [-1800, -3590, 1], [-1300, -3650, 1], [-900, -3820, 1], [-450, -3960, 1], [200, -4030, 1], [1000, -3960, 1],
  [19.65, 48.27], [19.9, 48.18], [20.1, 48.24], [20.3, 48.3], [20.5, 48.51], [20.85, 48.6], [21.2, 48.56], [21.6, 48.55], [21.73, 48.37],
  [22.15, 48.43], [22.3, 48.26], [22.65, 48.12], [22.89, 47.95], [22.45, 47.76], [22.0, 47.46], [21.72, 47.04], [21.35, 46.6], [21.2, 46.28],
  [20.75, 46.2], [20.26, 46.08], [19.6, 46.14], [19.1, 45.98], [18.83, 45.86], [18.4, 45.74], [17.65, 45.8],
  [17.3, 45.95], [-4750, 4180, 1], [-5400, 4020, 1], [-5650, 3400, 1], [-5830, 2650, 1],
]);

export const RIVERS = [
  {
    name: 'Duna', bed: -7,
    pts: P([
      [16.9, 48.25], [17.1, 48.06], [17.5, 47.87], [17.85, 47.77], [18.1, 47.77], [-3020, -2340, 1], [-2660, -2990, 1], [-2240, -3320, 1],
      [-1760, -3490, 1], [-1280, -3520, 1], [-860, -3640, 1], [-460, -3620, 1], [-230, -3430, 1], [-185, -3150, 1], [-200, -2850, 1], [-270, -2520, 1],
      [-330, -2230, 1], [-340, -1900, 1], [-340, -1500, 1], [-340, -1000, 1], [-340, -500, 1], [-340, 0, 1], [-340, 500, 1], [-340, 950, 1],
      [-365, 1130, 1], [-430, 1270, 1], [-540, 1420, 1], [-660, 1580, 1], [-740, 1760, 1], [-765, 1980, 1], [-740, 2300, 1], [-660, 2700, 1],
      [-560, 3050, 1], [-470, 3350, 1], [-430, 3600, 1], [-440, 4000, 1], [-560, 4450, 1], [-600, 4900, 1], [-560, 5400, 1], [-560, 6000, 1],
    ]),
    hw: [55, 55, 58, 60, 62, 66, 70, 74, 76, 78, 78, 78, 78, 80, 82, 84, 85, 85, 85, 85, 85, 85, 85, 85, 80, 78, 80, 84, 85, 85, 85, 85, 86, 88, 90, 90, 90, 90, 90, 90],
  },
  { name: 'Szentendrei-Duna', bed: -4, pts: [[-700, -3610], [-655, -3420], [-645, -3200], [-625, -2950], [-590, -2700], [-500, -2450], [-370, -2270]], hw: [36, 36, 36, 36, 36, 36, 40] },
  { name: 'Ráckevei-Duna', bed: -4, pts: [[-385, 1190], [-335, 1320], [-305, 1470], [-290, 1700], [-270, 2050], [-270, 2400], [-330, 2750], [-440, 3020], [-540, 3160]], hw: [34, 30, 30, 30, 30, 30, 32, 34, 40] },
  {
    name: 'Tisza', bed: -5,
    pts: P([
      [22.7, 48.05], [22.35, 48.3], [21.95, 48.32], [21.6, 48.22], [21.38, 48.1], [21.1, 47.92], [20.85, 47.68], [20.62, 47.45],
      [20.3, 47.24], [20.25, 47.05], [20.1, 46.8], [20.22, 46.5], [20.22, 46.25], [20.12, 46.05], [20.1, 45.85],
    ]),
    hw: [30, 32, 34, 36, 38, 38, 40, 40, 42, 42, 44, 44, 46, 46, 46],
  },
  { name: 'Balaton', bed: -4, lake: true, pts: [[-4660, 3200], [-4330, 3030], [-3930, 2830], [-3520, 2620], [-3130, 2430]], hw: [80, 125, 160, 170, 85] },
  { name: 'Velencei-tó', bed: -3, lake: true, pts: [[-2170, 1750], [-2350, 1680]], hw: [42, 36] },
  { name: 'Tisza-tó', bed: -3, lake: true, pts: P([[20.68, 47.52], [20.74, 47.6]]), hw: [80, 70] },
];

/** Hegyek: [x, z, rx, rz, magasság, elfordulás, érdesség] */
const H = (lon, lat, rx, rz, h, rot = 0, rough = 0.5) => [...project(lon, lat), rx, rz, h, rot, rough];
export const HILLS = [
  // Budapest
  [-572, -150, 66, 190, 40, 0, 0.05], // Várhegy
  [-602, 246, 80, 76, 62, 0, 0.1],    // Gellért-hegy
  [-1420, -250, 270, 320, 185, 0, 0.35], // János-hegy
  [-1240, 80, 230, 190, 85, 0, 0.3],  // Széchenyi-hegy
  [-1010, -870, 190, 130, 125, 0.3, 0.35], // Hármashatár-hegy
  [-1010, 415, 90, 75, 45, 0, 0.2],   // Sas-hegy
  [-1700, -690, 210, 170, 110, 0.1, 0.5], // Budai-hegység nyugati része
  [-1480, -1010, 200, 150, 120, 0.2, 0.5], // Remete-hegy
  [960, 440, 230, 190, 15, 0.3, 0.1], // Kőbányai-domb
  // Budapest környéke
  [-1080, -1690, 120, 230, 78, 0, 0.35], // Ürömi-hegy
  [-1540, -2130, 230, 200, 150, 0.2, 0.5], // Nagy-Kevély
  [-1990, -2500, 340, 290, 240, 0, 0.35], // Pilis, Dobogókő
  [-1500, -2960, 150, 140, 105, 0, 0.4], // Kő-hegy
  [-1235, -3125, 130, 105, 72, 0, 0.1], // Visegrádi Várhegy
  [-1850, -3080, 260, 190, 120, 0.1, 0.5], // Visegrádi-hegység
  [-1960, 180, 170, 150, 70, 0, 0.4], // Budaörsi kopárok
  [-2350, 1250, 220, 180, 70, 0, 0.4], [-1700, 2050, 260, 150, 36, 0, 0.3], // Etyeki-dombok, Érd
  [1900, -780, 330, 230, 62, -0.4, 0.4], [2650, -640, 330, 230, 74, 0.2, 0.4], [1350, -2050, 330, 200, 70, 0.3, 0.4], // Gödöllői-dombság
  [500, -3380, 200, 150, 150, 0, 0.5], [1000, -2950, 420, 250, 90, 0.1, 0.5], // Naszály, Cserhát
  [-1180, 5110, 95, 140, 66, 0, 0.1], // Geresdi-dombság (M6 alagút)
  // Ország
  H(18.95, 48.0, 260, 190, 170), H(19.42, 48.0, 360, 260, 105),
  H(19.96, 47.92, 390, 250, 330, 0, 0.45), // Mátra
  H(20.52, 48.12, 400, 260, 270, -0.2, 0.5), // Bükk
  H(21.4, 48.38, 260, 300, 200, 0.2, 0.6), // Zemplén
  [-3020, 520, 330, 330, 150, -0.5, 0.5], // Vértes
  H(18.55, 47.7, 230, 180, 110), H(17.75, 47.27, 520, 290, 200, -0.25, 0.5), // Gerecse, Bakony
  H(18.2, 46.21, 400, 170, 235, 0, 0.45), // Mecsek
  H(16.42, 47.38, 230, 170, 160), [-4490, 2760, 62, 62, 95, 0, 0.1], [-4300, 2700, 55, 55, 78, 0, 0.1], // Kőszeg, Badacsony, Szent György-hegy
  H(16.7, 46.65, 400, 320, 60), H(17.7, 46.6, 600, 280, 52), H(20.6, 48.45, 320, 150, 120), H(19.8, 48.2, 300, 150, 90),
];

/** Városok. nx×nz utcarács, sp: utcaköz, st: beépítés jellege, j: az elkerülő út csomópontjának eltolása.
 *  zone: 'bp' fővárosi kerület, 'near' Budapest környéke, különben távoli vidék. */
const TOWNS_ = [
  // ── Budapest külső kerületei ──
  { id: 'csillag', name: 'Csillaghegy', zone: 'bp', c: [-815, -1700], nx: 3, nz: 3, sp: 106, rot: 0.03, st: 'house' },
  { id: 'bekas', name: 'Békásmegyer', zone: 'bp', c: [-835, -2060], nx: 2, nz: 2, sp: 116, rot: 0.05, st: 'panel' },
  { id: 'ujpalota', name: 'Újpalota', zone: 'bp', c: [1177, -1190], nx: 2, nz: 3, sp: 112, rot: 0.75, st: 'panel' },
  { id: 'kaposzta', name: 'Káposztásmegyer', zone: 'bp', c: [60, -1800], nx: 2, nz: 2, sp: 112, rot: 0.1, st: 'panel' },
  { id: 'rakoske', name: 'Rákoskeresztúr', zone: 'bp', c: [1600, -20], nx: 2, nz: 3, sp: 110, rot: 0.02, st: 'house' },
  { id: 'lorinc', name: 'Pestszentlőrinc', zone: 'bp', c: [1290, 1040], nx: 3, nz: 2, sp: 110, rot: -0.92, st: 'house' },
  { id: 'csepel', name: 'Csepel', zone: 'bp', c: [-470, 1720], nx: 2, nz: 3, sp: 112, rot: 0.02, st: 'panel' },
  { id: 'budafok', name: 'Budafok', zone: 'bp', c: [-1010, 1270], nx: 2, nz: 2, sp: 104, rot: 0.35, st: 'house' },
  // ── Budapest környéke ──
  { id: 'urom', name: 'Üröm', zone: 'near', c: [-1340, -1700], nx: 2, nz: 3, sp: 106, rot: 0.12, st: 'house' },
  { id: 'kalasz', name: 'Budakalász', zone: 'near', c: [-1030, -2390], nx: 2, nz: 2, sp: 110, rot: 0.25, st: 'house' },
  { id: 'pomaz', name: 'Pomáz', zone: 'near', c: [-1450, -2610], nx: 3, nz: 3, sp: 106, rot: -0.1, st: 'house' },
  { id: 'szentendre', name: 'Szentendre', zone: 'near', c: [-900, -2930], nx: 3, nz: 3, sp: 106, rot: 0.08, st: 'old' },
  { id: 'visegrad', name: 'Visegrád', zone: 'near', c: [-1230, -3338], nx: 3, nz: 2, sp: 86, rot: 0.02, st: 'house' },
  { id: 'solymar', name: 'Solymár', zone: 'near', c: [-1740, -1240], nx: 2, nz: 2, sp: 108, rot: 0.2, st: 'house' },
  { id: 'vorosvar', name: 'Pilisvörösvár', zone: 'near', c: [-2020, -1780], nx: 3, nz: 2, sp: 108, rot: 0.7, st: 'house' },
  { id: 'budakeszi', name: 'Budakeszi', zone: 'near', c: [-1960, -240], nx: 2, nz: 3, sp: 106, rot: -0.1, st: 'house' },
  { id: 'budaors', name: 'Budaörs', zone: 'near', c: [-1790, 470], nx: 3, nz: 2, sp: 112, rot: 0.08, st: 'panel' },
  { id: 'torokbalint', name: 'Törökbálint', zone: 'near', c: [-1930, 1010], nx: 2, nz: 2, sp: 106, rot: 0.2, st: 'house' },
  { id: 'erd', name: 'Érd', zone: 'near', c: [-1500, 1720], nx: 3, nz: 3, sp: 110, rot: 0.15, st: 'house' },
  { id: 'szigetszm', name: 'Szigetszentmiklós', zone: 'near', c: [-475, 2400], nx: 2, nz: 3, sp: 108, rot: 0.02, st: 'house' },
  { id: 'haraszti', name: 'Dunaharaszti', zone: 'near', c: [-60, 2440], nx: 2, nz: 2, sp: 106, rot: 0.0, st: 'house' },
  { id: 'vecses', name: 'Vecsés', zone: 'near', c: [1650, 1730], nx: 3, nz: 2, sp: 108, rot: 0.06, st: 'house' },
  { id: 'kistarcsa', name: 'Kistarcsa', zone: 'near', c: [2330, -380], nx: 2, nz: 3, sp: 108, rot: 0.2, st: 'house' },
  { id: 'godollo', name: 'Gödöllő', zone: 'near', c: [2560, -1140], nx: 3, nz: 3, sp: 112, rot: 0.2, st: 'house', j: [-90, -290] },
  { id: 'fot', name: 'Fót', zone: 'near', c: [1010, -2230], nx: 2, nz: 2, sp: 108, rot: 0.3, st: 'house' },
  { id: 'dunakeszi', name: 'Dunakeszi', zone: 'near', c: [290, -2480], nx: 2, nz: 3, sp: 110, rot: 0.05, st: 'panel' },
  { id: 'vac', name: 'Vác', zone: 'near', c: [100, -3280], nx: 2, nz: 3, sp: 110, rot: 0.08, st: 'old' },
  // ── vidék ──
  { id: 'esztergom', name: 'Esztergom', c: [-2330, -2920], nx: 3, nz: 2, sp: 115, rot: -0.65, st: 'old' },
  { id: 'gyor', name: 'Győr', c: project(17.63, 47.66), nx: 4, nz: 3, sp: 125, rot: 0.12, st: 'old', j: [20, 290] },
  { id: 'tatabanya', name: 'Tatabánya', c: project(18.4, 47.58), nx: 3, nz: 2, sp: 125, rot: -0.35, st: 'panel', j: [-60, 250] },
  { id: 'fehervar', name: 'Székesfehérvár', c: project(18.4, 47.18), nx: 4, nz: 3, sp: 125, rot: 0.2, st: 'old', j: [345, 45] },
  { id: 'veszprem', name: 'Veszprém', c: project(17.9, 47.1), nx: 3, nz: 3, sp: 120, rot: -0.15, st: 'old' },
  { id: 'fured', name: 'Balatonfüred', c: [-3970, 2420], nx: 3, nz: 2, sp: 108, rot: -0.46, st: 'house' },
  { id: 'keszthely', name: 'Keszthely', c: [-4920, 3080], nx: 2, nz: 3, sp: 110, rot: 0.3, st: 'old' },
  { id: 'siofok', name: 'Siófok', c: [-3190, 2830], nx: 4, nz: 2, sp: 112, rot: -0.46, st: 'house', j: [165, 300] },
  { id: 'fonyod', name: 'Fonyód', c: [-3990, 3215], nx: 3, nz: 2, sp: 110, rot: -0.46, st: 'house', j: [140, 275] },
  { id: 'szombathely', name: 'Szombathely', c: project(16.64, 47.22), nx: 3, nz: 3, sp: 120, rot: 0.1, st: 'old' },
  { id: 'zala', name: 'Zalaegerszeg', c: project(16.84, 46.84), nx: 3, nz: 2, sp: 120, rot: 0.3, st: 'panel' },
  { id: 'kanizsa', name: 'Nagykanizsa', c: [-4650, 3700], nx: 3, nz: 2, sp: 120, rot: -0.2, st: 'house', j: [70, -215] },
  { id: 'kaposvar', name: 'Kaposvár', c: project(17.79, 46.36), nx: 3, nz: 2, sp: 120, rot: 0.05, st: 'old' },
  { id: 'pecs', name: 'Pécs', c: project(18.23, 46.03), nx: 4, nz: 3, sp: 125, rot: 0.02, st: 'old', j: [330, 60] },
  { id: 'szekszard', name: 'Szekszárd', c: [-960, 4560], nx: 2, nz: 3, sp: 120, rot: 0.1, st: 'house', j: [170, 60] },
  { id: 'dunaujvaros', name: 'Dunaújváros', c: [-760, 3560], nx: 3, nz: 2, sp: 125, rot: 0.0, st: 'panel', j: [-210, 150] },
  { id: 'baja', name: 'Baja', c: [-250, 4830], nx: 2, nz: 3, sp: 115, rot: 0.1, st: 'old' },
  { id: 'kecskemet', name: 'Kecskemét', c: project(19.69, 46.9), nx: 3, nz: 3, sp: 125, rot: 0.3, st: 'old', j: [-290, -70] },
  { id: 'szeged', name: 'Szeged', c: [2370, 4430], nx: 4, nz: 3, sp: 125, rot: -0.1, st: 'old', j: [-310, -60] },
  { id: 'bekescsaba', name: 'Békéscsaba', c: project(21.09, 46.68), nx: 3, nz: 2, sp: 120, rot: 0.15, st: 'house' },
  { id: 'szolnok', name: 'Szolnok', c: project(20.06, 47.17), nx: 3, nz: 3, sp: 120, rot: 0.05, st: 'panel', j: [0, -290] },
  { id: 'jasz', name: 'Jászberény', c: project(19.92, 47.5), nx: 2, nz: 3, sp: 115, rot: 0.2, st: 'house' },
  { id: 'debrecen', name: 'Debrecen', c: project(21.62, 47.53), nx: 4, nz: 4, sp: 125, rot: 0.08, st: 'old', j: [-400, 30] },
  { id: 'nyiregyhaza', name: 'Nyíregyháza', c: project(21.72, 47.92), nx: 4, nz: 3, sp: 120, rot: -0.2, st: 'panel', j: [-130, 260] },
  { id: 'miskolc', name: 'Miskolc', c: project(20.86, 48.09), nx: 4, nz: 2, sp: 125, rot: -0.12, st: 'panel', j: [60, 215] },
  { id: 'eger', name: 'Eger', c: project(20.37, 47.87), nx: 3, nz: 3, sp: 115, rot: 0.25, st: 'old', j: [0, 300] },
  { id: 'gyongyos', name: 'Gyöngyös', c: project(19.93, 47.77), nx: 2, nz: 2, sp: 120, rot: 0.1, st: 'house', j: [0, 190] },
  { id: 'salgotarjan', name: 'Salgótarján', c: project(19.75, 48.09), nx: 2, nz: 3, sp: 115, rot: 0.2, st: 'panel' },
  { id: 'cegled', name: 'Cegléd', c: [2800, 2020], nx: 3, nz: 2, sp: 115, rot: 0.1, st: 'house', j: [-10, -285] },
  { id: 'sopron', name: 'Sopron', c: project(16.62, 47.66), nx: 3, nz: 2, sp: 115, rot: 0.1, st: 'old' },
];
export const townById = Object.fromEntries(TOWNS_.map((t) => [t.id, t]));

// ───────────────────────── Budapest csomópontjai ─────────────────────────
const CX = -225;
export const polar = (r, deg) => [CX + r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const N = {};
const R = { r1: 260, rm: 410, r2: 560, ro: 780, r3: 1000, r4: 1250, r5: 1600 };
const RAD = [-72, -50, -30, -10, 8, 26, 45, 66];
for (const [k, r] of Object.entries(R)) for (const a of RAD) N[`${k}${a}`] = polar(r, a);
for (const z of [-1600, -1250, -1000, -780, -560, -410, -260, -40, 110, 260, 410, 560, 780, 1000, 1250, 1600]) N[`p${z}`] = [CX, z];
for (const z of [-1000, -780, -560, -300, -40, 110, 260, 560, 780, 1000]) N[`b${z}`] = [-455, z];
Object.assign(N, {
  szell: [-705, -365], alagut: [-692, -40], taban: [-705, 118], bah: [-860, 335], moricz: [-655, 520],
  kelenfold: [-660, 1000], m1m7: [-1420, 740], janos: [-1010, -455], budagyongye: [-1180, -545], huvosvolgy: [-1330, -800],
  becsi1: [-640, -760], becsi2: [-765, -965], svab: [-1110, -60], normafa: [-1290, -215],
});
const NODES_ = N;

function arc(rk, a0, a1) {
  const r = R[rk], out = [];
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / 57.3 / 45));
  for (let i = 1; i < n; i++) out.push(polar(r, a0 + ((a1 - a0) * i) / n));
  return out;
}
/** Körút: a csomópontok közt pontosan a köríven fut. */
function ring(rk, first, angs, last) {
  const pts = [];
  let prev = null;
  if (first) { pts.push(first); prev = -90; }
  for (const a of angs) {
    if (prev !== null) pts.push(...arc(rk, prev, a));
    pts.push(`${rk}${a}`);
    prev = a;
  }
  if (last) { pts.push(...arc(rk, prev, 90)); pts.push(last); }
  return pts;
}
/** Szerpentin: n egyenes hajtűkanyarokkal összefűzve az a → b tengely mentén, ±amp kitéréssel. */
function serp([ax, az], [bx, bz], n, amp, side = 1) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, sp = L / n, r = sp / 2, out = [];
  const put = (al, lat) => out.push([ax + ux * al - uz * lat, az + uz * al + ux * lat]);
  for (let i = 0; i < n; i++) {
    const s = side * (i % 2 ? -1 : 1), al = (i + 0.5) * sp;
    if (i === 0) put(al * 0.8, s * amp * 0.25); else put(al, 0);
    if (i < n - 1) for (const th of [0, 0.785, 1.571, 2.356, 3.1416]) put(al + r - r * Math.cos(th), s * (amp + r * Math.sin(th)));
    else put(al + sp * 0.1, s * amp * 0.25);
  }
  return out;
}
const at = (r, a) => polar(r, a);

/** Utak: string = csomópont, [x,z] = vonalvezetési pont. */
const ROADS_ = [
  // Körutak (Pest)
  { c: 'tram', n: 'Kiskörút', p: ring('r1', 'p-260', [-50, -30, 8, 45], 'p260') },
  { c: 'street', n: 'Izabella utca', p: ring('rm', 'p-410', [-50, -30, -10, 8, 26, 45, 66], 'p410') },
  { c: 'tram', n: 'Szent István körút', p: ring('r2', 'p-560', [-72], null) },
  { c: 'tram', n: 'Teréz körút', p: ring('r2', null, [-72, -50, -30], null) },
  { c: 'tram', n: 'Erzsébet körút', p: ring('r2', null, [-30, -10, 8], null) },
  { c: 'tram', n: 'József körút', p: ring('r2', null, [8, 26, 45], null) },
  { c: 'tram', n: 'Ferenc körút', p: ring('r2', null, [45, 66], 'p560') },
  { c: 'avenue', n: 'Dózsa György út', p: ring('ro', 'p-780', [-72, -50, -30, -10, 8], null) },
  { c: 'avenue', n: 'Fiumei út', p: ring('ro', null, [8, 26, 45], null) },
  { c: 'avenue', n: 'Haller utca', p: ring('ro', null, [45, 66], 'p780') },
  { c: 'tram', n: 'Róbert Károly körút', p: ring('r3', 'p-1000', [-72, -50, -30], null) },
  { c: 'tram', n: 'Hungária körút', p: ring('r3', null, [-30, -10, 8, 26], null) },
  { c: 'tram', n: 'Könyves Kálmán körút', p: ring('r3', null, [26, 45, 66], 'p1000') },
  { c: 'street', n: 'Rákospatak utca', p: ring('r4', 'p-1250', [-72, -50, -30, -10, 8], null) },
  { c: 'street', n: 'Határ út', p: ring('r4', null, [8, 26, 45, 66], 'p1250') },
  { c: 'avenue', n: 'Szentmihályi út', p: ring('r5', 'p-1600', [-72, -50, -30], null) },
  { c: 'avenue', n: 'Fehér út', p: ring('r5', null, [-30, -10, 8], null) },
  { c: 'avenue', n: 'Kozma utca', p: ring('r5', null, [8, 26, 45], null) },
  { c: 'avenue', n: 'Nagykőrösi út', p: ring('r5', null, [45, 66], 'p1600') },
  // Sugárutak
  { c: 'avenue', n: 'Váci út', p: ['r2-72', 'ro-72', 'r3-72', 'r4-72', 'r5-72', '@m0m2'] },
  { c: 'avenue', n: 'Bajcsy-Zsilinszky út', p: ['r1-50', 'rm-50', 'r2-50'] },
  { c: 'avenue', n: 'Lehel utca', p: ['r2-50', 'ro-50', 'r3-50', 'r4-50'] },
  { c: 'avenue', n: 'Béke út', p: ['r4-50', 'r5-50'] },
  { c: 'avenue', n: 'Andrássy út', p: ['r1-30', 'rm-30', 'r2-30', 'ro-30'] },
  { c: 'avenue', n: 'Kós Károly sétány', p: ['ro-30', 'r3-30'] },
  { c: 'avenue', n: 'M3 bevezető', p: ['r3-30', 'r4-30', 'r5-30'] },
  { c: 'street', n: 'Dob utca', p: ['rm-10', 'r2-10'] },
  { c: 'street', n: 'Thököly út', p: ['r2-10', 'ro-10', 'r3-10', 'r4-10'] },
  { c: 'street', n: 'Csömöri út', p: ['r4-10', 'r5-10'] },
  { c: 'avenue', n: 'Rákóczi út', p: ['r18', 'rm8', 'r28', 'ro8'] },
  { c: 'avenue', n: 'Kerepesi út', p: ['ro8', 'r38', 'r48', 'r58', '@m03'] },
  { c: 'street', n: 'Népszínház utca', p: ['rm26', 'r226', 'ro26'] },
  { c: 'street', n: 'Kőbányai út', p: ['ro26', 'r326', 'r426'] },
  { c: 'street', n: 'Jászberényi út', p: ['r426', 'r526', '@m031'] },
  { c: 'avenue', n: 'Üllői út', p: ['r145', 'rm45', 'r245', 'ro45', 'r345', 'r445', 'r545'] },
  { c: 'avenue', n: 'Gyorsforgalmi út', p: ['r545', '@m0m4'] },
  { c: 'street', n: 'Mester utca', p: ['rm66', 'r266', 'ro66', 'r366', 'r466'] },
  { c: 'avenue', n: 'M5 bevezető', p: ['r466', 'r566'] },
  { c: 'street', n: 'Pesti út', p: ['@pe1', '@pe2'], at: { pe1: at(1250, 0), pe2: at(1600, 0) } },
  { c: 'street', n: 'Rákospalotai út', p: ['@pf1', '@pf2'], at: { pf1: at(1250, -40), pf2: at(1600, -40) } },
  { c: 'street', n: 'Maglódi út', p: ['@pg1', '@pg2'], at: { pg1: at(1250, 35), pg2: at(1600, 35) } },
  // Belváros
  { c: 'avenue', n: 'József Attila utca', p: ['p-40', 'r1-30'] },
  { c: 'avenue', n: 'Kossuth Lajos utca', p: ['p110', 'r18'] },
  { c: 'street', n: 'Petőfi Sándor utca', p: ['@pet1', [-110, 0], '@pet2'], at: { pet1: [-110, -233], pet2: [-110, 233] } },
  // Rakpartok
  { c: 'street', n: 'Népsziget út', p: ['p-1600', 'p-1250', 'p-1000'] },
  { c: 'street', n: 'Újpesti rakpart', p: ['p-1000', 'p-780', 'p-560'] },
  { c: 'street', n: 'Széchenyi rakpart', p: ['p-560', 'p-410', 'p-260', 'p-40'] },
  { c: 'street', n: 'Belgrád rakpart', p: ['p-40', 'p110', 'p260'] },
  { c: 'street', n: 'Közraktár utca', p: ['p260', 'p410', 'p560'] },
  { c: 'avenue', n: 'Soroksári út', p: ['p560', 'p780', 'p1000', 'p1250', 'p1600', [-190, 1830], '@m0m51'] },
  { c: 'street', n: 'Árpád fejedelem útja', p: ['b-1000', 'b-780', 'b-560'] },
  { c: 'street', n: 'Bem rakpart', p: ['b-560', 'b-300', 'b-40'] },
  { c: 'street', n: 'Várkert rakpart', p: ['b-40', 'b110', 'b260'] },
  { c: 'street', n: 'Műegyetem rakpart', p: ['b260', 'b560'] },
  { c: 'street', n: 'Szerémi út', p: ['b560', 'b780', 'b1000'] },
  // Hidak
  { c: 'tram', n: 'Árpád híd', p: ['b-1000', 'p-1000'], bridge: 'arpad' },
  { c: 'tram', n: 'Margit híd', p: ['b-560', 'p-560'], bridge: 'margit' },
  { c: 'street', n: 'Széchenyi lánchíd', p: ['b-40', 'p-40'], bridge: 'lanchid' },
  { c: 'avenue', n: 'Erzsébet híd', p: ['b110', 'p110'], bridge: 'erzsebet' },
  { c: 'tram', n: 'Szabadság híd', p: ['b260', 'p260'], bridge: 'szabadsag' },
  { c: 'tram', n: 'Petőfi híd', p: ['b560', 'p560'], bridge: 'petofi' },
  { c: 'tram', n: 'Rákóczi híd', p: ['b1000', 'p1000'], bridge: 'rakoczi' },
  // Buda
  { c: 'street', n: 'Váralagút', p: ['b-40', 'alagut'], tunnel: true },
  { c: 'avenue', n: 'Krisztina körút', p: ['szell', [-712, -200], 'alagut', 'taban'] },
  { c: 'avenue', n: 'Hegyalja út', p: ['b110', [-580, 128], 'taban', [-770, 200], 'bah'] },
  { c: 'avenue', n: 'Budaörsi út', p: ['bah', [-960, 510], '@bors', 'm1m7'], at: { bors: [-1180, 640] } },
  { c: 'tram', n: 'Margit körút', p: ['b-560', [-600, -500], 'szell'] },
  { c: 'street', n: 'Csalogány utca', p: ['b-300', [-580, -372], 'szell'] },
  { c: 'avenue', n: 'Szilágyi Erzsébet fasor', p: ['szell', [-860, -400], 'janos', 'budagyongye'] },
  { c: 'street', n: 'Hűvösvölgyi út', p: ['budagyongye', [-1260, -660], 'huvosvolgy'] },
  { c: 'street', n: 'Istenhegyi út', p: ['alagut', [-800, -70], [-920, -20], [-1010, -90], 'svab'] },
  { c: 'street', n: 'Konkoly-Thege út', p: ['svab', [-1190, -30], [-1270, -90], 'normafa'] },
  { c: 'street', n: 'Zugligeti szerpentin', p: ['budagyongye', ...serp([-1245, -490], [-1330, -262], 5, 52, -1), 'normafa'] },
  { c: 'street', n: 'Németvölgyi út', p: ['svab', [-1080, 90], [-960, 190], 'bah'] },
  { c: 'tram', n: 'Bartók Béla út', p: ['b260', [-530, 332], [-595, 430], 'moricz'] },
  { c: 'street', n: 'Villányi út', p: ['moricz', [-750, 420], 'bah'] },
  { c: 'tram', n: 'Irinyi József utca', p: ['b560', 'moricz'] },
  { c: 'avenue', n: 'Fehérvári út', p: ['moricz', [-690, 760], 'kelenfold'] },
  { c: 'avenue', n: 'Andor utca', p: ['b1000', 'kelenfold', '@andor', '@m0a'], at: { andor: [-950, 985] } },
  { c: 'street', n: 'Bécsi út', p: ['b-780', 'becsi1', 'becsi2'] },
  { c: 'avenue', n: 'Vörösvári út', p: ['b-1000', 'becsi2'] },
  { c: 'street', n: 'Szépvölgyi út', p: ['becsi1', [-780, -700], [-940, -690], [-1080, -740], [-1200, -720], 'huvosvolgy'] },
  { c: 'avenue', n: 'Szentendrei út', p: ['b-1000', [-478, -1180], '@cs0', '@cs1', '@cs2', [-540, -2020], '@bek', '@m0n'], at: { bek: [-557, -2130], cs0: [-500, -1430], cs1: [-508, -1660], cs2: [-524, -1830] } },
  // Külső kerületek
  { c: 'street', n: 'Vasút utca', p: ['@cs1', '~csillag'] },
  { c: 'street', n: 'Ürömi utca', p: ['@cs2', '~csillag'] },
  { c: 'street', n: 'Pünkösdfürdő utca', p: ['@bek', '~bekas'] },
  { c: 'street', n: 'Királyok útja', p: ['~csillag', '~bekas'] },
  { c: 'street', n: 'Pogány utca', p: ['@cs0', [-640, -1450], '~csillag'] },
  { c: 'street', n: 'Páskomliget utca', p: ['@pf2', '~ujpalota'] },
  { c: 'street', n: 'Megyeri út', p: ['@kap', '~kaposzta'], at: { kap: at(1770, -72) } },
  { c: 'street', n: 'Pesti út', p: ['@pe2', '~rakoske'] },
  { c: 'street', n: 'Ferihegyi út', p: ['~rakoske', [1570, 480], '@jas'], at: { jas: at(1800, 26) } },
  { c: 'street', n: 'Gilice tér', p: ['@pg2', '~lorinc'] },
  { c: 'street', n: 'Baross utca', p: ['~lorinc', '@lor'], at: { lor: at(1870, 45) } },
  { c: 'street', n: 'Weiss Manfréd út', p: ['p1250', [-330, 1345], [-440, 1470], '~csepel'] },
  { c: 'street', n: 'Gubacsi híd', p: ['p1600', [-300, 1605], '~csepel'] },
  { c: 'street', n: 'II. Rákóczi Ferenc út', p: ['~csepel', '~szigetszm'] },
  { c: 'street', n: 'Taksony vezér híd', p: ['~szigetszm', '~haraszti'] },
  { c: 'street', n: 'Nagytétényi út', p: ['@andor', '~budafok'] },
  { c: 'street', n: 'Balatoni út', p: ['~budafok', [-1120, 1415], [-1250, 1440], [-1360, 1490], '~erd'] },
  // M0 és gyorsforgalmi utak
  { c: 'highway', n: 'M0 autóút', p: ['m1m7', '@m0a', [-1200, 1230], [-1180, 1510], '@m0m6', [-950, 1955], [-765, 2020], [-470, 2050], [-270, 2055], '@m0m51', [250, 2030], '@m0m5', at(2050, 55), '@m0m4', at(2050, 36), '@m031', at(2050, 17), '@m03', at(2050, -2), at(2050, -12), at(2050, -21), '@m0m3', at(2050, -40), at(2050, -50), at(2050, -61), '@m0m2'],
    at: { m0a: [-1250, 1000], m0m6: [-1080, 1800], m0m51: [-110, 2060], m0m5: at(2050, 66), m0m4: at(2050, 45), m031: at(2050, 26), m03: at(2050, 8), m0m3: at(2050, -30), m0m2: at(2050, -72) } },
  { c: 'highway', n: 'M0 – Megyeri híd', p: ['@m0m2', [180, -2130], [-60, -2205], '@m0hp', '@m0hb', '@m0n'], at: { m0hp: [-190, -2228], m0hb: [-478, -2236], m0n: [-590, -2240] }, big: true },
  { c: 'highway', n: 'M3 autópálya', p: ['r5-30', '@m0m3', '~godollo', '~gyongyos', '~eger', [4330, -1540], '~miskolc', '~nyiregyhaza', project(22.35, 48.0)], end: true },
  { c: 'highway', n: '4-es főút', p: ['@m0m4', [1560, 1530], [2200, 1610], '~cegled', '~szolnok', '~debrecen'] },
  { c: 'highway', n: 'M35 autópálya', p: ['~nyiregyhaza', '~debrecen'] },
  { c: 'highway', n: 'M5 autópálya', p: ['r566', '@m0m5', [1080, 2350], [1560, 2750], '~kecskemet', '~szeged', [2090, 4720], project(19.95, 46.12)], end: true },
  { c: 'highway', n: 'M6 autópálya', p: ['kelenfold', [-800, 1210], [-960, 1510], '@m0m6', [-1130, 2150], [-1030, 2700], [-1010, 3200], '~dunaujvaros', '~szekszard'] },
  { c: 'highway', n: 'M6 autópálya', p: ['~szekszard', [-830, 4950], [-1000, 5120], '~pecs'], tunnel: true },
  { c: 'highway', n: 'M1 autópálya', p: ['m1m7', [-1700, 775], [-2080, 700], [-2480, 380], [-2830, -120], '~tatabanya', '~gyor', [-4650, -760], project(17.15, 47.85)], end: true },
  { c: 'highway', n: 'M7 autópálya', p: ['m1m7', [-1560, 1040], [-1760, 1370], [-1960, 1600], [-2050, 1900], [-2230, 2020], '~fehervar', '~siofok', '~fonyod', '~kanizsa', [-5360, 3830]], end: true },
  // Budapest környéke
  { c: 'country', n: '11-es főút', p: ['@m0n', [-690, -2430], [-700, -2640], '~szentendre', [-760, -3180], [-860, -3380], [-1000, -3440], '~visegrad', [-1560, -3345], [-1900, -3240], '~esztergom'] },
  { c: 'country', n: 'Ürömi út', p: ['~csillag', [-990, -1700], [-1090, -1650], [-1180, -1700], '~urom'] },
  { c: 'country', n: 'Budakalászi út', p: ['~urom', [-1330, -1960], [-1270, -2170], '~kalasz'] },
  { c: 'country', n: 'Omszki út', p: ['@omsz', '~kalasz'], at: { omsz: [-690, -2430] } },
  { c: 'country', n: 'Budai út', p: ['~kalasz', '~pomaz'] },
  { c: 'country', n: 'Dobogókői szerpentin', p: ['~pomaz', [-1640, -2590], ...serp([-1665, -2580], [-1975, -2500], 7, 56), '@dobogo', ...serp([-2040, -2540], [-2170, -2740], 5, 48, -1), '~esztergom'], at: { dobogo: [-2005, -2500] } },
  { c: 'country', n: 'Szentendrei út', p: ['~pomaz', [-1220, -2790], '~szentendre'] },
  { c: 'country', n: 'Skanzen út', p: ['~szentendre', [-1130, -2985], [-1280, -2970], ...serp([-1340, -2975], [-1440, -3125], 4, 40), '@fel0', [-1400, -3280], '~visegrad'], at: { fel0: [-1452, -3212] } },
  { c: 'country', n: 'Fellegvári szerpentin', p: ['@fel0', ...serp([-1400, -3212], [-1255, -3150], 4, 34), '@fel'], at: { fel: [-1222, -3120] } },
  { c: 'country', n: '10-es főút', p: ['becsi2', [-950, -1130], [-1180, -1270], '@urj', [-1660, -1500], '~vorosvar', [-2290, -2080], [-2440, -2480], '~esztergom'], at: { urj: [-1390, -1390] } },
  { c: 'country', n: 'Dózsa György út (Üröm)', p: ['@urj', '~urom'] },
  { c: 'country', n: 'Solymárvölgyi út', p: ['huvosvolgy', [-1500, -880], [-1640, -1040], '~solymar'] },
  { c: 'country', n: 'Terstyánszky út', p: ['~solymar', '@sol'], at: { sol: [-1660, -1500] } },
  { c: 'country', n: 'Budakeszi út', p: ['huvosvolgy', [-1470, -760], [-1620, -690], [-1720, -560], [-1840, -440], '~budakeszi'] },
  { c: 'country', n: 'Farkashegyi út', p: ['~budakeszi', [-1950, 120], '~budaors'] },
  { c: 'avenue', n: 'Szabadság út (Budaörs)', p: ['@bors', [-1380, 560], '~budaors'] },
  { c: 'country', n: 'Törökbálinti út', p: ['~budaors', '~torokbalint'] },
  { c: 'country', n: 'Diósdi út', p: ['~torokbalint', [-1800, 1240], '~erd'] },
  { c: 'country', n: '6-os főút', p: ['~erd', [-1230, 1880], '@m0m6'] },
  { c: 'country', n: '7-es főút', p: ['~erd', [-1850, 2050], [-2200, 2150], '~fehervar'] },
  { c: 'country', n: '2-es főút', p: ['@m0m2', [370, -2180], '~dunakeszi', [130, -2850], '~vac'] },
  { c: 'country', n: 'Fóti út', p: ['~ujpalota', [1130, -1750], '~fot'] },
  { c: 'country', n: 'Dunakeszi út', p: ['~dunakeszi', [650, -2400], '~fot'] },
  { c: 'country', n: 'Mogyoródi út', p: ['~fot', [1350, -2080], [1800, -1700], '~godollo'] },
  { c: 'country', n: 'Csömöri út', p: ['r5-10', [1560, -340], [1850, -420], '~kistarcsa'] },
  { c: 'country', n: '3-as főút', p: ['@m03', [1960, 230], '~kistarcsa', '~godollo', [3000, -1230], [3190, -1400], '~gyongyos', '~eger'] },
  { c: 'country', n: '31-es főút', p: ['@m031', [2300, 800], [2900, 420], '~jasz'] },
  { c: 'country', n: 'Fő út (Vecsés)', p: ['@vec', '~vecses'], at: { vec: [1560, 1530] } },
  { c: 'country', n: 'Régi 5-ös út', p: ['~vecses', [1720, 2150], [1950, 2650], '~kecskemet'] },
  { c: 'country', n: '51-es főút', p: ['@m0m51', '~haraszti', [30, 2900], [60, 3500], '@m8', [-60, 4350], '~baja'], at: { m8: [40, 3900] } },
  // Országos főutak
  { c: 'country', n: '8-as főút', p: ['~fehervar', [-3350, 2090], '~veszprem', [-4450, 1700], '~szombathely'] },
  { c: 'country', n: '85-ös főút', p: ['~gyor', [-4700, -780], '~sopron'] },
  { c: 'country', n: '84-es főút', p: ['~sopron', '~szombathely'] },
  { c: 'country', n: '74-es főút', p: ['~szombathely', '~zala', [-5230, 2650], [-5230, 3150], [-5060, 3480], '~kanizsa'] },
  { c: 'country', n: '76-os főút', p: ['~zala', '~keszthely'] },
  { c: 'country', n: '71-es főút', p: ['~fehervar', [-3080, 2310], [-3380, 2350], '~fured', [-4230, 2620], [-4400, 2670], [-4590, 2850], '~keszthely'] },
  { c: 'country', n: '73-as út', p: ['~veszprem', '~fured'] },
  { c: 'country', n: '7-es főút (Balaton)', p: ['~siofok', '~fonyod', [-4300, 3390], [-4640, 3400], [-4860, 3340], '~keszthely'] },
  { c: 'country', n: '61-es főút', p: ['~kanizsa', '~kaposvar', '~pecs'] },
  { c: 'country', n: 'Mecseki szerpentin', p: ['~pecs', ...serp([-2010, 4850], [-2010, 4670], 4, 60), '@misina', ...serp([-2050, 4610], [-2100, 4430], 4, 52, -1), [-2350, 4300], '~kaposvar'], at: { misina: [-2025, 4640] } },
  { c: 'country', n: '67-es főút', p: ['~siofok', [-3100, 3450], '~kaposvar'] },
  { c: 'country', n: '82-es főút (Bakony)', p: ['!gyor', [-4235, -250], [-4200, 400], ...serp([-4130, 780], [-4060, 1010], 5, 60), [-4060, 1130], ...serp([-4050, 1210], [-3950, 1420], 4, 55, -1), '~veszprem'] },
  { c: 'highway', n: 'M8 autóút', p: ['~dunaujvaros', [-840, 3850], [-440, 3920], '@m8', [900, 3700], '~kecskemet'] },
  { c: 'country', n: '55-ös főút', p: ['~baja', [900, 4750], '~szeged'] },
  { c: 'country', n: '44-es főút', p: ['~kecskemet', '~bekescsaba'] },
  { c: 'country', n: '47-es főút', p: ['~szeged', '~bekescsaba', '~debrecen'] },
  { c: 'country', n: '441-es út', p: ['~cegled', '~kecskemet'] },
  { c: 'country', n: '32-es főút', p: ['~jasz', [3700, 750], '!szolnok'] },
  { c: 'country', n: '33-as főút', p: ['~eger', project(20.55, 47.68), project(20.78, 47.58), '!debrecen'] },
  { c: 'country', n: '3-as főút (Borsod)', p: ['~miskolc', project(21.35, 48.03), '~nyiregyhaza'] },
  { c: 'country', n: '24-es főút (Mátra)', p: ['~gyongyos', [3440, -1740], '@matra', ...serp([3310, -1900], [3270, -2140], 6, 58), '@kekes', ...serp([3330, -2230], [3560, -2230], 5, 54), [3680, -2160], [3850, -1960], '~eger'], at: { matra: [3390, -1830], kekes: [3262, -2190] } },
  { c: 'country', n: '21-es főút', p: ['@matra', [3180, -1790], [2850, -1900], [2760, -2350], '~salgotarjan'] },
  { c: 'country', n: '22-es főút', p: ['~vac', [560, -3080], [1000, -3050], ...serp([1130, -3020], [1330, -3000], 4, 40), [1800, -3050], '~salgotarjan'] },
  { c: 'country', n: 'Bükki szerpentin', p: ['~eger', [4020, -1950], ...serp([4010, -2050], [4010, -2290], 5, 56), [4030, -2400], ...serp([4110, -2430], [4290, -2330], 4, 46), '~miskolc'] },
  { c: 'country', n: '81-es főút (Vértes)', p: ['!tatabanya', [-3200, -120], [-3160, 80], ...serp([-3110, 220], [-3020, 470], 5, 60), [-2990, 640], [-2900, 900], [-2850, 1400], '~fehervar'] },
];

/** Vasútvonalak. A szintbeni útkereszteződésekbe fénysorompós átjáró, az autópályákhoz felüljáró kerül. */
const RAILS_ = [
  { n: 'H5 HÉV', k: 'hev', p: [[-575, -1100], [-590, -1300], [-592, -1560], [-592, -1800], [-618, -2040], [-690, -2200], [-800, -2300], [-880, -2400], [-930, -2520], [-1050, -2590], [-1170, -2640], [-1235, -2720], [-1235, -2820], [-1160, -2880], [-1080, -2895]] },
  { n: 'Esztergomi vasút', k: 'mav', p: [[-900, -1235], [-1080, -1350], [-1280, -1465], [-1500, -1560], [-1640, -1680], [-1790, -1890], [-1960, -2020], [-2150, -2120], [-2270, -2290], [-2350, -2560]] },
  { n: 'Körvasút', k: 'mav', p: [[270, -3380], [290, -3100], [420, -2800], [470, -2480], [520, -2200], [590, -1880], [590, -1650], [598, -1420], [640, -1220], [715, -1085], at(1430, -41), at(1430, -30), at(1430, -20), at(1430, -10), at(1430, 0), at(1430, 10), at(1430, 20), at(1430, 30), at(1430, 40), at(1430, 50), at(1430, 58), [400, 1310], [290, 1420], [225, 1560], [195, 1750], [180, 2050], [130, 2300], [120, 2500], [170, 2800], [210, 3100]] },
  { n: 'Ceglédi vasút', k: 'mav', p: [at(1720, 52), at(2050, 54), [1330, 1870], [1650, 1880], [2100, 1860], [2500, 1855], [2800, 1865], [3150, 1800], [3390, 1600], [3560, 1530], [3700, 1500], [3900, 1430], [4300, 1100], [4900, 640], [5230, 270], [5310, 60], [5318, -90], [5310, -200]] },
  { n: 'Déli vasút', k: 'mav', p: [[-1330, 1130], [-1290, 1350], [-1290, 1650], [-1310, 1900], [-1480, 2050], [-1800, 2130], [-2150, 2240], [-2600, 2330], [-2800, 2430], [-2890, 2630], [-2925, 2790], [-3000, 2885], [-3283, 3024], [-3600, 3165], [-3834, 3284], [-4015, 3374]] },
  { n: 'Miskolci vasút', k: 'mav', p: [[3390, -1404], [3560, -1420], [3800, -1425], [4010, -1432], [4170, -1520], [4330, -1730], [4440, -1960], [4560, -2035], [4690, -2056]] },
  { n: 'H8 HÉV', k: 'hev', p: [[1935, 130], [2130, 70], [2370, -60], [2470, -260], [2490, -480], [2540, -700], [2600, -900]] },
];

/** Kórházak. at: útközeli pont, side: az út melyik oldalán (rossz érték esetén automatikus). */
const HOSPITALS_ = [
  { id: 'heim', name: 'Heim Pál Gyermekkórház', at: polar(705, 45), child: true, color: 0xffd9a8 },
  { id: 'bethesda', name: 'Bethesda Gyermekkórház', at: polar(1000, -17.5), child: true, color: 0xf3e2c0 },
  { id: 'janos', name: 'Szent János Kórház', at: [-930, -428], color: 0xe9c79a },
  { id: 'honved', name: 'Honvédkórház', at: polar(1000, -59), color: 0xd7dde2, big: true },
  { id: 'szentimre', name: 'Szent Imre Kórház', at: [-690, 760], color: 0xe6e2d6 },
  { id: 'delpest', name: 'Dél-pesti Centrumkórház', at: polar(1000, 60), color: 0xdfe5e8, big: true },
  { id: 'h-flor', name: 'Flór Ferenc Kórház, Kistarcsa', town: 'kistarcsa', color: 0xe6e2d6 },
  { id: 'h-vac', name: 'Jávorszky Kórház, Vác', town: 'vac', color: 0xe6e2d6 },
  { id: 'h-gyor', name: 'Petz Aladár Kórház, Győr', town: 'gyor', color: 0xe6e2d6 },
  { id: 'h-fehervar', name: 'Szent György Kórház, Fehérvár', town: 'fehervar', color: 0xe6e2d6 },
  { id: 'h-siofok', name: 'Siófoki Kórház', town: 'siofok', color: 0xe6e2d6 },
  { id: 'h-pecs', name: 'Klinikai Központ, Pécs', town: 'pecs', color: 0xe6e2d6 },
  { id: 'h-kecskemet', name: 'Megyei Kórház, Kecskemét', town: 'kecskemet', color: 0xe6e2d6 },
  { id: 'h-szeged', name: 'Klinikai Központ, Szeged', town: 'szeged', color: 0xe6e2d6 },
  { id: 'h-szolnok', name: 'Hetényi Géza Kórház, Szolnok', town: 'szolnok', color: 0xe6e2d6 },
  { id: 'h-debrecen', name: 'Klinikai Központ, Debrecen', town: 'debrecen', color: 0xe6e2d6 },
  { id: 'h-nyir', name: 'Jósa András Kórház, Nyíregyháza', town: 'nyiregyhaza', color: 0xe6e2d6 },
  { id: 'h-miskolc', name: 'Megyei Kórház, Miskolc', town: 'miskolc', color: 0xe6e2d6 },
  { id: 'h-szombathely', name: 'Markusovszky Kórház, Szombathely', town: 'szombathely', color: 0xe6e2d6 },
];
const STATION_AT_ = polar(410, -76);

/** Villamosvonalak: csomópontsorozatok. */
const TRAM_LINES_ = [
  { no: '4-6', count: 4, p: ['szell', 'b-560', 'p-560', 'r2-72', 'r2-50', 'r2-30', 'r2-10', 'r28', 'r226', 'r245', 'r266', 'p560', 'b560', 'moricz'] },
  { no: '1', count: 4, p: ['b-1000', 'p-1000', 'r3-72', 'r3-50', 'r3-30', 'r3-10', 'r38', 'r326', 'r345', 'r366', 'p1000', 'b1000'] },
  { no: '47-49', count: 2, p: ['p-260', 'r1-50', 'r1-30', 'r18', 'r145', 'p260', 'b260', 'moricz'] },
];

// ───────── a térkép kitágítása: minden fővároson kívüli pont ugyanazzal a leképezéssel kerül messzebb ─────────
const W = (p) => { [p[0], p[1]] = widen(p[0], p[1]); return p; };
{
  const seen = new Set(), once = (p) => { if (!seen.has(p)) { seen.add(p); W(p); } return p; };
  BORDER_.forEach(once); for (const r of RIVERS) r.pts.forEach(once); HILLS.forEach(once);
  for (const h of HILLS) { const k = Math.hypot(h[0], h[1]) > 2000 ? 1.14 : 1; h[2] *= k; h[3] *= k; }
  for (const t of TOWNS_) t.c = W([...t.c]);
  for (const r of ROADS_) { r.p = r.p.map((p) => (Array.isArray(p) ? W([...p]) : p)); if (r.at) for (const k in r.at) r.at[k] = W([...r.at[k]]); }
  for (const r of RAILS_) r.p = r.p.map((p) => W([...p]));
}

// a választott térkép adatai: a valódi Budapestnél az úthálózat külön adatfájlból jön
const { minX, maxX, minZ, maxZ } = WORLD;
export const BORDER = BP ? [[minX + 90, minZ + 90], [maxX - 90, minZ + 90], [maxX - 90, maxZ - 90], [minX + 90, maxZ - 90]] : BORDER_, TOWNS = BP ? [] : TOWNS_, NODES = BP ? [] : NODES_, ROADS = BP ? [] : ROADS_, RAILS = BP ? [] : RAILS_, HOSPITALS = BP ? BP_HOSPITALS : HOSPITALS_, STATION_AT = BP ? BP_STATION : STATION_AT_, TRAM_LINES = BP ? BP_TRAMS : TRAM_LINES_;
