// @ts-check
import * as THREE from 'three';
import { materials } from '../render/materials.js';
import { cloneSurface } from '../render/pbrSurfaces.js';
import { BIOMES } from '../data/surfaces.js';
import { instanceModel, UNIT_BOX, mergeParts } from '../render/instancing.js';
import { propParts } from '../render/models/props.js';
import { boxMesh } from '../render/boxMerge.js';
import { Chunks, CHUNKS } from '../render/Chunks.js';
import { buildLandmarks } from './landmarks.js';
import { buildDistrictModels } from './districtModels.js';
import { buildRegionModels } from './regionModels.js';
import { buildNewRegionModels } from './newRegionModels.js';
import { buildAyalonModels } from './ayalonModels.js';
import { buildRoadModels } from './roadModels.js';
import { buildBaseModels } from './baseModels.js';
import { buildCensoredModels } from './censoredModels.js';
import { buildBuildings } from './buildingModels.js';
import { buildStreetDetailModels } from './streetDetailModels.js';
import { buildRoadDressingModels } from './roadDressingModels.js';
import { lotHash } from './buildingStyles.js';
import { buildTerrainMeshes, zoneLookup } from '../render/TerrainMesh.js';
import { buildNatureModels } from '../render/natureModels.js';
import { buildSharonModels } from './sharonModels.js';
import { buildSouthModels } from './southModels.js';
import { buildRoadEndModels } from './roadEndModels.js';
import { buildGardenModels } from './haifaGardensModels.js';
import { buildWesternWallModels } from './westernWallModels.js';
import { buildSlopes } from '../render/slopeMesh.js';
import { padTop } from '../physics/Colliders.js';
import { terrainHeight, bowlRect } from './terrain.js';
import { BACKGROUND } from './regions.js';
import { LAYOUT } from './mapLayout.js';

/**
 * Turns layout data into Three.js meshes, chunk by chunk (see render/Chunks.js).
 * Ground, roads and buildings are merged into one mesh per chunk and material; repeated props are instanced.
 */

const WHITE = new THREE.Color('#f7f7f4'), RED = new THREE.Color('#d32f2f'), BLUE = new THREE.Color('#1f63b5'), GRAY = new THREE.Color('#b9b6ae');
/** Tiny visual lift so overlapping pads (lawn on sidewalk) don't z-fight. Physics ignores it. */
const PAD_LIFT = { sidewalk: 0, sand: 0, salt: 0.012, grass: 0.012, plaza: 0.024, dirt: 0, ice: 0.02, road: 0.016, apron: 0.008 };
const PAD_MAT = { dirt: 'dirtTex', mud: 'mudTex', road: 'asphalt', apron: 'concrete', pier: 'wood' };
const PAD_TILE = { plaza: 4, grass: 5, sand: 9, salt: 7, dirt: 4, sidewalk: 2, ice: 6, mud: 4, pier: 2 };
/** Ground material per background region. */
const BG_MAT = { field: 'grass', sand: 'sand', snowy: 'snow' };
const PIECE = 40; // long roads and big pads are cut into pieces so each lands in one chunk

/** Hill zones (filled by the terrain meshes): flat roads, pads and curbs are skipped there. @type {{minX:number,maxX:number,minZ:number,maxZ:number}[]} */
let inZone = (/** @type {number} */ x, /** @type {number} */ z) => false;

