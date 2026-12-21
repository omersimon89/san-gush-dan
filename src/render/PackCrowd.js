// @ts-check
import { AssetRig } from './models/assetPersonModel.js';
import { setOutfit } from './models/outfitMaterial.js';
import { npcModels, randomOutfit } from './npcRig.js';
import { OUTFIT } from '../data/assets.js';

/**
 * Pedestrians wearing the Men / Women pack models: one skinned mesh + animation mixer per person, each with its own
 * material clone and outfit colors. Same interface as Crowd (setLook / pose / hide / setVisible / commit), so the
 * systems don't care which one they drive. People far from the focus animate at a lower rate.
 */
export class PackCrowd {
  /** Are the pack models loaded? */
  static available() { return npcModels('pedestrians').length > 0; }

  /**
   * @param {import('three').Object3D} scene @param {number} count
   * @param {{x:number, z:number}} focus where the player is (animation level of detail)
   */
  constructor(scene, count, focus) {
    this.focus = focus;
    const names = npcModels('pedestrians');
    // Every model appears before any repeats; the order is shuffled so neighbors differ.
    const order = names.map((n) => ({ n, k: Math.random() })).sort((a, b) => a.k - b.k).map((o) => o.n);
    /** @type {{rig: AssetRig, acc: number, tick: number}[]} */
    this.people = Array.from({ length: count }, (_, i) => {
      const rig = new AssetRig(order[i % order.length], { accent: '#ffffff' }, { outfit: randomOutfit() });
      rig.hand.visible = false;
      scene.add(rig.root);
      return { rig, acc: 0, tick: i % OUTFIT.farEvery };
    });
    this.visible = true;
  }

  /** @param {number} i @param {{skin:string, hair:string, shirt:string, pants:string}} look */
  setLook(i, look) {
    const m = this.people[i].rig.mesh?.material;
    if (m) setOutfit(/** @type {any} */ (m), { ...randomOutfit(), skin: look.skin, hair: look.hair, top: look.shirt, bottoms: look.pants });
  }

  /**
   * @param {number} i
   * @param {{x:number, y:number, z:number, angle:number, fall:number, speed?:number, down?:boolean, dt?:number}} s
   */
  pose(i, s) {
    const p = this.people[i], rig = p.rig;
    rig.root.visible = this.visible;
    rig.root.position.set(s.x, s.y, s.z);
    rig.root.rotation.set(0, -s.angle, 0);
    p.acc += s.dt ?? 0;
    // Level of detail: near people animate every frame, far ones every few frames (with the time they missed).
    const far = Math.hypot(s.x - this.focus.x, s.z - this.focus.z) > OUTFIT.lodNear;
    if (far && (p.tick = (p.tick + 1) % OUTFIT.farEvery) !== 0) return;
    rig.animate(p.acc, { mode: s.down ? 'down' : 'move', speed: s.speed ?? 0 });
    p.acc = 0;
  }

  /** @param {number} i */
  hide(i) { this.people[i].rig.root.visible = false; }

  /** Show or hide the whole crowd. @param {boolean} v */
  setVisible(v) { this.visible = v; for (const p of this.people) p.rig.root.visible = v; }

  commit() {}
}
