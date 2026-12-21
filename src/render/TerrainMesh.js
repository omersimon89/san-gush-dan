// @ts-check
import * as THREE from 'three';
import { rockDetailTexture } from './textures.js';
import { paintNatural, vnoise } from './terrainPaint.js';

/**
 * Hills as heightfield meshes: every vertex sits on the physics ground (pads + terrain) and is colored by the
 * surface there (road, sidewalk, grass, snow…) and, on natural ground, painted by height and slope (render/terrainPaint.js):
 * rock on steep faces, scrub and soil on the mid-slopes, snow on the Hermon, strata and talus in the crater.
 * Smooth-shaded with a fine grid so slopes read as sculpted, not faceted. Under the roads the mesh sinks a little:
 * the asphalt is drawn on top as its own draped strip (world/roadDressingModels.js), so the two never z-fight.
 */
const COLORS = {
  road: '#5d6168', sidewalk: '#cfc8ba', plaza: '#d8ccb2', grass: '#7fb24f', field: '#93bd5e', sand: '#e2c68f',
  snow: '#f3f6f9', ice: '#cfe6f3', dirt: '#8a6a4a', salt: '#f1efe8',
};
const CONFIG = { cell: { ridge: 2, peak: 4, bowl: 2 }, moundCell: 3, moundTile: 400, lift: 0.03, roadSink: 0.12, shade: 0.1, detailTile: 8, slopeD: 0.75 };
const NATURAL = new Set(['field', 'grass', 'snow', 'sand', 'dirt', 'salt']);

/** Which painter a shape uses (a shape may name its own: meadow, dune, desertHill). */
const kindOf = (s) => s.paint ?? (s.kind === 'peak' ? 'hermon' : s.kind === 'bowl' ? 'crater' : s.minX < 100 ? 'carmel' : 'jerusalem');

/**
 * @param {THREE.Object3D} root @param {any} layout
 * @param {import('../physics/Colliders.js').Colliders} col
 * @returns {{minX:number, maxX:number, minZ:number, maxZ:number}[]} the zones covered (WorldBuilder skips flat ground there)
 */
export function buildTerrainMeshes(root, layout, col) {
  const zones = [];
  const B = layout.bounds;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: rockDetailTexture() });
  const c = new THREE.Color();
  const T = (x, z) => col.terrain?.(x, z) ?? 0;
  /** Small mounds are merged per tile: one draw call for many of them. */
  const tiles = new Map();
  const allRoads = layout.roads.map(roadBox);
  for (const s of layout.terrain) {
    const cell = s.mound ? CONFIG.moundCell : s.cell ?? CONFIG.cell[s.kind] ?? CONFIG.cell.ridge, kind = kindOf(s);
    const roads = allRoads.filter((r) => r.maxX >= s.minX && r.minX <= s.maxX && r.maxZ >= s.minZ && r.minZ <= s.maxZ);
    const onRoad = (x, z) => roads.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
    const nx = Math.ceil((s.maxX - s.minX) / cell), nz = Math.ceil((s.maxZ - s.minZ) / cell);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), col3 = new Float32Array(pos.length), uvs = new Float32Array((nx + 1) * (nz + 1) * 2);
    let k = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = s.minX + (i * (s.maxX - s.minX)) / nx, z = s.minZ + (j * (s.maxZ - s.minZ)) / nz;
      const inB = x >= B.minX && x <= B.maxX && z >= B.minZ && z <= B.maxZ;
      const h = col.groundHeight(x, z), th = T(x, z);
      let surf = inB ? col.surfaceAt(x, z) : th > 14 ? 'snow' : 'field';
      if (surf === 'seabed') surf = 'sand';
      c.set(COLORS[surf] ?? COLORS.field);
      if (NATURAL.has(surf) && Math.abs(h - th) < 0.05) {
        const d = CONFIG.slopeD, slope = Math.hypot(T(x + d, z) - T(x - d, z), T(x, z + d) - T(x, z - d)) / (2 * d);
        paintNatural(c, kind, x, z, th, slope, s);
      }
      c.multiplyScalar(1 - CONFIG.shade / 2 + CONFIG.shade * vnoise(x / 11, z / 11));
      const sink = surf === 'road' && onRoad(x, z) ? CONFIG.roadSink : 0;
      pos[k] = x; pos[k + 1] = h + CONFIG.lift - sink; pos[k + 2] = z;
      uvs[(k / 3) * 2] = x / CONFIG.detailTile; uvs[(k / 3) * 2 + 1] = z / CONFIG.detailTile;
      col3[k] = c.r; col3[k + 1] = c.g; col3[k + 2] = c.b;
      k += 3;
    }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
      // Alternate the diagonal: no long ruled creases across the slopes.
      if ((i + j) % 2) idx.push(a, d, b, b, d, e); else idx.push(a, d, e, a, e, b);
    }
    zones.push({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ });
    if (s.mound) {
      const key = `${Math.floor((s.minX + s.maxX) / 2 / CONFIG.moundTile)},${Math.floor((s.minZ + s.maxZ) / 2 / CONFIG.moundTile)}`;
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push({ pos, col3, uvs, idx });
      continue;
    }
    addMesh(root, mat, pos, col3, uvs, idx);
  }
  for (const parts of tiles.values()) {
    let nv = 0, ni = 0;
    for (const p of parts) { nv += p.pos.length; ni += p.idx.length; }
    const pos = new Float32Array(nv), col3 = new Float32Array(nv), uvs = new Float32Array((nv / 3) * 2), idx = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const p of parts) {
      pos.set(p.pos, v); col3.set(p.col3, v); uvs.set(p.uvs, (v / 3) * 2);
      for (let k = 0; k < p.idx.length; k++) idx[i + k] = p.idx[k] + v / 3;
      v += p.pos.length; i += p.idx.length;
    }
    addMesh(root, mat, pos, col3, uvs, idx);
  }
  return zones;
}

function addMesh(root, mat, pos, col3, uvs, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col3, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(Array.isArray(idx) ? idx : new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.name = 'terrain';
  root.add(m);
}

/**
 * A fast "is this point on a hill?" for the zones above (hundreds of small mounds): bucketed by 100 m cell.
 * @param {{minX:number, maxX:number, minZ:number, maxZ:number}[]} zones @returns {(x:number, z:number) => boolean}
 */
export function zoneLookup(zones) {
  const grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const r of zones) for (let i = Math.floor(r.minX / 100); i <= Math.floor(r.maxX / 100); i++) for (let j = Math.floor(r.minZ / 100); j <= Math.floor(r.maxZ / 100); j++) {
    if (!grid.has(key(i, j))) grid.set(key(i, j), []);
    grid.get(key(i, j)).push(r);
  }
  return (x, z) => (grid.get(key(Math.floor(x / 100), Math.floor(z / 100))) ?? []).some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
}

const roadBox = (r) => { const h = r.width / 2; return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h }; };
