// A világ összeállítása és csempénkénti, folyamatos betöltése (streaming) a játékos körül.
import * as THREE from 'three';
import { TILE, QUALITY, walkOn } from '../config.js';
import { WORLD } from './mapdata.js';
import { Geography, NX, NZ } from './geography.js';
import { BP } from '../terkep.js';
import { BpGeo } from './bpfold.js';
import { BpNet } from './bpnet.js';
import { loadBp, BpData } from './bpadat.js';
import { RoadNet } from './roadnet.js';
import { Railway } from './railway.js';
import { emitRail, emitCrossing, emitHall, hallWalls, hallAreas } from './railmesh.js';
import { GeoB, rgb } from './geobuilder.js';
import { stations, emitStrip, emitNode, nodeSteps, resolveTrams, railPieces } from './roadmesh.js';
import { placeLots, finishLot, lotStrip, emitLot, lotObstacles, lotPoint, SERVICE } from './lots.js';
import { campusArea, campusRoofs, campusSolids, campusStrip, emitEntrance, emitGate } from './korhaz.js';
import { PARKS, placeBuildings, emitBuilding } from './buildings.js';
import { RealHouses } from './valos.js';
import { listLandmarks, listRealLandmarks, emitLandmark, emitBridge, emitPortal } from './landmarks.js';
import { lampGeometry, postGeometry, scatterTrees, scatterLamps } from './props.js';
import { planYard } from './houses.js';
import { planStreet } from './utcakep.js';
import { Cover } from './talaj.js';
import { City, T as LT } from './varos.js';
import { planCourts, parkSpots } from './palyak.js';
import { Flora } from './flora.js';
import { Signals } from './signals.js';
import { TramTracks, Drape } from './villamos.js';
import { Rails } from './vasut.js';
import { RoadFaults } from './uthiba.js';
import { Islands } from './sziget.js';
import { emitQuay } from './rakpart.js';
import { worksMaterial } from '../traffic/works.js';
import { RoadSigns } from './signs.js';
import { M, U } from './materials.js';
import { inside } from './terulet.js';
import { labelTexture, priceTexture } from './textures.js';
import { SpatialHash, makeOBB, circleOBB, clamp, lerp, smoothstep, fbm, noise2 } from '../core/utils.js';

const TC = TILE / WORLD.cell; // cella / csempe
const FINE = 80; // a házak finom részleteinek mezőmérete (m), a csempe egész osztója
const SINK = new Proxy({}, { get: () => () => {} }); // elnyeli a csak távolról látszó részeket
const UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();

export class World {
  constructor(scene) {
    this.scene = scene;
    this.tiles = new Map(); this.live = new Set(); this.lazy = BP;
    this.queue = [];
    this.solids = new SpatialHash(32);
    this.treeSolids = new SpatialHash(16);
    this.barriers = new SpatialHash(16); // szalagkorlát, táblák, oszlopok, kerítések
  }

  async init(progress) {
    const step = async (p, t) => { progress(p, t); await new Promise((r) => setTimeout(r, 0)); };
    await step(0.12, 'Domborzat, folyók…');
    if (BP) await loadBp();
    const geo = (this.geo = BP ? new BpGeo() : new Geography());
    await step(0.25, 'Úthálózat…');
    const net = (this.net = BP ? new BpNet(geo) : new RoadNet(geo)); if (BP) { geo.net = net; for (const e of net.edges) if (e.tunnel) e.f0 = e.flag.slice(); }
    this.tramLines = resolveTrams(net); if (BP) { this.tram = net.tram = new TramTracks(net); this.rails = net.rails = new Rails(net); } if (BP && BpData.islands) { this.islands = new Islands(net.tram, geo); this.tram.flush = true; this.tram.top3 = (x, z, y) => this.islands.high(x, z, y); }
    const rail = (this.rail = net.rail = new Railway(net, geo));
    this.lots = placeLots(net, geo);
    const plots = this.lots.filter((l) => !l.real), real = this.lots.filter((l) => l.real); net.elevate([...plots.map((l) => ({ e: l.e, s0: l.s - l.w / 2 - 4, s1: l.s + l.w / 2 + 4 })), ...rail.flats()], rail.overs());
    rail.elevate();
    this.gaps = new Map();
    for (const l of plots) { finishLot(net, l); this.gaps.set(l.e, [...(this.gaps.get(l.e) || []), l.gap]); }
    // az átjáróknál megszakad a járda és a szegély
    for (const c of rail.level) this.gaps.set(c.e, [...(this.gaps.get(c.e) || []), ...[1, -1].map((side) => ({ side, s0: c.s - c.ext, s1: c.s + c.ext }))]);
    for (const l of real) if (l.gate) this.gaps.set(l.e, [1, -1].map((side) => ({ side, s0: l.e.len - 13, s1: l.e.len + 1 })));
    for (const [e, L] of this.gaps) e.cuts = [...new Set(L.flatMap((g) => [g.s0, g.s1]))].sort((a, b) => a - b);
    this.faults = net.faults = new RoadFaults(this); // kátyúk, fekvőrendőrök
    this.station = this.lots.find((l) => l.type === 'station');
    this.hospitals = this.lots.filter((l) => l.type === 'hospital');
    await step(0.36, 'Terep igazítása…');
    this.holes = new Set();
    if (BP) for (const l of this.lots) { const s = l.real ? campusStrip(l) : lotStrip(l), m = s.flat + 4; geo.extra.insert(s, Math.min(s.ax, s.bx) - m, Math.min(s.az, s.bz) - m, Math.max(s.ax, s.bx) + m, Math.max(s.az, s.bz) + m); }
    if (BP) for (const s of [...this.tram.strips(), ...this.rails.strips()]) geo.extra.insert(s, Math.min(s.ax, s.bx) - 9, Math.min(s.az, s.bz) - 9, Math.max(s.ax, s.bx) + 9, Math.max(s.az, s.bz) + 9);
    else { geo.carve([...net.strips(), ...rail.strips(), ...this.lots.map(lotStrip)]); for (const e of net.edges) if (e.tunnel) this._holes(e); }
    net.extendTunnels();
    await step(0.48, 'Városok, házak…');
    this.landmarks = BP ? listRealLandmarks(net, geo, this.lots) : listLandmarks(net, this.lots);
    const reserved = [...this.lots.map((l) => l.obb), ...real.flatMap(campusArea), ...this.landmarks.map((l) => l.obb), ...rail.lines.flatMap(hallAreas)];
    this.buildings = BP ? [] : placeBuildings(net, geo, reserved).list; if (BP) { this.houses = new RealHouses(this, reserved); this.cover = new Cover(); this.city = new City(this); }
    const add = (o) => this.solids.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
    for (const o of this.buildings) add(o);
    for (const o of this.landmarks) add(o.f === 'heroes' ? makeOBB(o.x, o.z, 4, 4, o.obb.ux, o.obb.uz) : o.obb);
    for (const l of this.lots) (l.real ? campusSolids(l) : lotObstacles(l)).forEach(add);
    for (const l of rail.lines) hallWalls(l).forEach(add);
    // udvarok: kerítés, kocsibeálló, medence, növények
    this.pads = []; this.padHash = new SpatialHash(24); for (const b of this.buildings) if (b.t === 'house') planYard(this, b); for (const [x, z, hl, hw, ux, uz] of this.pads) { const o = makeOBB(x, z, hl, hw, ux, uz); this.padHash.insert(o, x - o.r, z - o.r, x + o.r, z + o.r); }
    this.signals = new Signals(net);
    await step(0.62, 'Csempék kiosztása…');
    this._assign();
    this._townPts = new SpatialHash(80);
    for (const n of net.nodes) if (n.town && !n.junction) this._townPts.insert(n, n.x - 150, n.z - 150, n.x + 150, n.z + 150);
    this.flora = new Flora(this, this.scene); this.rev = 0;
    this.lotAreas = [...this.lots.map((l) => l.obb), ...this.lots.filter((l) => l.real).flatMap((l) => [...campusRoofs(l), ...l.pads, makeOBB(l.x0 + l.vx * 8, l.z0 + l.vz * 8, 8, 9, l.ux, l.uz)])];
    this.lampGeo = lampGeometry(); this.postGeo = postGeometry();
    this._shared();
    this._far();
    this.signals.buildLamps(this.scene);
    this._labels();
    this.roadSigns = new RoadSigns(this, this.scene);
    this._barriers();
  }

