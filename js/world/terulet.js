// Síkbeli területszámítás az utakhoz: egyesítés, kivonás, lekerekítés, és a kész terület kirajzolása lappal, szegéllyel, oldalfallal.
import { ShapeUtils, Vector2 } from 'three';
import C from '../lib/clipper.js';

const S = 1000, { ClipType: CT, PolyType: PT, PolyFillType: PF, JoinType: JT, EndType: ET } = C; // milliméteres rács egy helyi nullpont körül

/** Négyszög vagy sokszög [[x, z], …] pontokból, mindig azonos körüljárással. */
export function path(pts, ox, oz) {
  const q = pts.map((p) => ({ X: Math.round((p[0] - ox) * S), Y: Math.round((p[1] - oz) * S) })); if (C.Clipper.Area(q) < 0) q.reverse(); return q;
}
export function disc(x, z, r, ox, oz, n = 28) { const P = []; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; P.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return path(P, ox, oz); }
function run(op, A, B, out, strict = false) { const c = new C.Clipper(); c.StrictlySimple = strict; if (A.length) c.AddPaths(A, PT.ptSubject, true); if (B && B.length) c.AddPaths(B, PT.ptClip, true); c.Execute(op, out, PF.pftNonZero, PF.pftNonZero); return out; }
export const union = (A, B) => run(CT.ctUnion, B ? A.concat(B) : A, null, new C.Paths());
export const minus = (A, B) => (A.length && B.length ? run(CT.ctDifference, A, B, new C.Paths()) : A);
export const common = (A, B) => (A.length && B.length ? run(CT.ctIntersection, A, B, new C.Paths()) : []);
export function grow(A, d) { const o = new C.ClipperOffset(2, 0.012 * S), r = new C.Paths(); o.AddPaths(A, JT.jtRound, ET.etClosedPolygon); o.Execute(r, d * S); return r; }
/** A 2·r-nél keskenyebb, hosszú szilánkok elhagyása: ezek mindkét oldalukra falat kapnának, és magányos falcsonknak látszanának. Ahol nincs ilyen, a terület változatlan. */
export function clean(A, r = 0.035) {
  if (!A.length) return A; const thin = minus(A, grow(grow(A, -r), r * 1.6)).filter((p) => Math.abs(C.Clipper.Area(p)) > 0.02 * S * S); return thin.length ? minus(A, grow(thin, 0.002)) : A;
}
/** A belső (homorú) sarkok lekerekítése r sugárral; a külső sarkok maradnak. */
export const fillet = (A, r) => union(grow(grow(union(A), r), -r), A);
export const areaOf = (A) => { let a = 0; for (const p of A) a += C.Clipper.Area(p); return a / (S * S); };
export const inside = (A, x, z, ox, oz) => { let n = 0; const p = { X: Math.round((x - ox) * S), Y: Math.round((z - oz) * S) }; for (const q of A) { const r = C.Clipper.PointInPolygon(p, q); if (r === -1) return true; if (r) n++; } return (n & 1) === 1; };

/** Összefüggő foltok lyukakkal: [{outer: [[x, z]…], holes: [[[x, z]…]…]}]; a morzsák és a hajszálvékony tüskék kimaradnak (ezektől a háromszögelés rossz lapot is rajzolna). */
export function shapes(A, ox, oz, min = 0.02, again = true) {
  const t = run(CT.ctUnion, A, null, new C.PolyTree(), true), out = [], conv = (p) => C.Clipper.CleanPolygon(p, 4).map((v) => [v.X / S + ox, v.Y / S + oz]);
  for (const e of C.JS.PolyTreeToExPolygons(t)) { if (Math.abs(C.Clipper.Area(e.outer)) < min * S * S) continue; if (again && e.holes.length) { out.push(...shapes(minus([e.outer], grow(e.holes, 0.003)), ox, oz, min, false)); continue; } /* a szélig érő lyuk így kinyílik */ const outer = conv(e.outer); if (outer.length < 3) continue; out.push({ outer, holes: e.holes.filter((h) => Math.abs(C.Clipper.Area(h)) > 0.01 * S * S).map(conv).filter((h) => h.length > 2) }); }
  return out;
}

/**
 * Terület vízszintes lapja. y(x, z): magasság, uv(x, z): textúrahely.
 * step: a hosszabb háromszögélek felezése, ha a felszín nem sík (0: nem kell)
 */
export function emitTop(gb, list, y, layer, col, uv, step = 0) {
  for (const { outer, holes } of list) {
    const V = outer.concat(...holes); let T = ShapeUtils.triangulateShape(outer.map(([x, z]) => new Vector2(x, z)), holes.map((h) => h.map(([x, z]) => new Vector2(x, z))));
    for (let k = 0; step && k < 4; k++) { // az azonos élek mindkét oldalon ugyanott feleződnek, így nem nyílik rés
      const mid = new Map(), N = []; let any = false; const m = (a, b) => { const p = V[a], q = V[b]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= step) return -1; const key = a < b ? a * 65536 + b : b * 65536 + a; if (!mid.has(key)) { mid.set(key, V.length); V.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); } any = true; return mid.get(key); };
      for (const [a, b, c] of T) {
        const ab = m(a, b), bc = m(b, c), ca = m(c, a), n = (ab >= 0) + (bc >= 0) + (ca >= 0);
        if (!n) N.push([a, b, c]); else if (n === 3) N.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
        else { const [p, q, r, pq, qr, rp] = n === 1 ? (ab >= 0 ? [a, b, c, ab, bc, ca] : bc >= 0 ? [b, c, a, bc, ca, ab] : [c, a, b, ca, ab, bc]) : ab < 0 ? [b, c, a, bc, ca, ab] : bc < 0 ? [c, a, b, ca, ab, bc] : [a, b, c, ab, bc, ca]; if (n === 1) N.push([p, pq, r], [pq, q, r]); else N.push([p, pq, r], [pq, q, qr], [pq, qr, r]); void rp; }
      }
      T = N; if (!any) break;
    }
    const q0 = gb.count; for (const [x, z] of V) { const t = uv(x, z); gb.vert(x, y(x, z), z, 0, 1, 0, t[0], t[1], layer, 0, col); }
    for (const [a, b, c] of T) { const A = V[a], B = V[b], D = V[c], k = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (k < 0) gb.i.push(q0 + a, q0 + b, q0 + c); else if (k > 0) gb.i.push(q0 + a, q0 + c, q0 + b); }
  }
}
/** Végigmegy a terület határán; f(a, b, nx, nz, hossz): élszakasz a kifelé mutató normálissal. */
export function rim(list, f) {
  for (const { outer, holes } of list) for (const r of [outer, ...holes]) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l > 0.01) f(a, b, dz / l, -dx / l, l); }
}
/** Függőleges fal az a–b él mentén, a kifelé mutató oldalról látható. */
export const wallQuad = (gb, a, b, ya, yb, la, lb, layer, col, l) => gb.quad([b[0], yb, b[1]], [b[0], lb, b[1]], [a[0], la, a[1]], [a[0], ya, a[1]], layer, col, [0, 0, 0.25, l / 4]);
