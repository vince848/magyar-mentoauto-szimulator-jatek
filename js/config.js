// Központi beállítások: úttípusok, grafikai minőség, időjárás, billentyűk.

/**
 * Úttípusok. half: fél szélesség (m), lanes: sávközepek a tengelytől jobbra,
 * walk: járda szélessége, speed: megengedett sebesség (m/s), layer: textúraréteg.
 */
export const ROAD = {
  street:  { half: 4.6,  lanes: [2.1],       walk: 3.2, speed: 13.9, layer: 0, carve: 9, rank: 0, minor: true },
  avenue:  { half: 7.6,  lanes: [1.95, 5.5], walk: 4.0, speed: 16.7, layer: 1, carve: 9, rank: 2 },
  tram:    { half: 11.0, lanes: [5.3, 8.9],  walk: 4.0, speed: 16.7, layer: 2, carve: 9, rank: 2, track: 1.75 },
  highway: { half: 10.4, lanes: [2.9, 6.7],  walk: 0,   speed: 36.0, layer: 3, carve: 14, rank: 3, fast: true },
  country: { half: 5.2,  lanes: [2.2],       walk: 0,   speed: 25.0, layer: 4, carve: 12, rank: 1 },
  // a valódi Budapest egyirányú útjai: egysávos és kétsávos utca, le- és felhajtó, autópálya egyik pályája
  one:     { half: 3.7,  lanes: [0],         walk: 2.8, speed: 11.1, layer: 38, carve: 8, rank: 0, minor: true, ow: true },
  one2:    { half: 4.6,  lanes: [-2.0, 2.0], walk: 3.2, speed: 13.9, layer: 39, carve: 8, rank: 2, ow: true },
  ramp:    { half: 3.4,  lanes: [0],         walk: 0,   speed: 16.7, layer: 40, carve: 8, rank: 1, ow: true },
  drive:   { half: 3.1,  lanes: [1.5],       walk: 0,   speed: 5.5,  layer: 5, carve: 5, rank: -1, minor: true }, // kórházi behajtó
  half:    { half: 5.6,  lanes: [-1.9, 1.9], walk: 0,   speed: 33.0, layer: 41, carve: 12, rank: 3, fast: true, ow: true },
};
/** Sávközepek az út tengelyétől (menetirányban jobbra); egyirányú úton balról jobbra, kétirányún csak a saját oldal. */
export function laneOffsets(cls, sav, half) {
  if (ROAD[cls].ow) { const w = Math.min(3.65, (2 * half - (cls === 'half' ? 0.9 : 0.5)) / sav); return Array.from({ length: sav }, (_, i) => (i - (sav - 1) / 2) * w); }
  const n = Math.max(1, sav >> 1), w = (half - 0.35) / n; return n === 1 ? [Math.min(half - 1.6, half * 0.46)] : Array.from({ length: n }, (_, i) => 0.15 + (i + 0.5) * w);
}
/** Járda szélessége az él jobb (sd > 0) vagy bal oldalán; osztott pálya bal oldalán csak az elválasztó sáv szegélye van. */
export const walkOn = (sp, sd) => (sd < 0 ? sp.wl ?? sp.walk : sp.walk);

export const QUALITY = {
  low:    { label: 'Alacsony', view: 620,  pixel: 0.8, maxPx: 1.3e6, shadow: 0,    trees: 0.75, leaf: 30, fine: 45,  grass: 0, bloom: false, ao: false, mirror: 112, cars: 58, parked: 75, people: 12 },
  medium: { label: 'Közepes',  view: 950,  pixel: 1.0, maxPx: 2.1e6, shadow: 1536, trees: 1.0, leaf: 38, fine: 100, grass: 23, bloom: true, ao: false, mirror: 192, cars: 105, parked: 130, people: 32 },
  high:   { label: 'Magas',    view: 1350, pixel: 1.5, maxPx: 3.2e6, shadow: 2048, trees: 1.15, leaf: 52, fine: 150, grass: 30, bloom: true, ao: true,  mirror: 300, cars: 132, parked: 175, people: 46 },
  ultra:  { label: 'Ultra',    view: 1800, pixel: 2.0, maxPx: 8.3e6, shadow: 4096, trees: 1.3, leaf: 80, fine: 210, grass: 34, bloom: true, ao: true,  mirror: 420, cars: 145, parked: 220, people: 56 },
};

export const WEATHER = {
  tiszta: { label: 'Tiszta', grip: 1.0,  fog: 1.0,  wet: 0, snow: 0, rain: 0,   flakes: 0, cloud: 0.35, sun: 1.0,  wind: 0.12 },
  eso:    { label: 'Eső',    grip: 0.66, fog: 0.55, wet: 1, snow: 0, rain: 1,   flakes: 0, cloud: 0.95, sun: 0.22, wind: 0.4 },
  ho:     { label: 'Hó',     grip: 0.42, fog: 0.42, wet: 0, snow: 1, rain: 0,   flakes: 1, cloud: 0.9,  sun: 0.4,  wind: 0.3 },
  kod:    { label: 'Köd',    grip: 0.88, fog: 0.035, wet: 0.3, snow: 0, rain: 0, flakes: 0, cloud: 1.0,  sun: 0.25, wind: 0.05 },
};

export const PLAYER = { halfL: 3.05, halfW: 1.05, wheelbase: 3.9, maxSpeed: 31, reverse: 4.5 };
export const STATION_NAME = 'Központi Mentőállomás';
export const TILE = 320;