  /** Szilárd utcai tárgy: x, z közép, hl/hw fél méret, y: talajszint, kind: 'rail' | 'sign' | 'pole' | 'wall'. */
  barrier(x, z, hl, hw, ux, uz, y, kind) { const o = makeOBB(x, z, hl, hw, ux, uz); o.y = y; o.kind = kind; this.barriers.insert(o, x - o.r, z - o.r, x + o.r, z + o.r); return o; }
  _barriers() {
    const { net } = this, post = (x, z, y, kind, r = 0.09) => this.barrier(x, z, r, r, 1, 0, y, kind); if (this.lazy) { this.roadSigns.sort(); return; }
    for (const e of net.edges) for (const p of railPieces(net, e, this.gaps.get(e))) this.barrier(p.x, p.z, p.hl, 0.07, p.ux, p.uz, p.y, 'rail');
    for (const s of this.roadSigns.list) post(s.x, s.z, s.y, 'sign');
    for (const b of this.roadSigns.boards) this.barrier(b.x, b.z, b.w * 0.46, 0.1, Math.cos(b.ry), -Math.sin(b.ry), b.y, 'sign');
    for (const n of this.signals.nodes) for (const h of n.heads) if (h.pole) post(h.px, h.pz, h.y, 'pole', 0.11);
    for (const c of this.rail.level) for (const g of c.gates) { post(g.x, g.z, g.y, 'pole', 0.24); post(g.x - g.tx * 0.9 - g.tz * 0.35, g.z - g.tz * 0.9 + g.tx * 0.35, g.y, 'pole'); }
  }

  /** A terepháló kihagyott cellái az alagútszájaknál. */
  _holes(e) {
    const { net, geo } = this, c = WORLD.cell;
    {
      const w = e.spec.half + e.spec.walk + 5;
      for (let i = 0; i <= e.n; i++) {
        for (let a = -w; a <= w; a += 4) {
          const p = net.pose(e, 1, i * e.ds, a), ci = Math.floor((p.x - WORLD.minX) / c), cj = Math.floor((p.z - WORLD.minZ) / c);
          if (geo.need) geo.need(ci, cj); const q = cj * NX + ci, h = [geo.height[q], geo.height[q + 1], geo.height[q + NX], geo.height[q + NX + 1]];
          const lo = Math.min(...h) - p.y, hi = Math.max(...h) - p.y;
          if (hi > 1.5 && lo < 8.2) this.holes.add(q);
        }
      }
    }
  }

  tileAt(x, z) { return this.tiles.get(this._key(Math.floor((x - WORLD.minX) / TILE), Math.floor((z - WORLD.minZ) / TILE))); }
  _key(ix, iz) { return ix * 1000 + iz; }

  /** A ház besorolása a finom részletek mezőjébe. */
  _cell(b, tile) {
    const i = Math.floor((b.x - WORLD.minX) / FINE), j = Math.floor((b.z - WORLD.minZ) / FINE), k = this._key(i, j); this.cells ||= new Map(); this.liveCells ||= new Set();
    if (!this.cells.has(k)) this.cells.set(k, { x: WORLD.minX + (i + 0.5) * FINE, z: WORLD.minZ + (j + 0.5) * FINE, tile, list: [], mesh: null, busy: false }); this.cells.get(k).list.push(b);
  }
  /** Párkányok, korlátok, kerítésrácsok: csak a közeli mezőké van a memóriában. A legközelebbi hiányzó mezőt adja vissza. */
  _cellScan(x, z, r) {
    const D = (c) => Math.hypot(Math.max(0, Math.abs(c.x - x) - FINE / 2), Math.max(0, Math.abs(c.z - z) - FINE / 2)); let best = null, bd = r + 45;
    for (const c of this.liveCells) { const d = D(c); if (d > r + 150) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; this.liveCells.delete(c); } else c.mesh.visible = c.tile.state === 2 && d < r + (c.mesh.visible ? 12 : 0); }
    const n = Math.ceil((r + 45) / FINE) + 1, i0 = Math.floor((x - WORLD.minX) / FINE), j0 = Math.floor((z - WORLD.minZ) / FINE);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = this.cells.get(this._key(i0 + i, j0 + j)); if (!c || c.mesh || c.busy) continue; const d = D(c); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  *_cellSteps(c) {
    c.busy = true; const gb = new GeoB(); for (const b of c.list) { if (b.emit) b.emit(gb); else emitBuilding(SINK, b, gb); yield; }
    const g = gb.build(c.x, c.z); yield; c.busy = false; if (!g) { c.list = []; this.cells.forEach((v, k) => { if (v === c) this.cells.delete(k); }); return; }
    const m = new THREE.Mesh(g, M.static); m.castShadow = m.receiveShadow = true; m.visible = false; m.position.set(c.x, 0, c.z); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; c.mesh = m; this.liveCells.add(c); this.scene.add(m);
  }

