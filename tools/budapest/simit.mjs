// 5. lépés: az egymásba érő utak magasságának összehangolása (data/bp-utak.js helyben módosul).  node simit.mjs [--proba] [--csak-magas]   (--csak-magas: a pálya igazítása után, oldalra már nem tol, és az egymás melletti, 1 m-nél keskenyebb réssel futó utakat is összehangolja)
// A magassági adat útszakaszonként külön készült: hegyesszögben szétváló vagy egymás mellett futó pályáknál a közös burkolaton két magasság adódott.
// Itt minden ilyen pontpár közös magasságot kap; az eltérés hosszan, legfeljebb pár százalékos lejtéssel oszlik el. A többi út változatlan.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
globalThis.location = { search: '?terkep=budapest' }; globalThis.window = globalThis; globalThis.self = globalThis;
const J = (f) => import(new URL('../../js/' + f, import.meta.url)), FILE = fileURLToPath(new URL('../../data/bp-utak.js', import.meta.url));
const { BpGeo } = await J('world/bpfold.js'), { BpNet } = await J('world/bpnet.js'), { loadBp, BpData, words } = await J('world/bpadat.js');
await loadBp(); const geo = new BpGeo(), net = new BpNet(geo), E = net.edges, V = net.nodes.length, M = net.all.Y.length, id = new Int32Array(M); // ismeretlen: a csomópontok, majd a belső pontok
for (const e of E) for (let i = 0; i <= e.n; i++) id[e.o + i] = i === 0 ? e.a.id : i === e.n ? e.b.id : V + e.o + i;
const N = V + M, Y0 = new Float64Array(N); for (const n of net.nodes) Y0[n.id] = n.y; for (const e of E) for (let i = 1; i < e.n; i++) Y0[id[e.o + i]] = e.Y[i];
const CSAK = process.argv.includes('--csak-magas'), RES = CSAK ? 1 : 0.6, D = new Float64Array(N), lerp = (a, b, t) => a + (b - a) * t, at = (e, i) => { const k = id[e.o + i]; return Y0[k] + D[k]; };

// híd közbenső horpadása: ahol a hídpálya két magasabb szakasz között 120 m-en belül lesüllyed, ott a mélyedés kitöltődik (a fölötte átvezető út alatt marad az 5 m)
if (CSAK) { let n = 0, m = 0; for (const e of E) { const F = new Float64Array(e.n + 1); let any = false; for (let i = 1; i < e.n; i++) { if (e.flag[i] !== 1) continue; let l = e.Y[i], r = l; for (let j = i, s = 0; j > 0 && s < 120 && e.flag[j] === 1; j--, s += e.ds) l = Math.max(l, e.Y[j - 1] - 0.004 * s); for (let j = i, s = 0; j < e.n && s < 120 && e.flag[j] === 1; j++, s += e.ds) r = Math.max(r, e.Y[j + 1] - 0.004 * s); let d = Math.min(l, r) - e.Y[i]; if (d < 0.05) continue; net.hash.query(e.X[i] - 14, e.Z[i] - 14, e.X[i] + 14, e.Z[i] + 14, ({ e: o, i: j }) => { if (o !== e && Math.hypot(o.X[j] - e.X[i], o.Z[j] - e.Z[i]) < 14 && o.Y[j] > e.Y[i] + 2.6) d = Math.min(d, Math.max(0, o.Y[j] - 5 - e.Y[i])); }); F[i] = d; any = true; }
  if (!any) continue; const R = F.slice(), k = Math.max(1, Math.round(12 / e.ds)); for (let i = 1; i < e.n; i++) if (R[i]) { let q = 0, w = 0; for (let j = Math.max(0, i - k); j <= Math.min(e.n, i + k); j++) { q += R[j]; w++; } F[i] = Math.min(R[i], q / w); Y0[id[e.o + i]] += F[i]; n++; m = Math.max(m, F[i]); } } console.log('kitöltött hídhorpadás: pont', n, 'legnagyobb', m.toFixed(1)); }