/** @param {THREE.Scene} scene @param {any} layout @param {import('../physics/Colliders.js').Colliders} colliders */
export function buildWorld(scene, layout, colliders) {
  const M = materials();
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);
  const chunks = new Chunks(root);
  inZone = zoneLookup(buildTerrainMeshes(root, layout, colliders));
  buildGround(root, layout, M);
  buildRoads(chunks, layout, M);
  buildPads(chunks, layout, M);
  buildSlopes(chunks, layout, slopeMats(M));
  buildCurbs(chunks, layout, M);
  buildMarkings(chunks, layout, M);
  const roof = buildBuildings(chunks, layout, M);
  buildProps(chunks, layout, M, roof);
  const landmarks = buildLandmarks(root, layout, M, chunks);
  const districts = buildDistrictModels(root, layout, M, chunks);
  const regions = buildRegionModels(root, layout, M, chunks, colliders);
  buildNewRegionModels(layout, M, chunks);
  buildRoadModels(layout, M, chunks, (x, z) => colliders.groundHeight(x, z));
  buildAyalonModels(layout, M, chunks);
  buildBaseModels(layout, M, chunks);
  const censored = buildCensoredModels(root, layout, M, chunks);
  const details = buildStreetDetailModels(chunks, layout, M, (x, z) => padY(layout, x, z));
  const ground = (/** @type {number} */ x, /** @type {number} */ z) => colliders.groundHeight(x, z);
  buildRoadDressingModels(chunks, layout, M, ground, inZone, (x, z) => colliders.surfaceAt(x, z));
  const sharon = buildSharonModels(root, layout, M, chunks, ground), south = buildSouthModels(root, layout, M, chunks, ground);
  const nature = buildNatureModels(root, layout, ground);
  buildRoadEndModels(chunks, layout, ground);
  buildGardenModels(root, layout, chunks, ground);
  buildWesternWallModels(layout, M, chunks, ground);
  return {
    root, chunks, censored, nature,
    update: (/** @type {number} */ dt) => { landmarks.update(dt); districts.update(dt); regions.update(dt); details.update(dt); sharon.update(dt); south.update(dt); },
    openSinkhole: regions.openSinkhole, closeSinkhole: regions.closeSinkhole,
    /** Show / hide chunks (and the countryside's nature tiles) for the camera position. */
    cull: (/** @type {number} */ x, /** @type {number} */ z) => { chunks.update(x, z); nature.cull(x, z); },
  };
}

/** Ground height for decoration placement (matches Colliders.groundHeight: pads + hills). */
export function padY(layout, x, z) {
  return padOnlyY(layout, x, z) + terrainHeight(layout.terrain ?? [], x, z);
}

function padOnlyY(layout, x, z) {
  let h = 0, o = -Infinity;
  for (const p of layout.pads) {
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    const y = padTop(p, x, z);
    if (p.override) o = Math.max(o, y); else h = Math.max(h, y);
  }
  return o > -Infinity ? o : h;
}

/** Double-sided copies of the pad materials for the ramp wedges. */
function slopeMats(M) {
  const side = (m) => { const c = cloneSurface(m); c.side = THREE.DoubleSide; return c; };
  return { road: side(M.asphalt), dirt: side(M.dirtTex ?? M.sand), sand: side(M.sand) };
}

/** Cut a rectangle into pieces no bigger than `n` meters. */
function pieces(r, n = PIECE) {
  const out = [];
  const nx = Math.max(1, Math.ceil((r.maxX - r.minX) / n)), nz = Math.max(1, Math.ceil((r.maxZ - r.minZ) / n));
  const w = (r.maxX - r.minX) / nx, d = (r.maxZ - r.minZ) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    out.push({ ...r, minX: r.minX + i * w, maxX: r.minX + (i + 1) * w, minZ: r.minZ + j * d, maxZ: r.minZ + (j + 1) * d });
  }
  return out;
}
const center = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });

/** Background ground: fields, desert and snow inside the map (minus the seas), and more of it past the edges. */
function buildGround(root, layout, M) {
  const B = layout.bounds, far = 1600;
  const plane = (r, mat, tile) => {
    const w = r.maxX - r.minX, d = r.maxZ - r.minZ;
    if (w < 0.5 || d < 0.5) return;
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((r.minX + r.maxX) / 2, -0.03, (r.minZ + r.maxZ) / 2);
    m.receiveShadow = true;
    root.add(m);
  };
  const holes = layout.water.map((w) => w.view ?? w);
  const A = layout.ayalon; // the sunken highway's trench
  if (A) holes.push({ minX: A.x0, maxX: A.x1, minZ: A.north[0], maxZ: A.south[1] });
  for (const t of layout.terrain ?? []) if (t.kind === 'bowl') holes.push(bowlRect(t)); // the crater sinks below the flat ground
  let claimed = [];
  for (const bg of BACKGROUND) {
    const r = { minX: bg.minX, maxX: bg.maxX, minZ: bg.minZ, maxZ: bg.maxZ };
    // The desert turns to Negev gravel (hamada) in the far south: split the plane there.
    const parts = bg.surface === 'sand' && r.maxZ > BIOMES.gravelFromZ && r.minZ < BIOMES.gravelFromZ
      ? [{ ...r, maxZ: BIOMES.gravelFromZ, mat: M.sand }, { ...r, minZ: BIOMES.gravelFromZ, mat: M.gravel }]
      : [{ ...r, mat: M[BG_MAT[bg.surface]] ?? M.outerGround }];
    for (const part of parts) for (const p of subtract(part, [...holes, ...claimed])) plane(p, part.mat, 9);
    claimed.push(r);
  }
  const outside = [
    { minX: B.minX, maxX: far, minZ: -far, maxZ: B.minZ, mat: M.grass },
    { minX: B.maxX, maxX: far, minZ: B.minZ, maxZ: far, mat: M.sand },
    { minX: B.minX, maxX: B.maxX, minZ: B.maxZ, maxZ: far, mat: M.gravel },
  ];
  for (const o of outside) for (const p of subtract(o, holes)) plane(p, o.mat, 9);
}

