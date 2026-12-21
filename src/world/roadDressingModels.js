// @ts-check
import * as THREE from 'three';
import { instanceModel, UNIT_BOX } from '../render/instancing.js';
import { makeCanvas, toTex } from '../render/textures.js';
import { cloneSurface } from '../render/pbrSurfaces.js';
import { crossingsOf } from './layout/streets.js';

/**
 * Road dressing meshes (layout: world/layout/roadDressing.js):
 * - on the hills, every road is its own draped asphalt strip that follows the ground (the terrain sinks under it), with
 *   gravel shoulders along the highways and the lane dashes / edge lines draped on top;
 * - edge lines and stop lines on the flat; soft wheel-wear tracks in every lane;
 * - galvanized guardrails (posts + a beam that follows the slope) and talus boulders, sunk into the ground.
 * Everything is merged per chunk (one draw per chunk and material) or instanced.
 */
const CONFIG = {
  step: 1.5, across: 3, piece: 40,
  lift: { asphaltX: 0.04, asphaltZ: 0.05, shoulder: 0.03, line: 0.075 },
  shoulder: 1.2, dash: [3, 0.15],
  wear: { off: 0.85, w: 0.6, y: 0.004, opacity: 0.16, minLane: 2.6, gap: 1, piece: 20 },
  rail: { post: 2, postH: 0.75, beamY: 0.55, beamH: 0.3, color: '#b9c0c6' },
  rock: { sink: 0.28, colors: { hermon: '#8a8680', carmel: '#867d68', jerusalem: '#c9b995', crater: '#9e6c4a' } },
};

/** Point at distance t along an axis-aligned road line (axis, c), lateral offset l. */
const at = (axis, c, t, l) => (axis === 'z' ? [c + l, t] : [t, c + l]);

/** Accumulates draped quads (grids that follow the ground) into one geometry. */
class Drape {
  constructor() { /** @type {number[]} */ this.pos = []; /** @type {number[]} */ this.uv = []; /** @type {number[]} */ this.idx = []; }
  /**
   * A strip along (axis, c) from t0 to t1, laterally l0..l1; uv = world / tile, or (across, along / tile) when `uAcross`.
   * @param {(x:number, z:number) => number} ground
   */
  strip(axis, c, t0, t1, l0, l1, ground, lift, tile = 8, step = CONFIG.step, uAcross = false) {
    const n = Math.max(1, Math.ceil((t1 - t0) / step)), m = Math.max(1, Math.ceil(Math.abs(l1 - l0) / CONFIG.across));
    const base = this.pos.length / 3;
    const mid = (l0 + l1) / 2;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const t = t0 + ((t1 - t0) * i) / n, l = l0 + ((l1 - l0) * j) / m, [x, z] = at(axis, c, t, l);
      // Sample the ground a hair inside the strip: its edges must not pick up the curb or sidewalk next to it.
      const [gx, gz] = at(axis, c, t, l + Math.sign(mid - l) * Math.min(0.05, Math.abs(mid - l)));
      this.pos.push(x, ground(gx, gz) + lift, z);
      if (uAcross) this.uv.push(j / m, (t - t0) / tile); else this.uv.push(x / tile, z / tile);
    }
    // Wind so the faces point up whichever way the strip runs.
    // (along × across) points up for a north–south strip running +t / +l; each reversal flips it.
    const up = ((axis === 'z') !== (l1 < l0)) !== (t1 < t0), flip = !up;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = a + 1, d = a + m + 1, e = d + 1;
      if (flip) this.idx.push(a, b, d, b, e, d); else this.idx.push(a, d, b, b, d, e);
    }
  }
  /** @param {THREE.Object3D} parent @param {THREE.Material} mat */
  mesh(parent, mat, cast = false) {
    if (!this.idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = cast;
    parent.add(m);
  }
}

/** Materials drawn on top of the ground: pulled toward the camera so they never fight it. */
function decal(mat, units) {
  const m = cloneSurface(mat); // keeps the asphalt's macro variation and follows local texture overrides
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = units; return m; }

