// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Helpers to draw many copies of a multi-part model with one InstancedMesh per part. */

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Local transform of a part inside its model. */
export function local(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

/**
 * @typedef {{geo: THREE.BufferGeometry, mat: THREE.Material, local?: THREE.Matrix4, cast?: boolean, colorOf?: (item:any, i:number) => THREE.Color}} Part
 * @typedef {{x:number, y?:number, z:number, angle?:number, s?:number, sx?:number, sy?:number, sz?:number}} Placement
 */

/**
 * @param {THREE.Object3D} parent @param {Part[]} parts @param {Placement[]} items
 * @returns {THREE.InstancedMesh[]}
 */
export function instanceModel(parent, parts, items) {
  if (!items.length) return [];
  return parts.map((part) => {
    const im = new THREE.InstancedMesh(part.geo, part.mat, items.length);
    items.forEach((it, i) => {
      _p.set(it.x, it.y ?? 0, it.z);
      _q.setFromAxisAngle(UP, -(it.angle ?? 0)); // heading convention: forward = (cos a, sin a) in x/z
      const s = it.s ?? 1;
      _s.set(it.sx ?? s, it.sy ?? s, it.sz ?? s);
      _m.compose(_p, _q, _s);
      if (part.local) _m.multiply(part.local);
      im.setMatrixAt(i, _m);
      if (part.colorOf) im.setColorAt(i, part.colorOf(it, i));
    });
    im.castShadow = part.cast ?? true;
    im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    parent.add(im);
    return im;
  });
}

/**
 * Fewer draw calls: merge a model's parts that share a material (and shadow / color settings) into one geometry
 * with their local transforms baked in. Call once per model, then pass the result to instanceModel.
 * @param {Part[]} parts @returns {Part[]}
 */
export function mergeParts(parts) {
  /** @type {Map<any, Part[]>} */
  const groups = new Map();
  const keys = new Map();
  for (const p of parts) {
    const id = `${p.mat.uuid}|${p.cast ?? true}`;
    const key = keys.get(id + '|' + (p.colorOf ? 'c' : '')) ?? (p.colorOf ? { id, colorOf: p.colorOf } : id);
    keys.set(id + '|' + (p.colorOf ? 'c' : ''), key);
    if (!groups.has(key)) groups.set(key, []);
    /** @type {Part[]} */ (groups.get(key)).push(p);
  }
  return [...groups.values()].map((list) => {
    if (list.length === 1) return list[0];
    const geos = list.map((p) => {
      let g = p.geo.clone();
      if (p.local) g.applyMatrix4(p.local);
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      return g;
    });
    return { geo: /** @type {THREE.BufferGeometry} */ (mergeGeometries(geos)), mat: list[0].mat, cast: list[0].cast, colorOf: list[0].colorOf };
  });
}

/** Unit cube shared by every "box batch" (balconies, curbs, markings…). */
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
