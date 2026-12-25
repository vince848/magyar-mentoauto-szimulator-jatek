// A valódi Budapest adatai: kicsomagolás, kórházak, villamosvonalak, nevezetességek, városrészek.
// Adatforrás: © OpenStreetMap közreműködők, Overture Maps; előállítás: tools/budapest.
const KX = 111320 * Math.cos((47.5 * Math.PI) / 180), KZ = 111195;
/** Földrajzi hely → játékbeli méter (x: kelet, z: dél). Az origó a Lánchíd pesti hídfőjénél van. */
export const at = (lat, lon) => [(lon - 19.04655) * KX, -(lat - 47.49985) * KZ];

export const BP_WORLD = { minX: -9920, maxX: 22400, minZ: -13120, maxZ: 17280, cell: 10 };

async function unpack({ meta, data }) {
  const s = atob(data), z = new Uint8Array(s.length); for (let i = 0; i < z.length; i++) z[i] = s.charCodeAt(i);
  const raw = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), P = {};
  for (const k in meta.parts) { const [o, n] = meta.parts[k]; P[k] = raw.slice(o, o + n); } return { meta, P };
}
/** Külön tárolt alsó és felső bájtokból előjeles 16 bites számok. */
export function words(b) { const n = b.length >> 1, o = new Int16Array(n); for (let i = 0; i < n; i++) o[i] = b[i] | (b[n + i] << 8); return o; }
export const BpData = { roads: null, land: null, korhaz: null };
export async function loadBp() {
  const [a, b, c] = await Promise.all([import('../../data/bp-utak.js'), import('../../data/bp-terep.js'), import('../../data/bp-korhaz.js')]); BpData.korhaz = c.KORHAZ; [BpData.roads, BpData.land] = await Promise.all([unpack(a), unpack(b)]);
}

