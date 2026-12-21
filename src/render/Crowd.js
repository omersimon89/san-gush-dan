// @ts-check
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from './models/characterModel.js';

/**
 * Many low-poly people in a handful of draw calls: one InstancedMesh per body part.
 * A hidden template rig is posed for each person, and its part matrices are copied into the instances.
 */
const TEMPLATE_LOOK = { skin: '#fff', hair: '#fff', shirt: '#fff', pants: '#fff', shoes: '#fff', accent: '#fff', sunglasses: false, belly: 0, sleeves: true };

/** @typedef {{skin:string, hair:string, shirt:string, pants:string}} CrowdLook */

export class Crowd {
  /** @param {THREE.Object3D} scene @param {number} count */
  constructor(scene, count) {
    this.count = count;
    /** @type {THREE.InstancedMesh[]} */
    this.meshes = [];
    this.rig = buildCharacter(TEMPLATE_LOOK);
    const m = this.rig.mats;
    const roleOf = new Map([[m.skin, 'skin'], [m.hair, 'hair'], [m.shirt, 'shirt'], [m.pants, 'pants'], [m.shoes, 'shoes'], [m.accent, 'shirt']]);
    /** @type {{mesh:THREE.Mesh, inst:THREE.InstancedMesh, role:string}[]} */
    this.parts = [];
    this.rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o === this.rig.bag) return;
      const inst = new THREE.InstancedMesh(o.geometry, new THREE.MeshLambertMaterial({ color: '#ffffff' }), count);
      inst.castShadow = true;
      inst.frustumCulled = false;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(inst);
      this.meshes.push(inst);
      this.parts.push({ mesh: o, inst, role: roleOf.get(/** @type {any} */ (o.material)) ?? 'shirt' });
    });
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this._c = new THREE.Color();
    for (let i = 0; i < count; i++) this.hide(i);
  }

  /** @param {number} i @param {CrowdLook} look */
  setLook(i, look) {
    for (const p of this.parts) p.inst.setColorAt(i, this._c.set(p.role === 'shoes' ? '#222222' : look[p.role]));
    for (const p of this.parts) if (p.inst.instanceColor) p.inst.instanceColor.needsUpdate = true;
  }

  /**
   * @param {number} i
   * @param {{x:number, y:number, z:number, angle:number, phase:number, amount:number, fall:number, scale?:number, sitting?:boolean}} s fall 0 standing … 1 flat on the ground
   */
  pose(i, s) {
    const root = this.rig.root;
    root.position.set(s.x, s.y + s.fall * 0.25, s.z);
    root.rotation.set(0, -s.angle, (s.fall * Math.PI) / 2, 'YXZ');
    root.scale.setScalar(s.scale ?? 1);
    animateCharacter(this.rig, s.phase, s.fall > 0 ? 0 : s.amount, false, s.sitting ? { sitting: true } : undefined);
    root.updateMatrixWorld(true);
    for (const p of this.parts) p.inst.setMatrixAt(i, p.mesh.matrixWorld);
  }

  /** @param {number} i */
  hide(i) { for (const p of this.parts) p.inst.setMatrixAt(i, this._zero); }

  /** Show or hide the whole crowd. @param {boolean} v */
  setVisible(v) { for (const m of this.meshes) m.visible = v; }

  commit() { for (const p of this.parts) p.inst.instanceMatrix.needsUpdate = true; }
}
