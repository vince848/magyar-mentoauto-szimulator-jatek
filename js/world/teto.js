// Tetőidom tetszőleges alaprajz fölé: az ereszvonal egyenletesen húzódik befelé, és közben emelkedik (egyenes váz).
// A gyűrűk éleinek jobb oldalán van a ház; a belső udvarok ellentétes körüljárásúak.
const EPS = 1e-6;

/**
 * rings: [[ [x, z], … ], …]; speed(ri, i): az él befelé haladásának sebessége (0: függőleges oromfal vagy tűzfal);
 * from: a kezdő idő (negatív: túlnyúló eresz); max: eddig emelkedik; stops: idők, ahol a hajlás változik.
 * Vissza: { faces: [{ e: [ri, i], t0, t1, p: [a, b, b', a'] }], caps: [gyűrűk], end } vagy null, ha nem sikerült.
 */
export function skeleton(rings, speed, from, max, stops = []) {
  const E = [], faces = []; let loops = [];
  rings.forEach((r, ri) => {
    const L = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.02) return; const nx = dz / l, nz = -dx / l; L.push(E.length); E.push({ ri, i, nx, nz, dx: dx / l, dz: dz / l, c: nx * a[0] + nz * a[1], w: speed(ri, i) }); });
    // közel egy vonalba eső szomszédok együtt mozognak
    for (let k = 0; k < L.length; k++) { const a = E[L[k]], b = E[L[(k + 1) % L.length]]; if (Math.abs(a.nx * b.nz - a.nz * b.nx) < 0.07 && a.nx * b.nx + a.nz * b.nz > 0 && a.w !== b.w) a.w = b.w = Math.min(a.w, b.w); }
    loops.push(L.map((e, k) => { const i = E[e].i; return { e, x: r[i][0], z: r[i][1], k }; }));
  });
  if (E.length < 3 || E.length > 90) return null;
  // csúcs sebessége: a bejövő (a) és a kimenő (b) él eltolt egyenesének metszéspontja mozog
  const vel = (P) => { const n = P.length; for (let i = 0; i < n; i++) { const a = E[P[(i + n - 1) % n].e], b = E[P[i].e], d = a.nx * b.nz - a.nz * b.nx, v = P[i]; if (Math.abs(d) < 0.02) { v.vx = b.nx * b.w; v.vz = b.nz * b.w; v.flat = a.nx * b.nx + a.nz * b.nz < 0; } else { v.vx = (a.w * b.nz - b.w * a.nz) / d; v.vz = (b.w * a.nx - a.w * b.nx) / d; v.flat = false; } v.reflex = d > 0.02; } };
  const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.z - b.x * a.z; } return -s / 2; };
  let t = from; if (from) for (const P of loops) { vel(P); for (const v of P) { const s = Math.hypot(v.vx, v.vz), k = s > 2.2 ? 2.2 / s : 1; v.x += v.vx * from * k; v.z += v.vz * from * k; } }
  const a0 = loops.reduce((q, P) => q + area(P), 0), marks = [...stops, max].filter((q) => q > from + EPS && q <= max + EPS).sort((a, b) => a - b); let guard = 0;
  while (loops.length && t < max - EPS) {
    if (++guard > 160) return null; let dt = marks.find((q) => q > t + EPS) - t, ev = null;
    for (const P of loops) vel(P);
    for (let li = 0; li < loops.length; li++) { const P = loops[li], n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], e = E[p.e], l = (q.x - p.x) * e.dx + (q.z - p.z) * e.dz, r = (q.vx - p.vx) * e.dx + (q.vz - p.vz) * e.dz; if (r < -EPS) { const h = Math.max(0, -l / r); if (h < dt - EPS) { dt = h; ev = null; } } } }
    // homorú sarok nekifut egy szemközti élnek: a gyűrű kettéválik (vagy az udvar összeér a külső széllel)
    for (let li = 0; li < loops.length; li++) for (let i = 0; i < loops[li].length; i++) {
      const v = loops[li][i]; if (!v.reflex) continue; const pe = loops[li][(i + loops[li].length - 1) % loops[li].length].e;
      for (let lk = 0; lk < loops.length; lk++) for (let k = 0; k < loops[lk].length; k++) {
        const p = loops[lk][k], q = loops[lk][(k + 1) % loops[lk].length]; if (p.e === v.e || p.e === pe) continue; const e = E[p.e], D = e.nx * v.x + e.nz * v.z - (e.c + e.w * t), r = e.nx * v.vx + e.nz * v.vz - e.w; if (r > -EPS || D < -0.02) continue; const h = Math.max(0, -D / r); if (h > dt - EPS && !(h < dt + EPS && !ev)) continue; if (h > dt) continue;
        const X = v.x + v.vx * h, Z = v.z + v.vz * h, a = (X - p.x - p.vx * h) * e.dx + (Z - p.z - p.vz * h) * e.dz, b = (q.x + q.vx * h - X) * e.dx + (q.z + q.vz * h - Z) * e.dz; if (a < -1e-3 || b < -1e-3) continue; dt = h; ev = { li, i, lk, k };
      }
    }
    if (!(dt >= 0)) return null;
    if (dt > 1e-5) for (const P of loops) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; faces.push({ e: p.e, t0: t, t1: t + dt, p: [[p.x, p.z], [q.x, q.z], [q.x + q.vx * dt, q.z + q.vz * dt], [p.x + p.vx * dt, p.z + p.vz * dt]] }); }
    for (const P of loops) for (const v of P) { v.x += v.vx * dt; v.z += v.vz * dt; if (!Number.isFinite(v.x) || Math.abs(v.x) > 1e6) return null; } t += dt;
    if (ev) {
      const A = loops[ev.li], B = loops[ev.lk], v = A[ev.i], e = B[ev.k].e, w = { e, x: v.x, z: v.z };
      if (A === B) { const n = A.length, one = [], two = []; for (let i = ev.i; ; i = (i + 1) % n) { one.push(A[i]); if (i === ev.k) break; } for (let i = (ev.k + 1) % n; i !== ev.i; i = (i + 1) % n) two.push(A[i]); loops.splice(ev.li, 1, one, [w, ...two]); }
      else { const n = A.length, m = B.length, o = []; for (let i = 0; i <= ev.k; i++) o.push(B[i]); for (let i = 0; i < n; i++) o.push(A[(ev.i + i) % n]); o.push(w); for (let i = ev.k + 1; i < m; i++) o.push(B[i]); loops = loops.filter((q) => q !== A && q !== B); loops.push(o); }
    }
    // összement élek és elfogyott gyűrűk törlése
    loops = loops.map((P) => { let ch = true; while (ch && P.length > 2) { ch = false; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], e = E[p.e], l = (q.x - p.x) * e.dx + (q.z - p.z) * e.dz; if (l < 1e-3) { q.x = (p.x + q.x) / 2; q.z = (p.z + q.z) / 2; P.splice(i, 1); ch = true; break; } } } return P; }).filter((P) => P.length > 2 && Math.abs(area(P)) > 0.02);
  }
  for (const f of faces) { const q = E[f.e]; f.ri = q.ri; f.i = q.i; f.E = q; } return { faces, caps: loops.map((P) => P.map((v) => [v.x, v.z])), end: t, a0 };
}
export const areaR = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return -s / 2; };
/** A tető vetülete hézag és átfedés nélkül fedi-e az ereszvonalat (hibás idomot nem rajzolunk ki). */
export function roofOk(S) {
  if (!S) return false; const tol = Math.max(0.6, S.a0 * 0.006); let s = S.caps.reduce((q, r) => q + areaR(r), 0); for (const f of S.faces) { const a = areaR(f.p); if (a < -tol) return false; s += a; } return Math.abs(s - S.a0) < Math.max(0.6, S.a0 * 0.02);
}
