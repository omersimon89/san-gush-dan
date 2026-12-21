// @ts-check
import * as THREE from 'three';

/**
 * Streaming-lite: the static world is split into square chunks, each with a "far" group (ground, buildings,
 * trees: visible up to the fog) and a "near" group (street furniture, markings, balconies: only close by).
 * Every frame, chunks are shown or hidden by their distance to the camera.
 */
export const CHUNKS = { size: 160, margin: 24, near: 160, far: 470 };

export class Chunks {
  /** @param {THREE.Object3D} root */
  constructor(root) {
    this.root = root;
    /** @type {Map<string, {far: THREE.Group, near: THREE.Group, minX:number, maxX:number, minZ:number, maxZ:number}>} */
    this.map = new Map();
    this.stats = { far: 0, near: 0 };
  }

  key(x, z) { return `${Math.floor(x / CHUNKS.size)},${Math.floor(z / CHUNKS.size)}`; }

  /** The group a thing at (x, z) belongs to. @param {'far'|'near'} layer */
  get(x, z, layer = 'far') {
    const k = this.key(x, z);
    let c = this.map.get(k);
    if (!c) {
      const S = CHUNKS.size, cx = Math.floor(x / S), cz = Math.floor(z / S), m = CHUNKS.margin;
      c = { far: new THREE.Group(), near: new THREE.Group(), minX: cx * S - m, maxX: (cx + 1) * S + m, minZ: cz * S - m, maxZ: (cz + 1) * S + m };
      c.far.name = `chunk ${k} far`; c.near.name = `chunk ${k} near`;
      this.root.add(c.far, c.near);
      this.map.set(k, c);
    }
    return c[layer];
  }

  /**
   * Group items by chunk and build each batch into its chunk's group.
   * @template T @param {T[]} items @param {(it:T) => {x:number, z:number}} where
   * @param {'far'|'near'} layer @param {(parent:THREE.Group, batch:T[]) => void} build
   */
  each(items, where, layer, build) {
    /** @type {Map<string, {p:{x:number, z:number}, list:T[]}>} */
    const groups = new Map();
    for (const it of items) {
      const p = where(it), k = this.key(p.x, p.z);
      let g = groups.get(k);
      if (!g) groups.set(k, (g = { p, list: [] }));
      g.list.push(it);
    }
    for (const g of groups.values()) build(this.get(g.p.x, g.p.z, layer), g.list);
  }

  /** Show what's close enough to the camera. @param {number} x @param {number} z */
  update(x, z) {
    let far = 0, near = 0;
    for (const c of this.map.values()) {
      const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ), d = Math.hypot(dx, dz);
      c.far.visible = d < CHUNKS.far;
      c.near.visible = d < CHUNKS.near;
      far += +c.far.visible; near += +c.near.visible;
    }
    this.stats = { far, near };
  }
}
