// @ts-check
import * as THREE from 'three';
import { GEAR } from '../../data/assets.js';

/**
 * Extra pieces on a protagonist's pack model (data/assets.js PROTAGONIST_LOOKS / GEAR): Hezi's gold aviators and
 * gray mustache ride the Head bone; Daniel's courier box replaces the rig's plain bag (shown on foot all the time,
 * glowing while Courier Stealth is on). Pieces are placed in the model's own frame at bind pose and then attached to
 * the bone with `attach`, which keeps that placement while the head moves.
 */
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });

/** @param {import('./assetPersonModel.js').AssetRig} rig @param {string[]} gear */
export function addProtagonistGear(rig, gear) {
  const head = rig.bones.Head;
  rig.root.updateMatrixWorld(true);
  const onHead = (mesh) => {
    rig.root.add(mesh);
    rig.root.updateMatrixWorld(true);
    (head ?? rig.root).attach(mesh);
  };
  for (const id of gear) {
    if (id === 'aviators') {
      const A = GEAR.aviators, g = new THREE.Group(), frame = lam(A.frame), glass = lam(A.glass, { emissive: '#0a1018' });
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(A.lens[0], A.lens[1], A.lens[2]), glass);
        lens.position.set(0, 0, s * A.gap);
        g.add(lens);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.01), frame);
        arm.position.set(-0.08, 0.01, s * (A.gap + A.lens[2] / 2 + 0.01));
        g.add(arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, A.gap * 2 - A.lens[2] + 0.01), frame);
      bridge.position.set(0.005, 0.02, 0);
      g.add(bridge);
      g.position.set(A.x, A.y, 0);
      onHead(g);
    } else if (id === 'mustache') {
      const M = GEAR.mustache, m = new THREE.Mesh(new THREE.BoxGeometry(...M.size), lam(M.color));
      m.position.set(M.x, M.y, 0);
      onHead(m);
    } else if (id === 'courierBox') {
      const C = GEAR.courierBox, bag = rig.bag;
      bag.geometry.dispose();
      bag.geometry = new THREE.BoxGeometry(...C.size);
      /** @type {THREE.MeshLambertMaterial} */ (bag.material).color.set(C.color);
      bag.position.set(C.x, C.y, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(C.size[0] + 0.01, 0.05, C.size[2] + 0.01), lam(C.band));
      band.position.y = C.size[1] * 0.18;
      bag.add(band);
      for (const s of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.035), lam('#1b1b1b'));
        strap.position.set(C.size[0] / 2 + 0.06, 0.02, s * 0.12);
        bag.add(strap);
      }
      rig.courierBox = true;
    }
  }
}
