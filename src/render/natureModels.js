// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The countryside's trees, bushes, cacti and rocks (layout/nature.js): each kind is one vertex-colored low-poly
 * geometry, drawn as one InstancedMesh per kind per 320 m tile. Tiles are shown by distance: trees and rocks out to
 * the fog, the small stuff (bushes, scrub, cacti) only near by. One shared material for all of it.
 */
export const NATURE_VIEW = { tile: 320, far: 560, near: 270, small: ['bush', 'sabra', 'scrub', 'cactus'], noShadow: ['bush', 'scrub', 'sabra', 'cactus', 'boulder'] };

const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const cyl = (a, b, h, n = 5) => new THREE.CylinderGeometry(a, b, h, n);
/** A part: geometry moved into place and painted one color. */
function part(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz)));
  const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const merge = (parts) => /** @type {THREE.BufferGeometry} */ (mergeGeometries(parts));

/** Every kind's geometry, built facing +x with its origin on the ground. */
function kinds() {
  const trunk = '#6b4f36', green = '#4f7d38', dark = '#3d6a32';
  return {
    tree: merge([part(cyl(0.16, 0.26, 2.4), trunk, 0, 1.2), part(ico(1.5), green, 0, 3.1, 0, 1, 0.85, 1), part(ico(1.15), dark, 0.9, 2.7, 0.4), part(ico(1.1), green, -0.7, 2.9, -0.6)]),
    pine: merge([part(cyl(0.15, 0.24, 4.2), trunk, 0, 2.1), part(ico(1.7), '#36603a', 0, 4.6, 0, 1.25, 0.55, 1.25), part(ico(1.2), '#2f5734', 0.7, 5.3, 0.3, 1.2, 0.5, 1.2)]),
    olive: merge([part(cyl(0.18, 0.32, 1.3), '#5d5142', 0, 0.65, 0, 1, 1, 1, 0.15, 0.1), part(ico(1.55), '#8a9a6a', 0, 2.05, 0, 1.15, 0.7, 1.05), part(ico(1.0), '#9aa878', 0.8, 2.3, 0.5, 1, 0.7, 1)]),
    eucalyptus: merge([part(cyl(0.18, 0.3, 8.5), '#d9d3c3', 0, 4.25), part(ico(1.5), '#6e8f6b', 0, 8.6, 0, 1, 1.3, 1), part(ico(1.1), '#7a9b75', 0.6, 7.2, 0.3, 1, 1.2, 1)]),
    citrus: merge([part(cyl(0.12, 0.16, 0.8), trunk, 0, 0.4), part(ico(1.15, 1), '#2f6b2a', 0, 1.55), ...[[0.9, 1.6, 0.3], [-0.5, 1.9, 0.8], [0.2, 1.2, -1.0], [-0.9, 1.4, -0.2], [0.4, 2.3, 0.4]].map(([x, y, z]) => part(ico(0.14), '#f08a12', x, y, z))]),
    bush: merge([part(ico(0.8), '#5a8a3c', 0, 0.45, 0, 1.2, 0.75, 1), part(ico(0.6), '#4c7a34', 0.6, 0.35, 0.3, 1, 0.8, 1)]),
    sabra: merge([part(ico(0.55), '#5f8f4a', 0, 0.55, 0, 0.9, 1.15, 0.28), part(ico(0.45), '#689a50', 0.45, 1.15, 0.05, 0.85, 1.1, 0.28, 0, -0.5),
      part(ico(0.45), '#577f43', -0.4, 1.05, -0.05, 0.85, 1.1, 0.28, 0, 0.6), part(ico(0.4), '#6aa053', 0.1, 1.55, 0, 0.8, 1, 0.28, 0, 0.2),
      part(ico(0.09), '#e0662a', 0.6, 1.7, 0), part(ico(0.09), '#e0662a', -0.15, 1.95, 0)]),
    scrub: merge([part(ico(0.5), '#a6955e', 0, 0.3, 0, 1.2, 0.6, 1.1), part(ico(0.35), '#8f8150', 0.45, 0.25, -0.2, 1, 0.6, 1), part(ico(0.3), '#b3a36b', -0.35, 0.22, 0.3)]),
    cactus: merge([part(cyl(0.26, 0.3, 2.2, 7), '#4e7d3e', 0, 1.1), part(cyl(0.16, 0.18, 0.8, 6), '#4e7d3e', 0.45, 1.0, 0, 1, 1, 1, 0, Math.PI / 2),
      part(cyl(0.15, 0.15, 0.9, 6), '#4e7d3e', 0.8, 1.45), part(cyl(0.14, 0.14, 0.7, 6), '#4e7d3e', -0.6, 1.6, 0), part(cyl(0.14, 0.16, 0.5, 6), '#4e7d3e', -0.38, 1.25, 0, 1, 1, 1, 0, Math.PI / 2)]),
    acacia: merge([part(cyl(0.1, 0.18, 2.8), '#6a5a44', 0, 1.4, 0, 1, 1, 1, 0.08, 0), part(cyl(2.1, 1.6, 0.45, 8), '#7a8a48', 0, 3.0), part(cyl(1.4, 1.1, 0.35, 7), '#86964f', 0.5, 3.3, 0.3)]),
    boulder: merge([part(new THREE.DodecahedronGeometry(0.75, 0), '#a29683', 0, 0.35, 0, 1.15, 0.7, 0.95)]),
  };
}

/**
 * @param {THREE.Object3D} root @param {any} layout @param {(x:number, z:number) => number} ground
 * @returns {{cull: (x:number, z:number) => void, count: number}}
 */
export function buildNatureModels(root, layout, ground) {
  const V = NATURE_VIEW, N = layout.nature;
  if (!N) return { cull: () => {}, count: 0 };
  const geos = kinds(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const tiles = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  let count = 0;
  for (const [kind, list] of Object.entries(N)) {
    const byTile = new Map();
    for (const it of list) {
      const k = `${Math.floor(it.x / V.tile)},${Math.floor(it.z / V.tile)}`;
      if (!byTile.has(k)) byTile.set(k, []);
      byTile.get(k).push(it);
    }
    for (const [k, items] of byTile) {
      let t = tiles.get(k);
      if (!t) {
        const [i, j] = k.split(',').map(Number);
        t = { group: new THREE.Group(), minX: i * V.tile, maxX: (i + 1) * V.tile, minZ: j * V.tile, maxZ: (j + 1) * V.tile, far: [], near: [] };
        t.group.name = `nature ${k}`;
        root.add(t.group); tiles.set(k, t);
      }
      const im = new THREE.InstancedMesh(geos[kind], mat, items.length);
      items.forEach((it, n) => {
        p.set(it.x, ground(it.x, it.z) - 0.05, it.z);
        q.setFromAxisAngle(UP, -(it.angle ?? 0));
        s.setScalar(it.s ?? 1);
        im.setMatrixAt(n, m4.compose(p, q, s));
        im.setColorAt(n, c.setScalar(it.tint ?? 1));
      });
      im.castShadow = !V.noShadow.includes(kind);
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = kind;
      t.group.add(im);
      (V.small.includes(kind) ? t.near : t.far).push(im);
      count += items.length;
    }
  }
  const list = [...tiles.values()];
  return {
    count,
    cull(x, z) {
      for (const t of list) {
        const d = Math.hypot(Math.max(t.minX - x, 0, x - t.maxX), Math.max(t.minZ - z, 0, z - t.maxZ));
        for (const m of t.far) m.visible = d < V.far;
        for (const m of t.near) m.visible = d < V.near;
      }
    },
  };
}