/** A rectangle minus holes, as rectangles. */
function subtract(r, holes) {
  let parts = [r];
  for (const h of holes) {
    const next = [];
    for (const p of parts) {
      if (!(p.minX < h.maxX && p.maxX > h.minX && p.minZ < h.maxZ && p.maxZ > h.minZ)) { next.push(p); continue; }
      const z0 = Math.max(p.minZ, h.minZ), z1 = Math.min(p.maxZ, h.maxZ);
      next.push({ ...p, maxZ: z0 }, { ...p, minZ: z1 }, { ...p, minZ: z0, maxZ: z1, maxX: Math.max(p.minX, h.minX) }, { ...p, minZ: z0, maxZ: z1, minX: Math.min(p.maxX, h.maxX) });
    }
    parts = next.filter((p) => p.maxX - p.minX > 0.01 && p.maxZ - p.minZ > 0.01);
  }
  return parts;
}
function buildRoads(chunks, layout, M) {
  const strips = [];
  for (const r of layout.roads) {
    const hw = r.width / 2;
    // A sunken stretch (road.cut: [from, to] along the road) is drawn by its own pads, not as a flat strip.
    const spans = [];
    let a = r.min;
    for (const [c0, c1] of r.cut ?? []) { if (c0 > a) spans.push([a, c0]); a = Math.max(a, c1); }
    if (r.max > a) spans.push([a, r.max]);
    for (const [s0, s1] of spans) {
      const rect = r.axis === 'z' ? { minX: r.c - hw, maxX: r.c + hw, minZ: s0, maxZ: s1 } : { minX: s0, maxX: s1, minZ: r.c - hw, maxZ: r.c + hw };
      for (const p of pieces(rect)) if (!inZone(center(p).x, center(p).z)) strips.push({ ...p, minY: 0, maxY: 0 });
    }
  }
  chunks.each(strips, center, 'far', (g, list) => {
    const m = boxMesh(list, M.asphalt, { sides: false, topSize: 8 }, { cast: false, receive: true });
    if (m) g.add(m);
  });
}

function buildPads(chunks, layout, M) {
  const bySurface = new Map();
  for (const p of layout.pads) {
    if (p.surface === 'seabed' || p.slope) continue; // the sea draws its bed; ramps are wedges (render/slopeMesh.js)
    const lift = PAD_LIFT[p.surface] ?? 0;
    const top = p.y + lift, base = p.base ?? (p.y > 0 ? 0 : top);
    for (const q of pieces(p)) {
      if (inZone(center(q).x, center(q).z)) continue;
      if (!bySurface.has(p.surface)) bySurface.set(p.surface, []);
      bySurface.get(p.surface).push({ ...q, minY: Math.min(base, top), maxY: top });
    }
  }
  for (const [surface, list] of bySurface) {
    const mat = M[PAD_MAT[surface] ?? surface] ?? M.sidewalk, t = PAD_TILE[surface] ?? 3;
    chunks.each(list, center, 'far', (g, batch) => {
      const m = boxMesh(batch, mat, { uSize: t, vSize: t, topSize: t }, { cast: false, receive: true });
      if (m) g.add(m);
    });
  }
}