// Szent Gellért rakpart: a domborzati adat a sziklafalat a rakpartra keni, ezért az út és a sín a hegyoldalra emelkedett; itt a valódi, közel vízszintes rakpartszint a mérvadó
const LAPOS = new Set(); if (CSAK) {
  const UP = [[1040, 6.6], [1100, 8], [1180, 9.5], [1250, 10], [1600, 10.5], [1690, 11.8]], cap = (z, low) => { if (low) return 6.3; let i = 0; while (i < UP.length - 2 && z > UP[i + 1][0]) i++; return lerp(UP[i][1], UP[i + 1][1], Math.min(1, Math.max(0, (z - UP[i][0]) / (UP[i + 1][0] - UP[i][0])))); };
  const buda = (x, z) => x < 190 + (z - 1040) * 0.7, L = E.filter((e) => !/híd|Döbrentei|Verejték|Kelenhegyi/.test(e.name || '') && Array.from(e.X).some((x, i) => x > -45 && x < 530 && e.Z[i] > 1040 && e.Z[i] < 1690 && geo.shoreAt(x, e.Z[i]) < 500 && x > -5 && buda(x, e.Z[i]))); let n = 0, m = 0; const erint = new Set(), set = (k, y) => { if (Y0[k] - y > 0.02) { erint.add(k); m = Math.max(m, Y0[k] - y); Y0[k] = y; n++; return true; } return false; };
  for (const e of L) for (let i = 0; i <= e.n; i++) { const x = e.X[i], z = e.Z[i], w = geo.shoreAt(x, z), low = /Wallenberg/.test(e.name || ''); if (z < 1040 || z > 1690 || w > 60 || !buda(x, z) || (!low && !/rakpart/.test(e.name || '') && z < 1200)) continue; const k = id[e.o + i], c = cap(z, low); if (e.flag[i] === 1) LAPOS.add(e.o + i); if (Y0[k] > c + 0.02) set(k, c); }
  for (let r = 0, go = true; go && r < 400; r++) { go = false; for (const e of L) for (let q = 0; q < 2; q++) for (let j = 0; j < e.n; j++) { const i = q ? e.n - 1 - j : j, a = id[e.o + i], b = id[e.o + i + 1]; if (erint.has(q ? b : a) && set(q ? a : b, Y0[q ? b : a] + 0.075 * e.ds)) go = true; } } // a hegyre vezető utak innen legfeljebb 7,5%-kal emelkednek
  console.log('Szent Gellért rakpart: út', L.length, 'pont', n, 'legnagyobb süllyesztés', m.toFixed(1), 'hídjel törölve', LAPOS.size); if (process.argv.includes('--rakpart')) console.log(L.map((e) => e.id + ' ' + e.name).join(', '));
}

