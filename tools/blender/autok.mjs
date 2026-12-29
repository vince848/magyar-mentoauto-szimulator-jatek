// Az autók alakjának kiírása a Blenderes árnyékszámításhoz, és az eredmény visszacsomagolása a játékba.
// node autok.mjs ki MAPPA   →  python autok.py MAPPA …   →  node autok.mjs be MAPPA  (js/vehicles/autoarnyek.js)
import fs from 'node:fs';
import { vehicleTypes } from '../../js/vehicles/cartypes.js';
const [, , mit, dir] = process.argv, T = vehicleTypes(), nevek = Object.keys(T);
if (mit === 'ki') for (const k of nevek) {
  const t = T[k], L = [0, 1, 2].map((l) => t.make(l)); L.forEach((g, l) => { fs.writeFileSync(`${dir}/${k}${l}.p`, Buffer.from(Float32Array.from(g.attributes.position.array).buffer)); fs.writeFileSync(`${dir}/${k}${l}.n`, Buffer.from(new Float32Array(g.attributes.normal.count * 3).map((_, i) => g.attributes.normal.array[i] / (g.attributes.normal.normalized && !(g.attributes.normal.array instanceof Float32Array) ? 127 : 1)).buffer)); if (g.index) fs.writeFileSync(`${dir}/${k}${l}.i`, Buffer.from(Uint32Array.from(g.index.array).buffer)); });
  fs.writeFileSync(`${dir}/${k}.json`, JSON.stringify({ l: t.l, w: t.w, wheels: t.wheels.map((q) => q.slice(0, 4)) }));
} else {
  const sor = []; let db = 0; for (const k of nevek) { const a = []; for (let l = 0; l < 3; l++) { const b = fs.readFileSync(`${dir}/${k}${l}.ao`); if (b.length !== T[k].make(l).attributes.position.count) throw new Error(k + l); db += b.length; a.push(`'${b.toString('base64')}'`); } sor.push(`  ${k}: [${a.join(', ')}],`); }
  fs.writeFileSync(new URL('../../js/vehicles/autoarnyek.js', import.meta.url), `// Blenderben számolt környezeti árnyékolás csúcspontonként, típusonként három részletességhez (tools/blender/autok.py).\nexport const ARNYEK = {\n${sor.join('\n')}\n};\n`); console.log(db, 'pont');
}