/** Soft dark wheel tracks: an alpha ramp across, streaky along. */
function wearTexture() {
  const W = 32, H = 256, { c, g } = makeCanvas(W, H);
  const grd = g.createLinearGradient(0, 0, W, 0);
  grd.addColorStop(0, '#000'); grd.addColorStop(0.3, '#fff'); grd.addColorStop(0.7, '#fff'); grd.addColorStop(1, '#000');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(0,0,0,${(Math.sin(y * 0.11) * 0.5 + 0.5) * 0.35})`; g.fillRect(0, y, W, 2); }
  const t = toTex(c, false);
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * @param {any} chunks @param {any} layout @param {any} M materials
 * @param {(x:number, z:number) => number} ground physics ground height
 * @param {(x:number, z:number) => boolean} inZone on a hill mesh?
 * @param {(x:number, z:number) => string} surfaceAt
 */
export function buildRoadDressingModels(chunks, layout, M, ground, inZone, surfaceAt) {
  const asphalt = decal(M.asphalt, -2), gravel = decal(M.gravel ?? M.asphalt, -1), line = decal(M.marking, -4);
  const wearMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: CONFIG.wear.opacity, alphaMap: wearTexture(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const L = CONFIG.lift, pieces = [];
  // Roads on the hills, cut into pieces (east–west ones leave the crossings to the north–south ones).
  for (const r of layout.roads) {
    const hw = r.width / 2, holes = r.axis === 'x' ? crossingsOf(r, layout.roads).map((c) => [c.at - c.half, c.at + c.half]) : [];
    for (let a = r.min; a < r.max - 0.01; a += CONFIG.piece) {
      const b = Math.min(r.max, a + CONFIG.piece), [mx, mz] = at(r.axis, r.c, (a + b) / 2, 0);
      if (!inZone(mx, mz)) continue;
      for (const [s0, s1] of minus([a, b], holes)) pieces.push({ x: mx, z: mz, r, a: s0, b: s1, hw });
    }
  }
  const free = (x, z) => { const s = surfaceAt(x, z); return s !== 'sidewalk' && s !== 'plaza' && s !== 'road'; };
  chunks.each(pieces, (p) => p, 'far', (g, list) => {
    const road = new Drape(), sh = new Drape();
    for (const p of list) {
      road.strip(p.r.axis, p.r.c, p.a, p.b, -p.hw, p.hw, ground, p.r.axis === 'x' ? L.asphaltX : L.asphaltZ);
      if (!p.r.highway) continue;
      for (const side of [-1, 1]) for (let t = p.a; t < p.b - 0.01; t += 4) { // gravel shoulders, only on open ground
        const t1 = Math.min(p.b, t + 4), [x, z] = at(p.r.axis, p.r.c, (t + t1) / 2, side * (p.hw + CONFIG.shoulder / 2));
        if (free(x, z)) sh.strip(p.r.axis, p.r.c, t, t1, side * p.hw, side * (p.hw + CONFIG.shoulder), ground, L.shoulder);
      }
    }
    road.mesh(g, asphalt); sh.mesh(g, gravel);
  });
  // Paint on the hills, draped: lane dashes and edge lines.
  const [dl, dw] = CONFIG.dash, paint = [];
  for (const d of layout.dashes) if (inZone(d.x, d.z) && d.y === undefined) paint.push({ x: d.x, z: d.z, axis: d.alongX ? 'x' : 'z', c: d.alongX ? d.z : d.x, a: (d.alongX ? d.x : d.z) - dl / 2, b: (d.alongX ? d.x : d.z) + dl / 2, w: dw });
  const flatEdges = [];
  for (const e of layout.roadLines?.edges ?? []) for (let a = e.a; a < e.b - 0.01; a += CONFIG.wear.piece) {
    const b = Math.min(e.b, a + CONFIG.wear.piece), [x, z] = at(e.axis, e.c, (a + b) / 2, 0), piece = { x, z, axis: e.axis, c: e.c, a, b, w: e.w };
    (inZone(x, z) ? paint : flatEdges).push(piece);
  }
  chunks.each(paint, (p) => p, 'near', (g, list) => {
    const d = new Drape();
    for (const p of list) d.strip(p.axis, p.c, p.a, p.b, -p.w / 2, p.w / 2, ground, L.line, 1, 1);
    d.mesh(g, line);
  });
  // Flat paint: edge lines and stop lines (boxes, like the dashes).
  const boxes = flatEdges.map((p) => ({ x: p.x, y: 0.012, z: p.z, sx: p.axis === 'x' ? p.b - p.a : p.w, sy: 0.02, sz: p.axis === 'x' ? p.w : p.b - p.a }));
  for (const s of layout.roadLines?.stops ?? []) if (!inZone(s.x, s.z)) boxes.push({ x: s.x, y: 0.012, z: s.z, sx: s.sx, sy: 0.02, sz: s.sz });
  chunks.each(boxes, (it) => it, 'near', (g, batch) => instanceModel(g, [{ geo: UNIT_BOX, mat: M.marking, cast: false }], batch));
  buildWear(chunks, layout, wearMat, inZone);
  buildRails(chunks, layout, ground);
  buildTalus(chunks, layout, ground);
}

/** [a, b] minus the holes. */
function minus([a, b], holes) {
  const out = [];
  let x = a;
  for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0])) { if (h1 <= x || h0 >= b) continue; if (h0 > x) out.push([x, h0]); x = Math.max(x, h1); }
  if (b > x + 0.01) out.push([x, b]);
  return out;
}

/** Two dark wheel tracks in every lane on the flat (not on the Ayalon's floor, not across crossings). */
function buildWear(chunks, layout, mat, inZone) {
  const W = CONFIG.wear, list = [];
  for (const r of layout.roads) {
    const hw = r.width / 2, bounds = [-hw, ...(r.dashes ?? []), hw].sort((a, b) => a - b);
    if (r.median) bounds.push(0); // the median splits the middle lane
    bounds.sort((a, b) => a - b);
    const holes = [...crossingsOf(r, layout.roads).map((c) => [c.at - c.half - W.gap, c.at + c.half + W.gap]), ...(r.cut ?? [])];
    for (let k = 0; k < bounds.length - 1; k++) {
      const l0 = bounds[k], l1 = bounds[k + 1];
      if (l1 - l0 < W.minLane) continue;
      const m = (l0 + l1) / 2;
      for (const [s0, s1] of minus([r.min, r.max], holes)) for (let a = s0; a < s1 - 0.01; a += W.piece) {
        const b = Math.min(s1, a + W.piece), [x, z] = at(r.axis, r.c, (a + b) / 2, m);
        if (inZone(x, z)) continue;
        for (const o of [-W.off, W.off]) list.push({ x, z, axis: r.axis, c: r.c, a, b, l: m + o });
      }
    }
  }
  chunks.each(list, (p) => p, 'near', (g, batch) => {
    const d = new Drape(), flat = () => 0;
    for (const p of batch) d.strip(p.axis, p.c, p.a, p.b, p.l - W.w / 2, p.l + W.w / 2, flat, W.y, 6, p.b - p.a, true);
    d.mesh(g, mat);
  });
}

/** Posts every 2 m and a beam that follows the ground between them. */
function buildRails(chunks, layout, ground) {
  const R = CONFIG.rail, rails = layout.props.guardrails ?? [];
  const steel = new THREE.MeshStandardMaterial({ color: R.color, metalness: 0.65, roughness: 0.4, side: THREE.DoubleSide });
  const posts = [], beams = [];
  for (const g of rails) {
    const n = Math.max(1, Math.round((g.b - g.a) / R.post));
    for (let k = 0; k <= n; k++) {
      const t = g.a + ((g.b - g.a) * k) / n, [x, z] = at(g.axis, g.c, t, 0);
      posts.push({ x, z, y: ground(x, z), sx: 0.12, sy: R.postH, sz: 0.12 });
      if (k < n) { const t1 = g.a + ((g.b - g.a) * (k + 1)) / n; beams.push({ x, z, g, t0: t, t1 }); }
    }
  }
  const postGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  chunks.each(posts, (p) => p, 'near', (g, batch) => instanceModel(g, [{ geo: postGeo, mat: steel }], batch));
  chunks.each(beams, (p) => p, 'near', (grp, batch) => {
    const pos = [], idx = [];
    for (const b of batch) {
      const [x0, z0] = at(b.g.axis, b.g.c, b.t0, 0), [x1, z1] = at(b.g.axis, b.g.c, b.t1, 0);
      const y0 = ground(x0, z0) + R.beamY, y1 = ground(x1, z1) + R.beamY, o = pos.length / 3;
      // A vertical band (double-sided) plus a narrow top lip.
      pos.push(x0, y0, z0, x1, y1, z1, x1, y1 + R.beamH, z1, x0, y0 + R.beamH, z0);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, steel);
    m.castShadow = true; m.receiveShadow = true;
    grp.add(m);
  });
}

/** Talus boulders: lumpy, colored per region, sunk into the slope. */
function buildTalus(chunks, layout, ground) {
  const K = CONFIG.rock, list = layout.props.talus ?? [];
  const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { // lumps: push vertices in and out by a fixed hash
    const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 0.8 + 0.35 * Math.abs(Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7));
    p.setXYZ(i, v.x * k, v.y * k * 0.75, v.z * k);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const colors = Object.fromEntries(Object.entries(K.colors).map(([k, v]) => [k, new THREE.Color(v)]));
  const kindOf = (r) => (r.zone === 'peak' ? 'hermon' : r.zone === 'bowl' ? 'crater' : r.x < 100 ? 'carmel' : 'jerusalem');
  const items = list.map((r) => ({ ...r, y: ground(r.x, r.z) - r.s * K.sink, sx: r.s * (0.9 + r.tint * 0.4), sy: r.s, sz: r.s * (1.2 - r.tint * 0.3) }));
  const tint = new THREE.Color();
  chunks.each(items, (it) => it, 'far', (g, batch) => instanceModel(g, [{ geo, mat, colorOf: (it) => tint.copy(colors[kindOf(it)]).multiplyScalar(0.82 + it.tint * 0.3) }], batch));
}