/** Pontpárok: az egyik út középvonalának pontja a másik út burkolatán (azonos szinten). */
function pairs() {
  const C = []; for (const e of E) {
    if (e.tunnel) continue; const T = [], sep = []; for (let i = 0; i <= e.n; i++) {
      const x = e.X[i], z = e.Z[i], y = at(e, i), best = new Map(), r = e.spec.half + 11; if (i === 0 || i === e.n) { const n = i ? e.b : e.a; if (n.edges[0] !== e) continue; }
      net.hash.query(x - r, z - r, x + r, z + r, ({ e: o, i: j }) => {
        if (o === e || o.tunnel || (i === 0 && (o.a === e.a || o.b === e.a)) || (i === e.n && (o.a === e.b || o.b === e.b))) return; const ax = o.X[j], az = o.Z[j], dx = o.X[j + 1] - ax, dz = o.Z[j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t), b = best.get(o); if (d < o.spec.half + e.spec.half + RES && (!b || d < b.d)) best.set(o, { d, j, t, dot: Math.abs(o.TX[j] * e.TX[i] + o.TZ[j] * e.TZ[i]) });
      });
      for (const [o, b] of best) {
        const dy = Math.abs(lerp(at(o, b.j), at(o, b.j + 1), b.t) - y), joint = o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b; if (dy > 2.4) { sep.push([i, o]); continue; } if (((o.flag[b.j] === 1) !== (e.flag[i] === 1) && dy > 1)) continue; // külön szinten futnak
        if (b.dot < 0.8) { if (joint && b.d > 1.5) continue; if (dy > 1.3) continue; } // keresztezés: a közös csomópont rendezi
        T.push([i, o, b, 30 * (dy > 1.4 ? 1 - (dy - 1.4) : 1)]);
      }
    }
    for (const [i, o, b, w] of T) { // ahol ugyanaz a két út nem sokkal odébb már külön szinten fut, ott fokozatosan elengedi
      let d = 1e9; for (const [k, q] of sep) if (q === o || q.a === o.a || q.b === o.a || q.a === o.b || q.b === o.b) d = Math.min(d, Math.abs(k - i) * e.ds); const f = Math.max(0, Math.min(1, (d - 12) / 45)); if (f > 0.02) C.push([id[e.o + i], id[o.o + b.j], id[o.o + b.j + 1], b.t, w * f * f]);
    }
  } return C;
}
/** Felüljárók: ahol a szabad magasság csökkenne, ott megtartandó érték. */
const X = []; for (const e of E) for (let i = 0; i <= e.n; i++) if (e.flag[i] === 1) net.hash.query(e.X[i] - 9, e.Z[i] - 9, e.X[i] + 9, e.Z[i] + 9, ({ e: o, i: j }) => { if (o === e) return; const ax = o.X[j], az = o.Z[j], dx = o.X[j + 1] - ax, dz = o.Z[j + 1] - az, t = Math.max(0, Math.min(1, ((e.X[i] - ax) * dx + (e.Z[i] - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(e.X[i] - ax - dx * t, e.Z[i] - az - dz * t) > o.spec.half + e.spec.half) return; const c = [id[e.o + i], id[o.o + j], id[o.o + j + 1], t], h = -gap(c, false); if (h > 3.5) X.push([...c, Math.min(h, 4.6)]); });
function gap([p, a, b, t], d = true) { return lerp(Y0[a], Y0[b], t) - Y0[p] + (d ? lerp(D[a], D[b], t) - D[p] : 0); }
const held = new Set(), hold = () => { let n = 0; for (const c of X) if (-gap(c) < c[4] - 0.03) { n++; held.add(c); } return n; };
const L2 = 45 * 45, wd = (e) => 1 / Math.max(1, e.ds);
/** Legkisebb négyzetek konjugált gradienssel: sima korrekció + egyező magasság a közös burkolaton. */
function solve(C) {
  const diag = new Float64Array(N), rhs = new Float64Array(N), w0 = new Float64Array(N), S = []; for (const e of E) for (let i = 0; i < e.n; i++) { const a = id[e.o + i], b = id[e.o + i + 1], w = wd(e) * 8, m = w * (stiff.get(e.o + i) || 1); S.push(a, b, m); w0[a] += (w * e.ds * e.ds) / L2 / 2; w0[b] += (w * e.ds * e.ds) / L2 / 2; }
  for (let i = 0; i < N; i++) { if (!w0[i]) w0[i] = 1; } for (const e of E) if (e.tunnel) for (let i = 0; i <= e.n; i++) w0[id[e.o + i]] = 1e4; for (let i = 0; i < N; i++) diag[i] = w0[i];
  for (let k = 0; k < S.length; k += 3) { diag[S[k]] += S[k + 2]; diag[S[k + 1]] += S[k + 2]; } for (const [p, a, b, t, w, h = 0] of C) { const r = (1 - t) * Y0[a] + t * Y0[b] - Y0[p] + h; diag[p] += w; diag[a] += w * (1 - t) * (1 - t); diag[b] += w * t * t; rhs[p] += w * r; rhs[a] -= w * (1 - t) * r; rhs[b] -= w * t * r; }
  const mul = (x, o) => { for (let i = 0; i < N; i++) o[i] = w0[i] * x[i]; for (let k = 0; k < S.length; k += 3) { const a = S[k], b = S[k + 1], v = S[k + 2] * (x[a] - x[b]); o[a] += v; o[b] -= v; } for (const [p, a, b, t, w] of C) { const v = w * (x[p] - (1 - t) * x[a] - t * x[b]); o[p] += v; o[a] -= (1 - t) * v; o[b] -= t * v; } };
  const x = D, r = new Float64Array(N), q = new Float64Array(N), z = new Float64Array(N), d = new Float64Array(N); mul(x, q); let rz = 0; for (let i = 0; i < N; i++) { r[i] = rhs[i] - q[i]; z[i] = r[i] / diag[i]; d[i] = z[i]; rz += r[i] * z[i]; } const e0 = rz; let it = 0;
  for (; it < 900 && rz > e0 * 1e-10; it++) { mul(d, q); let dq = 0; for (let i = 0; i < N; i++) dq += d[i] * q[i]; const al = rz / dq; let n = 0; for (let i = 0; i < N; i++) { x[i] += al * d[i]; r[i] -= al * q[i]; z[i] = r[i] / diag[i]; n += r[i] * z[i]; } const be = n / rz; rz = n; for (let i = 0; i < N; i++) d[i] = z[i] + be * d[i]; } return it;
}
const stiff = new Map(), steep = () => { let n = 0, m = 0; for (const e of E) for (let i = 0; i < e.n; i++) { const a = id[e.o + i], b = id[e.o + i + 1], g = Math.abs(Y0[b] - Y0[a]) / e.ds, h = Math.abs(Y0[b] + D[b] - Y0[a] - D[a]) / e.ds; if (h > Math.max(g + 0.012, 0.1)) { n++; m = Math.max(m, h); stiff.set(e.o + i, (stiff.get(e.o + i) || 1) * 4); } } return n + ' (legnagyobb ' + (m * 100).toFixed(0) + '%)'; }; // túl meredekké vált szakaszok merevítése
const stat = (C, t) => { let n = 0, m = 0; for (const [p, a, b, u] of C) { const d = Math.abs(lerp(Y0[a] + D[a], Y0[b] + D[b], u) - Y0[p] - D[p]); if (d > 0.05) n++; if (d > m) m = d; } console.log(t, 'közös pontok', C.length, '5 cm-nél nagyobb eltérés', n, 'legnagyobb', m.toFixed(2)); };
for (let k = 0; k < 7; k++) { const C = pairs(); stat(C, k + '. kör előtt:'); const it = solve([...C, ...[...held].map((c) => [c[0], c[1], c[2], c[3], 60, c[4]])]); stat(C, `   után (${it} lépés):`); console.log('   csökkenő szabad magasság', hold(), '/', X.length, 'legnagyobb', Math.max(...X.map((c) => c[4] + gap(c))).toFixed(2), 'meredekebb', steep()); }
let mv = 0, mx = 0, g0 = 0, g1 = 0; for (let i = 0; i < N; i++) { if (Math.abs(D[i]) < 0.01) D[i] = 0; if (D[i]) mv++; mx = Math.max(mx, Math.abs(D[i])); } for (const e of E) for (let i = 0; i < e.n; i++) { const a = id[e.o + i], b = id[e.o + i + 1]; g0 = Math.max(g0, Math.abs(Y0[b] - Y0[a]) / e.ds); g1 = Math.max(g1, Math.abs(Y0[b] + D[b] - Y0[a] - D[a]) / e.ds); } console.log('módosult pont', mv, '/', N, 'legnagyobb mozgatás', mx.toFixed(2), 'm; legnagyobb lejtő', (g0 * 100).toFixed(1), '→', (g1 * 100).toFixed(1), '%');
// felhajtó mellett futó utca: ahol a két út már külön szinten van, de a pályájuk még egymásba lóg, ott az alárendelt út kissé kijjebb kerül (a csomópontok a helyükön maradnak)
const PX = new Map(); for (const e of E) {
  if (CSAK || e.tunnel || e.n < 4) continue; const need = new Float64Array(e.n + 1); let any = false;
  for (let i = 1; i < e.n; i++) {
    const x = e.X[i], z = e.Z[i], y = at(e, i); net.hash.query(x - 13, z - 13, x + 13, z + 13, ({ e: o, i: j }) => {
      if (o === e || o.tunnel) return; const mine = e.flag[i] === 1, his = o.flag[j] === 1; const sub = mine === his ? e.rank < o.rank || (e.rank === o.rank && e.id < o.id) : his, ge = Math.min(i, e.n - i) * e.ds / 22, go = Math.min(j, o.n - j) * o.ds / 22; if (!(sub ? ge >= 0.7 || ge >= go : go < 0.7 && ge > go)) return; // az alárendelt út mozdul, kivéve, ha a csomópontja nem engedi
      const ax = o.X[j], az = o.Z[j], dx = o.X[j + 1] - ax, dz = o.Z[j + 1] - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; if (t < -0.05 || t > 1.05) return; const c = (e.TX[i] * dx + e.TZ[i] * dz) / Math.sqrt(l2); if (Math.abs(c) < 0.8) return;
      const dy = Math.abs(lerp(at(o, j), at(o, j + 1), t) - y); if (dy < 0.3 || dy > 4.4) return; const u = x - ax - dx * t, v = z - az - dz * t, d = Math.hypot(u, v), w = e.spec.half + o.spec.half + 0.4; if (d >= w) return;
      const lat = u * -e.TZ[i] + v * e.TX[i], q = (lat >= 0 ? 1 : -1) * Math.min(7, w - d); if (Math.abs(q) > Math.abs(need[i])) need[i] = q; any = true;
    });
  }
  if (!any) continue; const R = 34, out = new Float64Array(e.n + 1); for (let i = 1; i < e.n; i++) { let b = 0; for (let k = Math.max(1, i - Math.ceil(R / e.ds)); k <= Math.min(e.n - 1, i + Math.ceil(R / e.ds)); k++) { const f = Math.abs(k - i) * e.ds / R, w = f < 0.25 ? 1 : f < 1 ? 0.5 + 0.5 * Math.cos(((f - 0.25) / 0.75) * Math.PI) : 0; if (Math.abs(need[k] * w) > Math.abs(b)) b = need[k] * w; } const m = Math.min(i, e.n - i) * e.ds, g = Math.min(1, m / 22); out[i] = b * g * g * (3 - 2 * g); } PX.set(e, out);
}
let sh = 0; for (const v of PX.values()) sh = Math.max(sh, ...v.map(Math.abs)); console.log('oldalra tolt utak', PX.size, 'legfeljebb', sh.toFixed(1), 'm');
if (!process.argv.includes('--proba')) {
  const { meta, P } = BpData.roads, cm = (k) => Math.round((Y0[k] + D[k]) * 100), ny = new Int32Array(V), out = new Int16Array(meta.samples); for (let i = 0; i < V; i++) ny[i] = cm(i); let q = 0; for (const e of E) for (let i = 1; i <= e.n; i++) out[q++] = cm(id[e.o + i]) - cm(id[e.o + i - 1]); if (q !== meta.samples) throw new Error('hibás darabszám');
  const enc = (o) => { const y = new Uint8Array(o.length * 2); for (let i = 0; i < o.length; i++) { y[i] = o[i] & 255; y[o.length + i] = (o[i] >> 8) & 255; } return y; }, ox = words(P.x), oz = words(P.z), nx = new Int32Array(P.nx.buffer), nz = new Int32Array(P.nz.buffer); let p0 = 0;
  for (const e of E) { const S = PX.get(e); if (S) { let px = nx[e.a.id], pz = nz[e.a.id], dx = 0, dz = 0; for (let i = 1; i < e.n; i++) { const x = Math.round((e.X[i] - e.TZ[i] * S[i]) * 10), z = Math.round((e.Z[i] + e.TX[i] * S[i]) * 10); ox[p0 + i - 1] = x - px - dx; oz[p0 + i - 1] = z - pz - dz; dx = x - px; dz = z - pz; px = x; pz = z; } } p0 += e.n - 1; } P.x = enc(ox); P.z = enc(oz);
  P.ny = new Uint8Array(ny.buffer); P.y = enc(out); for (const k of LAPOS) P.fl[k] = 0;
  const parts = {}, L = []; let o = 0; for (const k in P) { parts[k] = [o, P[k].length]; o += P[k].length; L.push(Buffer.from(P[k])); } meta.parts = parts; meta.sima = 1; const head = fs.readFileSync(FILE, 'utf8').split('\n')[0]; fs.writeFileSync(FILE, `${head}\nexport const meta = ${JSON.stringify(meta)};\nexport const data = '${zlib.deflateSync(Buffer.concat(L), { level: 9 }).toString('base64')}';\n`); console.log('kész', FILE, (fs.statSync(FILE).size / 1024).toFixed(0), 'kB');
}
