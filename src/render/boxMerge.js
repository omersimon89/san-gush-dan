// @ts-check
import * as THREE from 'three';

/**
 * Merge many axis-aligned boxes into ONE geometry (one draw call), choosing which faces to emit.
 * UVs tile in world units so textures line up: tops use world x/z; sides run along the face from its corner,
 * with v measured from y = 0 (so facade windows line up with floors).
 */

/**
 * @typedef {{minX:number, maxX:number, minY:number, maxY:number, minZ:number, maxZ:number, color?:THREE.Color, u0?:number, v0?:number}} Box3
 * @param {Box3[]} boxes
 * @param {{top?:boolean, sides?:boolean, bottom?:boolean, uSize?:number, vSize?:number, topSize?:number, colors?:boolean}} opts
 */
export function mergeBoxes(boxes, opts) {
  const { top = true, sides = true, bottom = false, uSize = 4, vSize = 4, topSize = uSize, colors = false } = opts;
  const pos = [], nor = [], uv = [], col = [];
  /** One quad (two triangles) from four corners (counter-clockwise seen from outside). */
  const quad = (p, n, t, c) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[i]); nor.push(...n); uv.push(...t[i]);
      if (colors) col.push(c.r, c.g, c.b);
    }
  };
  const white = new THREE.Color(1, 1, 1);
  for (const b of boxes) {
    const c = b.color ?? white;
    const { minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 } = b;
    if (top) {
      quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0],
        [[x0 / topSize, -z1 / topSize], [x1 / topSize, -z1 / topSize], [x1 / topSize, -z0 / topSize], [x0 / topSize, -z0 / topSize]], c);
    }
    if (bottom && b.bottom !== false) {
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0],
        [[x0 / topSize, z0 / topSize], [x1 / topSize, z0 / topSize], [x1 / topSize, z1 / topSize], [x0 / topSize, z1 / topSize]], c);
    }
    if (!sides || y1 - y0 < 1e-4) continue;
    // Optional per-box texture phase: u0 / v0 in meters (so neighbors don't share window rows).
    const uo = (b.u0 ?? 0) / uSize, vo = (b.v0 ?? 0) / vSize;
    const v0 = y0 / vSize + vo, v1 = y1 / vSize + vo, w = x1 - x0, d = z1 - z0, du = d / uSize + uo, wu = w / uSize + uo;
    quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[uo, v0], [du, v0], [du, v1], [uo, v1]], c);   // +x
    quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[uo, v0], [du, v0], [du, v1], [uo, v1]], c); // -x
    quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[uo, v0], [wu, v0], [wu, v1], [uo, v1]], c);  // +z
    quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[uo, v0], [wu, v0], [wu, v1], [uo, v1]], c); // -z
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** A mesh from merged boxes (or null when there are none). */
export function boxMesh(boxes, mat, opts, shadows = { cast: true, receive: true }) {
  if (!boxes.length) return null;
  const m = new THREE.Mesh(mergeBoxes(boxes, opts), mat);
  m.castShadow = shadows.cast;
  m.receiveShadow = shadows.receive;
  return m;
}