export const BP_STATION = at(47.5106, 19.0525); // Markó utca, OMSZ
export const BP_HOSPITALS = [
  { id: 'honved', name: 'Honvédkórház', at: [1974, -3427], color: 0xd7dde2, big: true }, { id: 'janos', name: 'Szent János Kórház', at: [-3147, -1061], color: 0xe9c79a },
  { id: 'delpest', name: 'Dél-pesti Centrumkórház', at: [3384, 2934], color: 0xdfe5e8, big: true }, { id: 'szentimre', name: 'Szent Imre Kórház', at: [-846, 3384], color: 0xe6e2d6 },
  { id: 'heim', name: 'Heim Pál Gyermekkórház', at: [3476, 2324], child: true, color: 0xffd9a8 }, { id: 'bethesda', name: 'Bethesda Gyermekkórház', at: [3168, -1965], child: true, color: 0xf3e2c0 },
  { id: 'madarasz', name: 'Madarász Utcai Gyermekkórház', at: [2142, -5431], child: true, color: 0xf0dcc0 }, { id: 'baleseti', name: 'Manninger Jenő Baleseti Központ', at: [2632, 378], color: 0xe0e4e6, big: true },
  { id: 'peterfy', name: 'Péterfy Sándor Utcai Kórház', at: [2443, -286], color: 0xe9dcc4 }, { id: 'uzsoki', name: 'Uzsoki Utcai Kórház', at: [4164, -2214], color: 0xe6e2d6 },
  { id: 'bajcsy', name: 'Bajcsy-Zsilinszky Kórház', at: [8706, 2377], color: 0xe6e2d6 }, { id: 'jahn', name: 'Jahn Ferenc Dél-pesti Kórház', at: [6550, 8325], color: 0xdfe5e8, big: true },
  { id: 'margit', name: 'Szent Margit Kórház', at: [-1213, -4384], color: 0xe6e2d6 }, { id: 'karolyi', name: 'Károlyi Sándor Kórház', at: [4297, -6458], color: 0xe9dcc4 },
  { id: 'csepel', name: 'Csepeli Weiss Manfréd Kórház', at: [979, 8346], color: 0xe6e2d6 }, { id: 'flor', name: 'Flór Ferenc Kórház, Kistarcsa', at: [15600, -4352], color: 0xe6e2d6 }, { id: 'koranyi', name: 'Országos Korányi Intézet', at: [-7605, -2261], color: 0xe9dcc4 },
];
/** Villamosvonalak: a fontosabb megállók; köztük a villamospályás utakon a legrövidebb út számít. */
export const BP_TRAMS = [
  { no: '4-6', count: 9, p: [at(47.5075, 19.0245), at(47.5128, 19.0478), at(47.5100, 19.0560), at(47.4966, 19.0702), at(47.4797, 19.0665), at(47.4773, 19.0470)] },
  { no: '1', count: 9, p: [at(47.5420, 19.0290), at(47.5333, 19.0660), at(47.5050, 19.1010), at(47.4745, 19.0860), at(47.4600, 19.0410)] },
  { no: '47', count: 5, p: [at(47.4978, 19.0545), at(47.4893, 19.0610), at(47.4838, 19.0530), at(47.4773, 19.0470), at(47.4640, 19.0310)] },
  { no: '61', count: 4, p: [at(47.4773, 19.0470), at(47.4870, 19.0220), at(47.5005, 19.0250), at(47.5075, 19.0245)] },
  { no: '3', count: 5, p: [at(47.5400, 19.1290), at(47.5150, 19.1330), at(47.4920, 19.1360)] },
  { no: '14', count: 4, p: [at(47.5130, 19.0610), at(47.5330, 19.0720), at(47.5600, 19.0890)] },
  { no: '50', count: 4, p: [at(47.4620, 19.1490), at(47.4400, 19.1830)] },
  { no: '17', count: 3, p: [at(47.5190, 19.0380), at(47.5410, 19.0290)] },
];
/** Nevezetességek: [alak, hely, irány (fok, a hossztengely kelethez képest az óramutató szerint), nagyítás, egyéb]. */
export const BP_LANDMARKS = [
  ['parliament', at(47.50705, 19.04560), 92, 2.0], ['basilica', at(47.50085, 19.05390), 177, 1.5], ['castle', at(47.49620, 19.03960), 68, 2.3, { hill: true }], ['matyas', at(47.50195, 19.03430), 135, 1.0, { hill: true }],
  ['citadella', at(47.48720, 19.04740), 155, 2.2, { hill: true }], ['heroes', at(47.51490, 19.07780), -41, 1.2], ['vajda', at(47.51580, 19.08260), 30, 1.4], ['station', at(47.50050, 19.08480), -6, 1.6], ['station', at(47.51100, 19.05800), -62, 1.4, { col: 0xd8b89a }],
  ['arena', at(47.50220, 19.10640), 10, 1.5], ['tower', at(47.47610, 19.04930), 90, 1.4], ['lookout', at(47.51830, 18.95900), 0, 1, { hill: true }], ['tv', at(47.49150, 18.97870), 0, 1.5, { hill: true }],
];
export const BP_BRIDGES = [[/lánchíd/i, 'lanchid'], [/^Erzsébet híd/, 'erzsebet'], [/^Szabadság híd/, 'szabadsag'], [/^Margit híd/, 'margit'], [/^Petőfi híd/, 'petofi'], [/^Árpád híd/, 'arpad'], [/^Rákóczi híd/, 'rakoczi']];
/** Városrészek a térkép feliratához: [név, hely, fontosság]. */
export const BP_PLACES = [
  ['Belváros', 47.4950, 19.0560, 1], ['Lipótváros', 47.5040, 19.0510, 2], ['Terézváros', 47.5060, 19.0640, 2], ['Erzsébetváros', 47.5010, 19.0730, 2], ['Józsefváros', 47.4900, 19.0790, 1], ['Ferencváros', 47.4760, 19.0850, 1], ['Budai Vár', 47.4990, 19.0370, 2], ['Víziváros', 47.5075, 19.0350, 2],
  ['Óbuda', 47.5450, 19.0400, 1], ['Békásmegyer', 47.5990, 19.0530, 1], ['Rózsadomb', 47.5200, 19.0230, 2], ['Hegyvidék', 47.4960, 18.9900, 1], ['Kelenföld', 47.4650, 19.0300, 1], ['Lágymányos', 47.4730, 19.0520, 2], ['Budafok', 47.4270, 19.0400, 1], ['Hűvösvölgy', 47.5450, 18.9620, 2], ['Pesthidegkút', 47.5650, 18.9550, 1],
  ['Újpest', 47.5630, 19.0900, 1], ['Káposztásmegyer', 47.5950, 19.1120, 2], ['Angyalföld', 47.5420, 19.0750, 1], ['Újlipótváros', 47.5190, 19.0550, 2], ['Zugló', 47.5170, 19.1080, 1], ['Rákospalota', 47.5650, 19.1230, 1], ['Kőbánya', 47.4830, 19.1430, 1], ['Mátyásföld', 47.5130, 19.2060, 2], ['Rákosmente', 47.4850, 19.2550, 1], ['Kispest', 47.4540, 19.1400, 1], ['Pestszentlőrinc', 47.4350, 19.1950, 1], ['Pesterzsébet', 47.4340, 19.1150, 1], ['Soroksár', 47.3950, 19.1140, 1], ['Csepel', 47.4230, 19.0680, 1], ['Városliget', 47.5145, 19.0850, 2], ['Margitsziget', 47.5270, 19.0470, 2],
  ['Budaörs', 47.4620, 18.9580, 1], ['Törökbálint', 47.4350, 18.9150, 2], ['Budakeszi', 47.5110, 18.9290, 1], ['Budakalász', 47.6210, 19.0480, 2], ['Fót', 47.6130, 19.1890, 1], ['Csömör', 47.5490, 19.2260, 2], ['Kistarcsa', 47.5430, 19.2640, 1], ['Kerepes', 47.5600, 19.2830, 2], ['Pécel', 47.4900, 19.3410, 1], ['Vecsés', 47.4070, 19.2700, 1], ['Gyál', 47.3850, 19.2200, 1], ['Szigetszentmiklós', 47.3450, 19.0430, 1], ['Dunaharaszti', 47.3540, 19.0980, 1], ['Üllő', 47.3850, 19.3450, 1], ['Repülőtér', 47.4370, 19.2560, 1],
];
