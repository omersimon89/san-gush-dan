// @ts-check
import * as THREE from 'three';
import { padTop } from '../physics/Colliders.js';
import { terrainHeight } from '../world/terrain.js';

/**
 * Sloped pads (layout pads with a `slope`): the Ayalon's ramps and the jump kickers in the Ramon crater.
 * Each is a wedge: a tilted top that follows padTop (plus the hills under it), sides down to the ground, and a
 * vertical face at the high end (where cars fly off a kicker). One small mesh per ramp; there are only a few.
 */
const TILE = 6;

/**
 * @param {{get:(x:number, z:number) => THREE.Object3D}} chunks @param {any} layout
 * @param {Record<string, THREE.Material>} mats material per surface
 */
export function buildSlopes(chunks, layout, mats) {
  const T = (x, z) => terrainHeight(layout.terrain ?? [], x, z);
  for (const p of layout.pads) {
    if (!p.slope) continue;
    const mat = mats[p.surface] ?? mats.road;
    const geo = wedge(p, T);
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.castShadow = !!p.launch;
    chunks.get((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2).add(m);
  }
}

/** The wedge's triangles (flat normals, world-tiled UVs). @param {any} p @param {(x:number, z:number) => number} T */
export function wedge(p, T) {
  const lift = p.lift ?? 0.02;
  const top = (x, z) => padTop(p, x, z) + T(x, z) + lift;
  const bot = (x, z) => Math.min(top(x, z), (p.base ?? 0) + T(x, z)) - 0.02;
  const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } = p;
  const pos = [], uv = [];
  const tri = (a, b, c) => { for (const v of [a, b, c]) { pos.push(v[0], v[1], v[2]); uv.push(v[0] / TILE, v[2] / TILE); } };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const P = (x, z, up) => [x, up ? top(x, z) : bot(x, z), z];
  // Split the top along the slope so a long ramp follows the hills under it.
  const n = Math.max(1, Math.ceil((p.slope.axis === 'x' ? x1 - x0 : z1 - z0) / 8));
  for (let k = 0; k < n; k++) {
    const a = k / n, b = (k + 1) / n;
    if (p.slope.axis === 'x') {
      const xa = x0 + (x1 - x0) * a, xb = x0 + (x1 - x0) * b;
      quad(P(xa, z1, 1), P(xb, z1, 1), P(xb, z0, 1), P(xa, z0, 1));
      quad(P(xa, z1, 0), P(xb, z1, 0), P(xb, z1, 1), P(xa, z1, 1));
      quad(P(xb, z0, 0), P(xa, z0, 0), P(xa, z0, 1), P(xb, z0, 1));
    } else {
      const za = z0 + (z1 - z0) * a, zb = z0 + (z1 - z0) * b;
      quad(P(x0, zb, 1), P(x1, zb, 1), P(x1, za, 1), P(x0, za, 1));
      quad(P(x0, za, 0), P(x0, zb, 0), P(x0, zb, 1), P(x0, za, 1));
      quad(P(x1, zb, 0), P(x1, za, 0), P(x1, za, 1), P(x1, zb, 1));
    }
  }
  // The end faces (the tall one is the kicker's lip).
  if (p.slope.axis === 'x') {
    quad(P(x1, z1, 0), P(x1, z0, 0), P(x1, z0, 1), P(x1, z1, 1));
    quad(P(x0, z0, 0), P(x0, z1, 0), P(x0, z1, 1), P(x0, z0, 1));
  } else {
    quad(P(x0, z1, 0), P(x1, z1, 0), P(x1, z1, 1), P(x0, z1, 1));
    quad(P(x1, z0, 0), P(x0, z0, 0), P(x0, z0, 1), P(x1, z0, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