  _assign() {
    const nx = Math.ceil((WORLD.maxX - WORLD.minX) / TILE), nz = Math.ceil((WORLD.maxZ - WORLD.minZ) / TILE);
    for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
      const x0 = WORLD.minX + ix * TILE, z0 = WORLD.minZ + iz * TILE;
      this.tiles.set(this._key(ix, iz), { ix, iz, x0, z0, size: TILE, cx: x0 + TILE / 2, cz: z0 + TILE / 2, strips: [], samples: [], nodes: [], items: [], state: 0 });
    }
    const put = (x, z, f) => { const t = this.tileAt(x, z); if (t) f(t); };
    const { net } = this, tmp = {};
    if (this.lazy) for (const s of net.spans) put(s.X[s.n >> 1], s.Z[s.n >> 1], (t) => t.items.push((gb) => emitBridge(gb, net, s)));
    else for (const e of net.edges) {
      const st = stations(e);
      for (let i = 0; i < st.length - 1; i++) { net.pose(e, 1, (st[i][0] + st[i + 1][0]) / 2, 0, tmp); put(tmp.x, tmp.z, (t) => { t.strips.push([e, st[i], st[i + 1]]); if (e.town) t.town = true; }); }
      for (let i = 1; i < e.n; i++) put(e.X[i], e.Z[i], (t) => t.samples.push({ e, i }));
      for (const o of this.faults.list(e)) put(o.x, o.z, (t) => t.items.push((gb) => this.faults.emit(gb, e, o)));
      net.pose(e, 1, e.len / 2, 0, tmp);
      if (e.flag.includes(1)) put(tmp.x, tmp.z, (t) => t.items.push((gb) => emitBridge(gb, net, e)));
    }
    for (const l of this.rail.lines) {
      for (let i = 0; i < l.n; i++) put((l.X[i] + l.X[i + 1]) / 2, (l.Z[i] + l.Z[i + 1]) / 2, (t) => t.items.push((gb) => emitRail(gb, net, this.rail, l, i)));
      for (const k of [0, l.n]) put(l.X[k], l.Z[k], (t) => t.items.push((gb) => emitHall(gb, l, k)));
    }
    if (this.rails) { for (const r of this.rails.list) for (let i = 0; i < r.n; i++) put((r.X[i] + r.X[i + 1]) / 2, (r.Z[i] + r.Z[i + 1]) / 2, (t) => (t.vas ||= []).push([r, i])); for (const p of this.rails.plats) put(p.x, p.z, (t) => t.items.push((gb) => this.rails.plat(gb, p))); }
    if (this.tram) for (const t0 of this.tram.list) for (let i = 0; i < t0.n; i++) put(t0.X[i], t0.Z[i], (t) => (t.rails ||= []).push([t0, i]));
    for (const c of this.rail.level) put(c.x, c.z, (t) => t.items.push((gb) => emitCrossing(gb, c)));
    if (!this.lazy) for (const n of net.nodes) put(n.x, n.z, (t) => t.nodes.push(n));
    for (const p of net.portals) { net.pose(p.e, 1, p.s, 0, tmp); put(tmp.x, tmp.z, (t) => t.items.push((gb) => emitPortal(gb, net, p))); }
    for (const b of this.buildings) put(b.x, b.z, (t) => { t.items.push((gb) => emitBuilding(gb, b)); this._cell(b, t); if (b.plants) (t.plants ||= []).push(...b.plants); });
    for (const l of this.landmarks) put(l.x, l.z, (t) => t.items.push((gb) => emitLandmark(gb, this.geo, l)));
    for (const l of this.lots) {
      if (!l.real) { put(l.zx, l.zz, (t) => t.items.push((gb) => emitLot(gb, l, net))); continue; }
      for (const b of l.blocks) { b.geo = this.geo; put(b.x, b.z, (t) => { t.items.push((gb) => emitBuilding(gb, b)); this._cell(b, t); }); }
      put(l.zx, l.zz, (t) => t.items.push((gb) => emitEntrance(gb, l))); if (l.gate) put(l.gate.x, l.gate.z, (t) => t.items.push((gb) => emitGate(gb, l, net)));
    }
  }

  _shared() {
    const idx = [];
    for (let j = 0; j < TC; j++) for (let i = 0; i < TC; i++) { const a = j * (TC + 1) + i; idx.push(a, a + TC + 1, a + 1, a + 1, a + TC + 1, a + TC + 2); }
    this.terrainIndex = new THREE.Uint16BufferAttribute(idx, 1);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.maxX - WORLD.minX + 4000, WORLD.maxZ - WORLD.minZ + 4000), M.water);
    w.rotation.x = -Math.PI / 2; w.position.set((WORLD.minX + WORLD.maxX) / 2, this.geo.water || 0, (WORLD.minZ + WORLD.maxZ) / 2); w.receiveShadow = false;
    this.scene.add(w); this.water = w;
    this.lampHeadGeo = new THREE.BoxGeometry(0.26, 0.05, 0.6);
    this.lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.poolGeo = new THREE.PlaneGeometry(19, 19); this.poolGeo.rotateX(-Math.PI / 2);
    this.lampPts = new THREE.PointsMaterial({ map: M.glow, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc078, fog: false });
  }

  _vertexLook(x, z, q, out) {
    // out: [r,g,b, mező, homok]
    if (this.geo.look) { this.geo.look(x, z, q, out); return; }
    const g = this.geo, sh = g.shore[q], fo = g.forest[q] / 255, rd = g.roadDist[q];
    const d = Math.hypot(x + 120, z);
    const n = noise2(x / 60, z / 60);
    let r = 0.125 + n * 0.06, gg = 0.2 + n * 0.05, b = 0.055;
    if (fo > 0.3) { const t = smoothstep(0.3, 0.7, fo); r = lerp(r, 0.085, t); gg = lerp(gg, 0.125, t); b = lerp(b, 0.04, t); }
    let park = 0; for (const [px, pz, pr] of PARKS) park = Math.max(park, 1 - smoothstep(pr - 4, pr + 10, Math.hypot(x - px, z - pz)));
    if (x > -240 && d < 640 && rd < 200) { r = lerp(0.25, 0.1, park); gg = lerp(0.24, 0.215, park); b = lerp(0.205, 0.05, park); } // belvárosi udvarok, közte zöld parkok
    else if (park) { r = lerp(r, 0.1, park); gg = lerp(gg, 0.215, park); }
    out[5] = x > -240 && d < 640 && rd < 200 ? 0.95 * (1 - park) : 0;
    out[0] = r; out[1] = gg; out[2] = b;
    let near = 60;
    this._townPts.query(x, z, x, z, (t) => { near = Math.min(near, Math.hypot(x - t.x, z - t.z) - 90); });
    const rural = smoothstep(1640, 1820, Math.hypot(x, z)) * smoothstep(0, 60, near) * (1 - smoothstep(0.1, 0.3, fo)) * smoothstep(8, 22, rd) * smoothstep(20, 60, sh);
    out[3] = rural * smoothstep(0.34, 0.42, fbm(x / 520 + 31, z / 520, 2)) * (g.borderDist(x, z) > 0 ? 1 : 0);
    out[4] = 1 - smoothstep(2, 16, sh);
  }

  _terrain(t) {
    const g = this.geo, i0 = t.ix * TC, j0 = t.iz * TC, n = (TC + 1) * (TC + 1), c = WORLD.cell;
    const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * 3), K = new Float32Array(n * 3), o = [];
    let lo = Infinity; // a csúcsok a csempe közepéhez képest tárolódnak: így a térkép szélén is pontosak
    for (let j = 0; j <= TC; j++) for (let i = 0; i <= TC; i++) {
      const gi = Math.min(NX - 1, i0 + i), gj = Math.min(NZ - 1, j0 + j), q = gj * NX + gi, k = j * (TC + 1) + i, H = g.height;
      const x = WORLD.minX + gi * c, z = WORLD.minZ + gj * c, h = H[q];
      P[k * 3] = x - t.cx; P[k * 3 + 1] = h; P[k * 3 + 2] = z - t.cz; lo = Math.min(lo, h);
      const dx = (H[gj * NX + Math.min(NX - 1, gi + 1)] - H[gj * NX + Math.max(0, gi - 1)]) / (2 * c), dz = (H[Math.min(NZ - 1, gj + 1) * NX + gi] - H[Math.max(0, gj - 1) * NX + gi]) / (2 * c), l = Math.hypot(dx, 1, dz);
      Nn[k * 3] = -dx / l; Nn[k * 3 + 1] = 1 / l; Nn[k * 3 + 2] = -dz / l;
      this._vertexLook(x, z, q, o);
      C[k * 3] = o[0]; C[k * 3 + 1] = o[1]; C[k * 3 + 2] = o[2]; K[k * 3] = o[3]; K[k * 3 + 1] = o[4]; K[k * 3 + 2] = o[5] || 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('aMask', new THREE.BufferAttribute(K, 3));
    let index = this.terrainIndex;
    const bad = [];
    for (const q of this.holes) { const gi = q % NX - i0, gj = Math.floor(q / NX) - j0; if (gi >= 0 && gi < TC && gj >= 0 && gj < TC) bad.push(gj * TC + gi); }
    if (bad.length) { const s = new Set(bad), a = this.terrainIndex.array; index = new THREE.Uint16BufferAttribute(Array.from(a).filter((_, i) => !s.has(Math.floor(i / 6))), 1); }
    geo.setIndex(index); geo.computeBoundingSphere();
    const tx = this.cover && this.cover.texture(t), m = new THREE.Mesh(geo, tx ? M.terrainOf(tx) : M.terrain); if (tx) t.coverTex = [tx, m.material]; m.receiveShadow = true; m.matrixAutoUpdate = false;
    void lo;
    return m;
  }

  /** Durva távoli domborzat az egész országra. */
  _far() {
    if (this.lazy) return this._farReal();
    const S = 8, nx = Math.floor((NX - 1) / S), nz = Math.floor((NZ - 1) / S), H = this.geo.height, P = [], C = [], K = [], I = [], o = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const gi = i * S, gj = j * S; let m = Infinity;
      for (let b = -S; b <= S; b += 2) for (let a = -S; a <= S; a += 2) m = Math.min(m, H[clamp(gj + b, 0, NZ - 1) * NX + clamp(gi + a, 0, NX - 1)]);
      const x = WORLD.minX + gi * WORLD.cell, z = WORLD.minZ + gj * WORLD.cell;
      this._vertexLook(x, z, gj * NX + gi, o);
      P.push(x, m - 5, z); C.push(o[0], o[1], o[2]); K.push(o[3], 0, 0);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aMask', new THREE.Float32BufferAttribute(K, 3));
    g.setIndex(new THREE.Uint32BufferAttribute(I, 1)); g.computeVertexNormals();
    this.scene.add(new THREE.Mesh(g, M.terrain));
  }

  /** Távoli domborzat a valódi térképhez: 160 méteres rács, a közeli csempék alá süllyesztve. */
  _farReal() {
    const g = this.geo, c = 160, nx = Math.floor((WORLD.maxX - WORLD.minX) / c), nz = Math.floor((WORLD.maxZ - WORLD.minZ) / c), P = [], C = [], K = [], I = [], o = [], w = g.tw;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = WORLD.minX + i * c, z = WORLD.minZ + j * c; let m = Infinity; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const p = clamp(i * 4 + a, 0, g.tw - 1), q = clamp(j * 4 + b, 0, g.th - 1); m = Math.min(m, g.T[q * w + p]); } if (m < 2) m = -4; else for (let b = -160; m > 5 && b <= 160; b += 32) for (let a = -160; a <= 160; a += 32) if (g.shoreAt(x + a, z + b) < -6) { m = 5; break; } /* kis tó: a durva domborzat a víz alatt marad */ g.look(x, z, -1, o); P.push(x, m - 6, z); C.push(o[0], o[1], o[2]); K.push(o[3], 0, 0); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); f.setAttribute('aMask', new THREE.Float32BufferAttribute(K, 3)); f.setIndex(new THREE.Uint32BufferAttribute(I, 1)); f.computeVertexNormals(); this.scene.add(new THREE.Mesh(f, M.terrain));
  }

  /** Városi terület-e a pont? A valódi térképen a beépítés, az országtérképen a középponttól mért távolság dönt. */
  isCity(x, z, r = 1700) { return this.geo.kindAt ? this.geo.kindAt(x, z) > 0 : Math.hypot(x, z) < r; }

  /** Egy csempe előkészítése a valódi térképen: terep, utcák, táblák, házak, udvarok a környező élek mentén. */
  *_prep(t) {
    const { net, geo } = this, tmp = {}, put = (x, z, f) => { const q = this.tileAt(x, z); if (q) f(q); }; if (t.prep) return; t.prep = true;
    for (const [a, b] of geo.missing(t.ix, t.iz)) { if (!geo.ready[b * geo.bx + a]) geo._make(a, b); yield; }
    const L = [...net.edgesNear(t.cx, t.cz, TILE / 2 + 85)], LN = []; let k = 0;
    for (const e of L) {
      if (e.done) continue; e.done = true; const st = stations(e); if (e.tunnel) this._holes(e);
      for (let i = 0; i < st.length - 1; i++) { net.pose(e, 1, (st[i][0] + st[i + 1][0]) / 2, 0, tmp); put(tmp.x, tmp.z, (q) => q.strips.push([e, st[i], st[i + 1]])); }
      for (let i = 1; i < e.n; i++) put(e.X[i], e.Z[i], (q) => q.samples.push({ e, i }));
      if (e.decked && e.flag.includes(1)) put(e.X[e.n >> 1], e.Z[e.n >> 1], (q) => q.items.push((gb) => emitBridge(gb, net, e, true)));
      for (const o of this.faults.list(e)) put(o.x, o.z, (q) => q.items.push((gb) => this.faults.emit(gb, e, o)));
      for (const p of railPieces(net, e, this.gaps.get(e))) this.barrier(p.x, p.z, p.hl, 0.07, p.ux, p.uz, p.y, 'rail'); this.roadSigns.edge(e);
      for (const n of [e.a, e.b]) if (!n.done) { n.done = true; put(n.x, n.z, (q) => q.nodes.push(n)); this.roadSigns.node(n); if (n.signal) LN.push(n); }
      if (++k % 6 === 0) yield;
    }
    t.items.push((gb) => emitQuay(gb, this, t));
    if (this.islands) { // villamospálya, szigetek; a szélükön bója vagy szalagkorlát: ezeken nem lehet áthajtani
      const T = this.islands.tile(t.ix, t.iz); for (const o of T.polys) t.items.push((gb) => this.islands.emit(gb, o, (x, z) => geo.groundAt(x, z), (x, z) => net.roadClear(x, z, 0.1) && !this.islands.at(x, z))); for (const { k: kind, P } of T.lines) { if (kind) t.items.push((gb) => this.islands.emitRail(gb, P)); for (let i = 0; i < P.length - 1; i++) { const [a, ya, b] = P[i], [c, yc, d] = P[i + 1], l = Math.hypot(c - a, d - b); if (l > 0.05) this.barrier((a + c) / 2, (b + d) / 2, Math.max(0.31, l / 2), 0.07, (c - a) / l, (d - b) / l, (ya + yc) / 2, 'rail'); } } yield;
    }
    if (this.city) { yield* this.city.prepare(t); planCourts(this, t); yield; }
    // a szomszéd csempék házai is kellenek: a fák, kerítések, táblák hozzájuk igazodnak
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { this.houses.tile(t.ix + a, t.iz + b); yield; }
    for (const n of LN) for (const h of this.signals.fit(n, this.solids)) if (h.pole && !h.wall) this.barrier(h.px, h.pz, 0.11, 0.11, 1, 0, h.y, 'pole');
    k = 0; for (const b of this.houses.tile(t.ix, t.iz)) {
      const n = this.pads.length; this.houses.plan(b); for (let i = n; i < this.pads.length; i++) { const [x, z, hl, hw, ux, uz] = this.pads[i], o = makeOBB(x, z, hl, hw, ux, uz); this.padHash.insert(o, x - o.r, z - o.r, x + o.r, z + o.r); }
      t.items.push((gb) => emitBuilding(gb, b)); this._cell(b, t); if (b.yard) (t.plants ||= []).push(...b.yard.plants); if (++k % 8 === 0) yield;
    }
    this.roadSigns.sort();
  }

  inGap(e, s, side, m = 0) {
    const g = this.gaps.get(e);
    return !!g && g.some((q) => q.side === side && s > q.s0 - m && s < q.s1 + m);
  }

  _build(t, q) { for (const s of this._steps(t, q)) void s; }
  /** Egy csempe építése apró lépésekben, hogy menet közben ne akassza meg a képet. */
  *_steps(t, q) {
    const grp = new THREE.Group(), { net } = this; let k0 = 0; t.state = 1; if (this.lazy) yield* this._prep(t);
    if (this.cover) yield* this.cover.paint(t);
    grp.add(this._terrain(t)); yield;
    // fák: a törzsük helye az utcabútorokhoz is kell
    const trees = this.city ? yield* this.city.trees(t, q.trees) : scatterTrees(this, t, q.trees); if (t.plants) trees.push(...t.plants); yield;
    if (!t.solid) for (const a of trees) if (a.k !== 5 && !(a.k === 7 && a.s < 0.6)) { const w = clamp(0.28 * a.s, 0.12, 0.5), s = makeOBB(a.x, a.z, w, w, 1, 0); s.tree = true; this.treeSolids.insert(s, a.x - 1, a.z - 1, a.x + 1, a.z + 1); }
    if (this.city && !t.solid) yield* this.city.furniture(t);
    const gb = new GeoB();
    for (const [e, a, b] of t.strips) { emitStrip(gb, net, e, a, b, this.gaps.get(e)); if (++k0 % 8 === 0) yield; }
    for (const n of t.nodes) { yield* nodeSteps(gb, net, n); if (n.signal) this.signals.emit(gb, n, this.lazy ? this.solids : null); if (n.border) this._borderPost(gb, n); yield; }
    if (t.rails) { // a vágányok a kész útfelületre kerülnek; a csempe szélén a szomszéd utcáira is
      const D = new Drape(t.rails), g2 = new GeoB(), h = TILE / 2; D.add(gb); yield; const near = (x, z) => x > D.x0 - 9 && x < D.x1 + 9 && z > D.z0 - 9 && z < D.z1 + 9;
      if (D.x0 < t.cx - h + 14 || D.x1 > t.cx + h - 14 || D.z0 < t.cz - h + 14 || D.z1 > t.cz + h - 14) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = (a || b) && this.tileAt(t.cx + a * TILE, t.cz + b * TILE); if (!q || q === t) continue; for (const [e, s0, s1] of q.strips) { const p = net.pose(e, 1, (s0[0] + s1[0]) / 2, 0); if (near(p.x, p.z) && Math.max(Math.abs(p.x - t.cx), Math.abs(p.z - t.cz)) < h + 14) emitStrip(g2, net, e, s0, s1, this.gaps.get(e)); } for (const n of q.nodes) if (near(n.x, n.z) && Math.max(Math.abs(n.x - t.cx), Math.abs(n.z - t.cz)) < h + 30) emitNode(g2, net, n); yield; }
      D.add(g2); const top = (x, z, y) => D.at(x, z, y); for (const [r, i] of t.rails) { this.tram.emit(gb, r, i, top); if (++k0 % 6 === 0) yield; }
    }
    if (t.vas) { // vasúti és HÉV-vágányok
      const M = this.city.around(t.ix, t.iz, LT.MUNKA), mast = (x, z) => M.some((m) => Math.abs(m.x - x) < 42 && Math.abs(m.z - z) < 42 && Math.hypot(m.x - x, m.z - z) < 42); let n = 0;
      for (const [r, i] of t.vas) { this.rails.emit(gb, r, i, this); if (!t.solid) { this.rails.masts(gb, r, i, this, mast); this._cell({ x: r.X[i], z: r.Z[i], emit: (g) => this.rails.fine(g, r, i) }, t); } if (++n % 14 === 0) yield; }
    }
    for (const f of t.items) { f(gb); yield; }
    const g = gb.build(t.cx, t.cz); yield;
    if (g) { const m = new THREE.Mesh(g, M.static); m.castShadow = m.receiveShadow = true; grp.add(m); t.staticMesh = m; }
    if (this.islands) { const m = this.islands.mesh(this.islands.tile(t.ix, t.iz), t.cx, t.cz, (this.bojaMat ||= worksMaterial())); if (m) grp.add(m); yield; }
    if (this.city) { const m = this.city.netMesh(t); if (m) grp.add(m); yield; }
    const o = new THREE.Object3D();
    t.trees = [];
    if (trees.length) { const im = this.flora.tile(t, trees); t.trees.push(im); grp.add(im); }
    yield;
    // közvilágítás
    const lamps = this._lamps(t); yield;
    if (lamps.length) this._lampMeshes(t, lamps, grp);
    // parkoló autók, utcabútor
    if (!t.street && this.carTypes) { t.street = true; t.list0 = trees; yield; const st = planStreet(this, t, this.carTypes); t.cars = st.cars; if (t.spots) yield* parkSpots(this, t, this.carTypes, t.cars); for (const q of st.items) this._cell(q, t); t.list0 = null; yield; }
    t.group = grp; t.state = 2; this.live.add(t); t.solid = true; t.list = trees; this.rev++;
    grp.position.set(t.cx, 0, t.cz); grp.updateMatrixWorld(true); grp.traverse((m) => { m.matrixAutoUpdate = false; });
    this.scene.add(grp);
  }

  /** Egy csempe lámpái: a felmért lámpák, és ahol egy sincs felmérve a közelben, a számított oszlopok. */
  _lamps(t) {
    if (!this.city) return scatterLamps(this, t); const real = this.city.lamps(t), all = this.city.around(t.ix, t.iz, LT.LAMPA, LT.PARKLAMPA, LT.FUGGO, LT.TORONY), H = new Map(), S = 34; for (const a of all) { const k = Math.floor(a.x / S) * 1e4 + Math.floor(a.z / S); if (!H.has(k)) H.set(k, []); H.get(k).push(a); }
    const near = (x, z) => { const i = Math.floor(x / S), j = Math.floor(z / S); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of H.get((i + a) * 1e4 + j + b) || []) if (Math.hypot(q.x - x, q.z - z) < S) return true; return false; }; return real.concat(scatterLamps(this, t).filter((l) => !near(l.x, l.z)));
  }
  _lampMeshes(t, lamps, grp) {
    const o = new THREE.Object3D(), head = lamps.length, road = lamps.filter((a) => !a.k), park = lamps.filter((a) => a.k === 1), high = lamps.filter((a) => a.k === 3), pts = [], add = (geo, mat, n) => { if (!n) return null; const m = new THREE.InstancedMesh(geo, mat, n); grp.add(m); return m; };
    const heads = add(this.lampHeadGeo, this.lampHeadMat, head), pools = add(this.poolGeo, M.pool, head), poles = add(this.lampGeo, M.prop, road.length + high.length), posts = add(this.postGeo, M.prop, park.length); let i = 0, p = 0, q = 0;
    for (const a of lamps) {
      const x = a.x - t.cx, z = a.z - t.cz, k = a.k || 0, s = a.s || 1, top = k === 0 ? 7.13 * s : k === 1 ? a.s - 0.28 : k === 2 ? a.s : a.s - 0.2, r = k === 0 ? 1.85 : k === 3 ? 1.85 : 0, sx = Math.sin(a.r), sz = Math.cos(a.r);
      if (k === 0 || k === 3) { o.scale.set(1, k ? a.s / 7.4 : s, 1); o.position.set(x, a.y, z); o.rotation.set(0, a.r, 0); o.updateMatrix(); poles.setMatrixAt(p++, o.matrix); } else if (k === 1) { o.scale.set(1, a.s / 4.2, 1); o.position.set(x, a.y, z); o.rotation.set(0, a.r, 0); o.updateMatrix(); posts.setMatrixAt(q++, o.matrix); }
      o.scale.set(k === 1 ? 1.15 : 1, k === 1 ? 5 : 1, k === 1 ? 0.5 : 1); o.position.set(x + sx * r, a.y + top, z + sz * r); o.rotation.set(0, a.r, 0); o.updateMatrix(); heads.setMatrixAt(i, o.matrix);
      const w = k === 1 ? 0.72 : k === 3 ? 1.8 : 1; o.scale.set(w, 1, w); o.position.set(x + sx * (k === 0 ? 3 : 0), a.gy, z + sz * (k === 0 ? 3 : 0)); o.quaternion.setFromUnitVectors(UP, _n.set(a.nx, 1, a.nz).normalize()); o.updateMatrix(); pools.setMatrixAt(i++, o.matrix); pts.push(x + sx * r, a.y + top - 0.08, z + sz * r);
      if (t.solid || k === 2) continue; const b = makeOBB(a.x, a.z, 0.12, 0.12, 1, 0); b.tree = true; this.treeSolids.insert(b, a.x - 1, a.z - 1, a.x + 1, a.z + 1);
    }
    for (const m of [poles, posts, heads, pools]) if (m) m.computeBoundingSphere(); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); pg.computeBoundingSphere();
    const glow = new THREE.Points(pg, this.lampPts); grp.add(glow); pools.renderOrder = 2; glow.renderOrder = 3; t.night = [pools, glow]; pools.visible = glow.visible = U.uNight.value > 0.3;
  }

  /** Távolra került csempe felszabadítása (az ütközők és a helyfoglalás megmaradnak). */
  _drop(t) {
    this.scene.remove(t.group);
    t.group.traverse((m) => {
      if (m.isInstancedMesh) m.dispose();
      else if (m.geometry) { if (m.geometry.index === this.terrainIndex) m.geometry.index = null; m.geometry.dispose(); } // a közös indextömb marad
    });
    if (t.coverTex) { for (const x of t.coverTex) x.dispose(); t.coverTex = t.cover = null; } t.group = t.staticMesh = t.night = null; t.trees = []; t.list = null; t.state = 0; this.live.delete(t); this.rev++;
  }

  /** Betöltött csempék a pont r sugarú környezetében. */
  tilesNear(x, z, r) {
    const out = [], i0 = Math.floor((x - r - WORLD.minX) / TILE), i1 = Math.floor((x + r - WORLD.minX) / TILE), j0 = Math.floor((z - r - WORLD.minZ) / TILE), j1 = Math.floor((z + r - WORLD.minZ) / TILE);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const t = this.tiles.get(this._key(i, j)); if (t && t.state === 2) out.push(t); } return out;
  }
  /** Nőhet-e itt fűcsomó; c: {y, h (magasság), c (szín)} */
  grassAt(x, z, c) {
    const g = this.geo, y = g.heightAt(x, z), D = this.geo.kindAt ? (this.isCity(x, z) ? 1000 : 9000) : Math.hypot(x + 120, z), t = this.tileAt(x, z); if (!t || t.state !== 2 || y < 3 || (this.islands && this.islands.at(x, z)) || g.shoreAt(x, z) < 3 || !this.net.isClear(x, z, 1.55)) return false;
    const cv = this.cover ? this.cover.at(t, x, z) : -1; if ((cv >= 0 && cv !== 3) || (this.rails && this.rails.near(x, z, 3.1))) return false; // csak gyepen nő fű
    let park = cv === 3 || (!!this.geo.parkAt && this.geo.parkAt(x, z) > 0); for (const [px, pz, pr] of PARKS) if (Math.hypot(x - px, z - pz) < pr) park = true; if (!park && (D < 1720 || t.town) && this.net.isClear(x, z, 9) === false) return false; if (!park && x > -260 && D < 680) return false; // a települések útszéli gyepe nyírott
    const hit = (o) => (circleOBB(x, z, 0.6, o) ? true : undefined); if (this.solids.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6, hit) || this.padHash.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6, hit)) return false;
    for (const o of this.lotAreas) if (Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && circleOBB(x, z, 0.5, o)) return false;
    const q = Math.round((z - WORLD.minZ) / WORLD.cell) * NX + Math.round((x - WORLD.minX) / WORLD.cell), o = this._look || (this._look = []); this._vertexLook(x, z, q, o); if (cv !== 3 && (o[3] > 0.55 || o[4] > 0.4 || o[5] > 0.3)) return false; if (cv === 3) { o[0] = 0.088; o[1] = 0.165; o[2] = 0.04; }
    const urban = D < 1750 || t.town || cv === 3; c.y = y; c.h = cv === 3 ? 0.17 + 0.06 * noise2(x / 9, z / 9) : urban ? 0.3 + 0.12 * noise2(x / 9, z / 9) : 0.42 + 0.4 * noise2(x / 13, z / 13); c.w = urban ? 0.5 : 0.85; const v = (cv === 3 ? 1.15 : 0.6) + 0.22 * noise2(x / 5 + 9, z / 5); c.c = [(o[0] / 0.078) * v, (o[1] / 0.108) * v, (o[2] / 0.033) * v]; return true;
  }

  _borderPost(gb, n) {
    const a = n.arms[0], h = a.e.spec.half, p = net0(this.net, a);
    for (const [u, c] of [[0, 0xce2939], [1, 0xf4f4f4], [2, 0x477050]]) gb.box(n.x - p.dx * 1, n.y + 0.2 + (2 - u) * 0.35, n.z - p.dz * 1, 0.15, h, n.y + 0.55 + (2 - u) * 0.35, p.dx, p.dz, 26, rgb(c));
    for (const s of [-1, 1]) gb.box(n.x + p.dz * h * s, n.y - 1, n.z - p.dx * h * s, 0.3, 0.3, n.y + 3, p.dx, p.dz, 26, rgb(0xf4f4f4));
  }

  /** Feliratok: kórházak homlokzata és távolról is látható névtáblák, városnévtáblák. */
  _labels() {
    this.labels = []; this.signs = []; const cache = new Map(), tex = (text, o) => { const k = text + o.bg; if (!cache.has(k)) cache.set(k, labelTexture(text, o)); return cache.get(k); };
    const plane = (tex, w, h, x, y, z, ry, dbl) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: dbl ? THREE.DoubleSide : THREE.FrontSide }));
      m.position.set(x, y, z); m.rotation.y = ry; m.updateMatrix(); m.matrixAutoUpdate = false;
      this.scene.add(m); this.labels.push(m); return m;
    };
    const price = () => (this._price ||= priceTexture());
    for (const l of this.lots) {
      const hos = l.type === 'hospital', ry = Math.atan2(-l.vx, -l.vz);
      const f = (u, v) => lotPoint(l, u, v);
      if (l.real) { this._campusLabels(l, plane, ry); continue; }
      if (hos) {
        const top = (l.big ? 28 : l.child ? 14 : 17.5) - 1.6;
        let p = f(0, 30.2); plane(labelTexture(l.name, { bg: '#f7f7f2', fg: '#b3151c', w: 1024, h: 128, size: 82, border: '#b3151c' }), 24, 3, p[0], l.y + top, p[1], ry);
        p = f(-4, 19.35); plane(labelTexture('SÜRGŐSSÉGI OSZTÁLY', { bg: '#c81f27', w: 768, h: 72, size: 52, border: null, radius: 4 }), 11, 1.03, p[0], l.y + 4.85, p[1], ry);
      } else if (l.type === 'service') {
        const T = SERVICE.tunnel, S = SERVICE.pump, put = (tx, w, h, u, v, y, r) => { const p = f(u, v); this.signs.push(plane(tx, w, h, p[0], l.y + y, p[1], r)); }, ru = Math.atan2(l.ux, l.uz);
        for (const s of [-1, 1]) { put(price(), 1.86, 5.1, -31.2 + s * 0.215, 1.7, 3.72, ru + (s > 0 ? 0 : Math.PI)); put(tex('AUTÓMOSÓ', { bg: '#0b6f7a', w: 512, h: 112, size: 84, border: null, radius: 2 }), 4.5, 0.98, T.u + s * (T.hl + 0.17), T.v, T.h + 0.2, ru + (s > 0 ? 0 : Math.PI)); }
        put(tex('TANK 24', { bg: '#0b6f7a', w: 512, h: 72, size: 62, border: null, radius: 2 }), 3.6, 0.5, S.u, 11.4 - 7.52, 5.42, ry); put(tex('SHOP · KÁVÉ · PÉKÁRU', { bg: '#0b6f7a', w: 768, h: 80, size: 56, border: null, radius: 2 }), 7.6, 0.79, S.u, 21.16, 3.58, ry);
      } else {
        const p = f(-5, 23.45); plane(labelTexture('ORSZÁGOS MENTŐSZOLGÁLAT · KÖZPONTI ÁLLOMÁS', { bg: '#ffd21a', fg: '#12402a', w: 1536, h: 80, size: 60, border: null, radius: 2 }), 24, 1.25, p[0], l.y + 5.2, p[1], ry);
      }
    }
  }

  /** Valódi kórház és mentőállomás feliratai: a bejárat fölött, az előtető szélén és a kapunál. */
  _campusLabels(l, plane, ry) {
    ry += Math.PI; const f = (u, v) => lotPoint(l, u, v), put = (text, o, w, h, u, v, y, r = ry) => { const p = f(u, v); return plane(labelTexture(text, o), w, h, p[0], l.y + y, p[1], r); };
    if (l.type === 'station') { put('ORSZÁGOS MENTŐSZOLGÁLAT', { bg: '#ffd21a', fg: '#12402a', w: 1024, h: 96, size: 66, border: null, radius: 2 }, 9, 0.84, 0, 0.16, 4.35); }
    else {
      const dep = l.street ? Math.max(2.2, Math.min(l.zone.v - 5.2, 5)) : clamp(l.zone.v + 2.6, 5, 9); put(l.id === 'koranyi' ? 'FELVÉTELI AMBULANCIA' : l.child ? 'GYERMEK SÜRGŐSSÉGI' : 'SÜRGŐSSÉGI OSZTÁLY', { bg: '#c4161f', w: 1024, h: 64, size: 50, border: null, radius: 1 }, 8.2, 0.5, 0, dep + 0.07, 4.62);
      put('MENTŐBEJÁRAT', { bg: '#c4161f', w: 512, h: 72, size: 52, border: null, radius: 3 }, 3.2, 0.45, 0, 0.06, 3.15); put(l.name, { bg: '#f7f7f2', fg: '#b3151c', w: 1024, h: 96, size: l.name.length > 32 ? 46 : 58, border: '#b3151c' }, 8.6, 0.8, 0, dep - 0.05, 5.32);
    }
    if (l.gate) { const e = l.e, s = Math.min(e.ta + 5, e.len * 0.4), p = this.net.pose(e, 1, s, e.spec.half + 0.75); plane(labelTexture(l.type === 'station' ? 'MENTŐÁLLOMÁS' : 'MENTŐBEJÁRAT', { bg: '#0b57a4', w: 512, h: 128, size: 62, border: '#ffffff', radius: 8 }), 1.9, 0.48, p.x - p.tx * 0.36, p.y + 1.75, p.z - p.tz * 0.36, Math.atan2(-p.tx, -p.tz)); }
  }

  /** Csempék betöltése a megadott pont körül; budget: legfeljebb ennyi építés egy hívásban. */
  update(x, z, view, q, budget = 1, dirx = 0, dirz = 0) {
    let built = 0; if (this.job) { while (!this.job.next().done); this.job = null; built++; }
    let best = this._scan(x, z, view, dirx, dirz);
    while (best && built < budget) { this._build(best, q); built++; best = built < budget ? this._scan(x, z, view, dirx, dirz) : null; }
    for (let c; built < budget && (c = this._cellScan(x, z, q.fine)); built++) for (const s of this._cellSteps(c)) void s;
    if (built < budget) this._cellScan(x, z, q.fine); return built;
  }
  /** A környék házadatainak bevárása (indulás, új helyszín előtt). */
  async preload(x, z, r) { if (this.houses) await Promise.all([this.houses, this.cover.packs, this.city.packs].map((p) => p.preload(x, z, r))); }
  /** Menet közbeni betöltés: képkockánként legfeljebb ennyi ezredmásodperc. */
  stream(x, z, view, q, ms, dirx = 0, dirz = 0) {
    const best = this._scan(x, z, view, dirx, dirz), near = best && Math.hypot(best.cx - x, best.cz - z) < 330, c = this._cellScan(x, z, q.fine); if (!this.job) this.job = c && !near && c.tile.state === 2 ? this._cellSteps(c) : best ? this._steps(best, q) : null;
    const end = performance.now() + (near ? 24 : ms);
    while (this.job && performance.now() < end) if (this.job.next().done) this.job = null;
  }
  /** Láthatóság és részletesség frissítése; visszaadja a legsürgősebb hiányzó csempét. */
  _scan(x, z, view, dirx, dirz) {
    let best = null, bs = Infinity; if (this.houses) for (const p of this.packs ||= [this.houses, this.cover.packs, this.city.packs]) p.prefetch(x + dirx * 500, z + dirz * 500, view + 900);
    const R = view + TILE * 0.75;
    for (const t of this.live) {
      const dx = t.cx - x, dz = t.cz - z, d = Math.hypot(dx, dz);
      {
        const vis = d < R;
        if (!vis && d > R + 900) { this._drop(t); continue; }
        if (t.group.visible !== vis) t.group.visible = vis;
        if (vis) {
          for (const m of t.trees) m.castShadow = d < 330;
          if (t.staticMesh) t.staticMesh.castShadow = d < 420;
        }
      }
    }
    const i0 = Math.floor((x - R - WORLD.minX) / TILE), i1 = Math.floor((x + R - WORLD.minX) / TILE), j0 = Math.floor((z - R - WORLD.minZ) / TILE), j1 = Math.floor((z + R - WORLD.minZ) / TILE);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const t = this.tiles.get(this._key(i, j)); if (!t || t.state !== 0) continue; const dx = t.cx - x, dz = t.cz - z, d = Math.hypot(dx, dz); if (d < R && !(this.packs && !this.packs.every((p) => p.ready(i, j)))) { const s = d - (dx * dirx + dz * dirz) * 0.4; if (s < bs) { bs = s; best = t; } } }
    return best;
  }

  setNight(k) {
    const on = k > 0.3;
    for (const t of this.live) if (t.night) for (const m of t.night) m.visible = on;
    this.lampHeadMat.color.setRGB(0.5 + 1.9 * k, 0.52 + 1.2 * k, 0.55 + 0.35 * k);
    M.pool.opacity = 0.62 * k; this.lampPts.opacity = 0.75 * k;
  }

  updateLabels(cam) {
    const cx = cam.position.x, cz = cam.position.z;
    this.roadSigns.update(cx, cz); this.flora.update(cam);
    for (const m of this.signs) m.visible = Math.abs(m.position.x - cx) < 520 && Math.abs(m.position.z - cz) < 520;
  }

  /** A kirajzolt csomópont területe a pontnál: úttest, járda vagy semmi. */
  _area(x, z, y, e, out) {
    for (const n of [e.a, e.b]) {
      const q = n.area; if (!q || Math.abs(n.x - x) > q.r || Math.abs(n.z - z) > q.r) continue; const A = inside(q.A, x, z, q.ox, q.oz), W = !A && inside(q.W, x, z, q.ox, q.oz); if (!A && !W) continue;
      const h = this.net.nodeHeight(n, x, z); if (Math.abs(h - y) > 2.5) continue; out.y = h + (W ? q.top : 0); out.type = W ? 'walk' : 'road'; return out;
    }
    return null;
  }
  /**
   * Járófelület-magasság. y: a test jelenlegi magassága (híd/alagút szintjének eldöntéséhez).
   * out: {y, road (közeli útszakasz vagy null), type: 'road'|'walk'|'lot'|'ground'|'water'}
   */
  ground(x, z, y, out = {}) {
    const { net, geo } = this;
    let nr = net.nearest(x, z, 26, y); if (nr && Math.abs(nr.y - y) > 1.2) nr = net.deckAt(x, z, y) || nr; const rl = this.rail.nearest(x, z, 2.1);
    out.near = nr; out.type = 'ground';
    const t = geo.heightAt(x, z);
    out.y = t;
    if (nr) {
      const sp = nr.e.spec, foot = walkOn(sp, nr.lat), w = sp.half + foot, tip = nr.s < 0.01 || nr.s > nr.e.len - 0.01, a = tip ? Math.max(Math.abs(nr.lat), nr.d) : Math.abs(nr.lat); // az út végén túl a távolság számít
      if (nr.flag && a < w + 0.6 && Math.abs(nr.y - y) < 4.5) { const c = a > sp.half ? net.carriage(x, z, nr.y) : null; out.y = c ? c.y : nr.y + (foot && a > sp.half ? 0.16 : 0); out.type = a > sp.half && !c ? 'walk' : 'road'; return out; }
      if (!nr.flag) {
        const ar = this._area(x, z, y, nr.e, out); if (ar) return ar;
        const e = nr.e, n = nr.s < e.ta ? e.a : nr.s > e.len - e.tb ? e.b : null, near = n && Math.hypot(n.x - x, n.z - z), h = n ? net.nodeHeight(n, x, z) : nr.y; // a csomópont saját, a karokhoz simuló felszíne
        if (a < sp.half + (n && n.arms.length > 2 ? 0.9 : 0.1) || (n && n.rnd && near < n.rnd + 4)) { out.y = h; out.type = 'road'; return out; }
        const side = Math.sign(nr.lat);
        for (const l of this.lots) if (l.e === nr.e || Math.hypot(l.zx - x, l.zz - z) < 60) {
          const dx = x - l.x0, dz = z - l.z0, u = dx * l.ux + dz * l.uz, v = dx * l.vx + dz * l.vz;
          if (Math.abs(u) < l.w / 2 && v < l.d && (v > -0.5 || (l.e === nr.e && this.inGap(nr.e, nr.s, side)))) { out.y = l.y + 0.02; out.type = 'lot'; return out; }
          if (l.pads) for (const d of l.pads) if (circleOBB(x, z, 0.05, d)) { out.y = l.y + 0.02; out.type = 'lot'; return out; }
        }
        if (foot && a < w && !this.inGap(nr.e, nr.s, side)) { const c = net.carriage(x, z, h); out.y = c ? c.y : h + 0.16; out.type = c ? 'road' : 'walk'; return out; } // a járda csak ott van meg, ahol nem ér bele másik út
      }
    }
    if (this.islands && out.type !== 'road') { const q = this.islands.at(x, z, y); if (q) { out.y = q.y; out.type = q.k ? 'walk' : 'road'; return out; } }
    if (this.tram && out.type !== 'road') { const h = this.tram.top(x, z, y); if (h !== null) { out.y = Math.max(h, t); out.type = 'road'; return out; } }
    // vasúti pályatest: ágyazat, talpfák, hídpálya
    if (rl && Math.abs(rl.y - y) < 3) { out.y = Math.max(t, rl.y - 0.1); return out; }
    if (this.rails) { const h = this.rails.top(x, z, y); if (h !== null) { out.y = Math.max(h, t); return out; } }
    if (geo.quay) { const e = geo.shoreAt(x, z); if (e > -1.1 && e < 13.5 && geo.quay(x, z)) { const h = geo.deckTop(x, z); if (h !== null && h > t && h - y < 1.5) { out.y = h + 0.05; return out; } } }
    if (t < -0.6) { out.type = 'water'; }
    return out;
  }
}
function net0(net, a) { const s = a.dir === 1 ? 0 : a.e.len, p = net.pose(a.e, 1, s, 0); return { dx: p.tx * a.dir, dz: p.tz * a.dir }; }
export { QUALITY };
