// A rendőrös játék pályafutása: rendfokozatok, fejlesztések, a budapesti kapitányságok.
import { at } from '../world/bpadat.js';
import { TOWNS } from '../world/mapdata.js';

export const POLICE = {
  key: 'rendor-palya', rankPay: 400, needRank: [0, 1, 3], per: 'intézkedésenként', pay: 'Összes szolgálati díj', busy: 'Intézkedés közben nem szerelhető', zero: { caught: 0, chase: 0 },
  ranks: [
    { at: 0, name: 'Őrmester' }, { at: 700, name: 'Törzsőrmester' }, { at: 2000, name: 'Főtörzsőrmester' }, { at: 4200, name: 'Zászlós' }, { at: 7500, name: 'Törzszászlós' }, { at: 12000, name: 'Főtörzszászlós' },
    { at: 18000, name: 'Hadnagy' }, { at: 26000, name: 'Főhadnagy' }, { at: 36000, name: 'Százados' },
  ],
  upgrades: [
    { id: 'fek', name: 'Fékek', icon: 'i-brake', price: [20000, 40000, 65000], text: 'Rövidebb féktáv', gain: ['8%', '16%', '24%'].map((g) => g + '-kal erősebb fék') },
    { id: 'gumi', name: 'Gumik', icon: 'i-tyre', price: [20000, 40000, 65000], text: 'Jobb tapadás kanyarban, esőben és hóban', gain: ['5%', '10%', '15%'].map((g) => g + '-kal jobb tapadás') },
    { id: 'motor', name: 'Motor', icon: 'i-engine', price: [30000, 55000, 90000], text: 'Élénkebb gyorsulás', gain: ['7%', '14%', '21%'].map((g) => g + '-kal erősebb gyorsulás') },
    { id: 'tank', name: 'Üzemanyagtank', icon: 'i-fuel', price: [12000, 25000, 45000], text: 'Ritkábban kell tankolni', gain: ['20%', '40%', '60%'].map((g) => g + '-kal nagyobb tank') },
    { id: 'racs', name: 'Gallytörő rács', icon: 'i-shield', price: [18000, 35000, 60000], text: 'Nekiütközéskor jobban lassítja a menekülőt', gain: ['20%', '40%', '60%'].map((g) => g + '-kal nagyobb kár') },
  ],
  mods: (l) => ({ brake: 1 + 0.08 * l.fek, grip: 1 + 0.05 * l.gumi, power: 1 + 0.07 * l.motor, hurt: 1, ram: 1 + 0.2 * l.racs }), tank: (l) => 1 + 0.2 * l.tank,
  stats: (s) => [['Intézkedés', s.done], ['Elfogás', s.caught], ['Sikeres üldözés', s.chase], ['Elszalasztott', s.lost], ['Hibátlan sorozat (legjobb)', `${s.run} (${s.best})`]],
};

// Valódi budapesti rendőrségi épületek: név, utca, közelítő szélesség és hosszúság. A pontos hely az itt megadotthoz legközelebbi, azonos nevű utcaszakasz.
const POSTS = [
  ['Budapesti Rendőr-főkapitányság', 'Teve utca', 47.5337, 19.0655], ['V. kerületi kapitányság', 'Szalay utca', 47.5078, 19.05], ['VI. kerületi kapitányság', 'Szinyei Merse utca', 47.5068, 19.0655],
  ['VII. kerületi kapitányság', 'Dózsa György út', 47.507, 19.0865], ['VIII. kerületi kapitányság', 'Víg utca', 47.4945, 19.0752], ['IX. kerületi kapitányság', 'Haller utca', 47.4725, 19.0745], ['XIII. kerületi kapitányság', 'Szabolcs utca', 47.5222, 19.066],
  ['II. kerületi kapitányság', 'Rómer Flóris utca', 47.5153, 19.033], ['III. kerületi kapitányság', 'Tímár utca', 47.5335, 19.0395], ['XII. kerületi kapitányság', 'Maros utca', 47.5035, 19.0262], ['XI. kerületi kapitányság', 'Bocskai út', 47.4712, 19.0335],
  ['IV. kerületi kapitányság', 'Árpád út', 47.5637, 19.0935], ['XX. kerületi kapitányság', 'Török Flóris utca', 47.4385, 19.1], ['XXI. kerületi kapitányság', 'Szent Imre tér', 47.428, 19.0665], ['XXII. kerületi kapitányság', 'Városház tér', 47.4268, 19.04],
];
/** A kapitányságok megállóhelyei az úthálózaton: { name, street, e, s, dir, x, y, z, h }; az első a kezdőhely. */
export function stations(world) {
  const { net } = world, L = [], put = (name, e, s, far = 0) => {
    const dir = 1, sp = e.spec, q = net.pose(e, dir, s, sp.lanes[sp.lanes.length - 1], {}); L.push({ name, street: e.name, e, s, dir, x: q.x, y: q.y, z: q.z, h: Math.atan2(q.tx, q.tz), far });
  };
  if (net.spans) {
    for (const [name, street, a, b] of POSTS) {
      const [x, z] = at(a, b); let best = null, bd = 900; for (const e of net.edges) { if (e.name !== street || e.len < 32 || e.tunnel || e.cls === 'drive') continue; for (let i = 1; i < e.n; i++) { const s = i * e.ds; if (s < e.ta + 12 || s > e.len - e.tb - 12 || e.flag[i]) continue; const d = Math.hypot(e.X[i] - x, e.Z[i] - z); if (d < bd) { bd = d; best = [e, s]; } } }
      if (best) put(name, ...best, bd);
    }
  } else {
    const nr = (x, z, r) => net.nearest(x, z, r, null, (e) => e.cls !== 'drive' && e.cls !== 'ramp' && e.cls !== 'highway' && e.len > 60), mid = (q) => Math.min(Math.max(q.s, q.e.ta + 20), q.e.len - q.e.tb - 20), st = world.station, a = nr(st.zx + 260, st.zz + 180, 900); if (a) put('Budapesti Rendőr-főkapitányság', a.e, mid(a));
    for (const t of TOWNS) { if (t.zone) continue; const q = nr(t.c[0], t.c[1], 500); if (q) put(`Rendőrkapitányság, ${t.name}`, q.e, mid(q)); }
  }
  return L;
}
