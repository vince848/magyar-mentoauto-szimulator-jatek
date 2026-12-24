// Helyi nullpont: a videokártya csak kis számokkal pontos, a térkép szélén viszont több ezer méteres koordináták vannak.
// Ezért minden mozgó dolog a kocsi közelében lévő nullponthoz képest kerül a kártyára, így kifelé haladva sem remeg a kép.
import { Vector3 } from 'three';

export const ORIGIN = new Vector3();
/** Képkockánként egyszer, a rajzolandó adatok kiírása előtt. */
export function moveOrigin(x, z) { ORIGIN.set(Math.round(x / 128) * 128, 0, Math.round(z / 128) * 128); }

/** Olyan példányosított háló, amelynek minden mátrixát képkockánként újraírjuk: a mátrixok a nullponthoz képest tárolódnak. */
export function localInstances(mesh) {
  mesh.setMatrixAt = function (i, m) {
    const a = this.instanceMatrix.array, e = m.elements, o = i * 16;
    for (let k = 0; k < 16; k++) a[o + k] = e[k];
    a[o + 12] = e[12] - ORIGIN.x; a[o + 14] = e[14] - ORIGIN.z;
  };
  return mesh;
}
/** Közvetlenül az újraírás előtt: a hálók átkerülnek az aktuális nullpontra. */
export function toOrigin(...meshes) { for (const m of meshes) m.position.copy(ORIGIN); }