/** Israeli curbs: red-white near junctions (no stopping), plain gray concrete most of the way, blue-white on some runs (paid parking). */
function buildCurbs(chunks, layout, M) {
  const items = [];
  const h = LAYOUT.curbH + 0.035;
  for (const c of layout.curbs) {
    // On the hills each curb piece stands on the slope at the road's edge.
    const hill = inZone((c.x1 + c.x2) / 2, (c.z1 + c.z2) / 2);
    const len = Math.hypot(c.x2 - c.x1, c.z2 - c.z1), alongX = c.z1 === c.z2;
    const n = Math.max(1, Math.round(len)), seg = len / n, paid = lotHash(c.x1, c.z1, 3) < 0.3;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const fromEnd = Math.min(k * seg, len - (k + 1) * seg);
      const color = fromEnd < c.red ? (k % 2 === 0 ? WHITE : RED) : paid ? (k % 2 === 0 ? WHITE : BLUE) : GRAY;
      const x = c.x1 + (c.x2 - c.x1) * t, z = c.z1 + (c.z2 - c.z1) * t;
      items.push({
        x, y: h / 2 + (hill ? terrainHeight(layout.terrain, x, z) + 0.02 : 0), z,
        sx: alongX ? seg * 0.98 : 0.28, sy: h, sz: alongX ? 0.28 : seg * 0.98, color,
      });
    }
  }
  chunks.each(items, (it) => it, 'near', (g, batch) => instanceModel(g, [{ geo: UNIT_BOX, mat: M.curb, cast: false, colorOf: (it) => it.color }], batch));
}

function buildMarkings(chunks, layout, M) {
  const items = [], y = 0.012;
  // Dashes on the hills are draped over the slope instead (world/roadDressingModels.js).
  for (const d of layout.dashes) if (d.y !== undefined || !inZone(d.x, d.z)) items.push({ x: d.x, y: y + (d.y ?? 0), z: d.z, sx: d.alongX ? 3 : 0.15, sy: 0.02, sz: d.alongX ? 0.15 : 3 });
  for (const c of layout.crosswalks) {
    const half = (c.len ?? 11) / 2 - 0.25;
    if (inZone(c.x, c.z)) continue;
    for (let o = -half; o <= half + 0.01; o += 1.05) {
      items.push(c.across === 'x'
        ? { x: c.x + o, y, z: c.z, sx: 0.5, sy: 0.02, sz: 3 }
        : { x: c.x, y, z: c.z + o, sx: 3, sy: 0.02, sz: 0.5 });
    }
  }
  chunks.each(items, (it) => it, 'near', (g, batch) => instanceModel(g, [{ geo: UNIT_BOX, mat: M.marking, cast: false }], batch));
}

function buildProps(chunks, layout, M, roof) {
  const P = propParts(M);
  const pr = layout.props;
  const grounded = (list) => list.map((it) => ({ ...it, y: padY(layout, it.x, it.z) }));
  const inst = (parts, list, layer) => { const m = mergeParts(parts); chunks.each(list, (it) => it, layer, (g, batch) => instanceModel(g, m, batch)); };
  inst(P.tree, grounded(pr.trees), 'far');
  inst(P.palm, grounded(pr.palms), 'far');
  inst(P.lamp, grounded(pr.lamps.filter((l) => !l.tall)), 'near');
  inst(P.lamp, pr.lamps.filter((l) => l.tall).map((l) => ({ ...l, y: padY(layout, l.x, l.z), s: 1.6 })), 'far');
  inst(P.bench, grounded(pr.benches), 'near');
  inst(P.chair, grounded(pr.chairs), 'near');
  inst(P.table, grounded(pr.tables), 'near');
  inst(P.umbrella, grounded(pr.umbrellas), 'near');
  inst(P.cone, grounded(pr.cones), 'near');
  inst(P.solar, roof.solar, 'near');
  inst(P.ac, roof.ac, 'near');

  const barrierItems = [];
  for (const b of pr.barriers) {
    const n = Math.round(b.len / 2);
    for (let k = 0; k < n; k++) {
      const o = -b.len / 2 + ((k + 0.5) * b.len) / n;
      const bx = b.alongX ? b.x + o : b.x, bz = b.alongX ? b.z : b.z + o;
      barrierItems.push({ x: bx, y: padY(layout, bx, bz), z: bz, angle: b.alongX ? 0 : Math.PI / 2, red: k % 2 === 0 });
    }
  }
  const barrierGeo = new THREE.BoxGeometry(1.95, 0.95, 0.55).translate(0, 0.475, 0);
  inst([{ geo: barrierGeo, mat: M.curb, colorOf: (it) => (it.red ? RED : WHITE) }], barrierItems, 'near');
}

export { CHUNKS };
