// @ts-check
import * as THREE from 'three';
import { canvasTexture } from './materials.js';

/**
 * Mission markers in the world: a tall translucent light beam with a floating icon.
 * Start markers (one per available mission) and the current objective's target.
 */
const CONFIG = { beamH: 34, bob: 0.35, iconY: 3.2, iconSize: 1.8 };

/** @type {Map<string, THREE.SpriteMaterial>} */
const iconMats = new Map();
function iconMat(ch) {
  if (!iconMats.has(ch)) {
    const tex = canvasTexture(128, 128, (g, w) => {
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.46, 0, Math.PI * 2); g.fill();
      g.font = '80px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ch, w / 2, w / 2 + 6);
    });
    iconMats.set(ch, new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  }
  return /** @type {THREE.SpriteMaterial} */ (iconMats.get(ch));
}

export class MissionMarkers {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.beamGeo = new THREE.CylinderGeometry(1, 1, CONFIG.beamH, 20, 1, true).translate(0, CONFIG.beamH / 2, 0);
    /** @type {{group:THREE.Group, beam:THREE.Mesh, icon:THREE.Sprite, mat:THREE.MeshBasicMaterial}[]} */
    this.pool = [];
    this.used = 0;
    this.time = 0;
  }

  #get() {
    if (this.used >= this.pool.length) {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(this.beamGeo, mat);
      const icon = new THREE.Sprite(iconMat('📍'));
      icon.renderOrder = 10;
      group.add(beam, icon);
      this.scene.add(group);
      this.pool.push({ group, beam, icon, mat });
    }
    return this.pool[this.used++];
  }

  /** Start a frame: every marker is free again. */
  begin(dt) { this.used = 0; this.time += dt; }

  /**
   * @param {number} x @param {number} y ground height @param {number} z
   * @param {{color:string, icon:string, r?:number}} o
   */
  add(x, y, z, o) {
    const m = this.#get();
    m.group.visible = true;
    m.group.position.set(x, y, z);
    const r = Math.max(0.8, o.r ?? 1.2);
    m.beam.scale.set(r, 1, r);
    m.mat.color.set(o.color);
    m.icon.material = iconMat(o.icon);
    m.icon.scale.setScalar(CONFIG.iconSize);
    m.icon.position.y = CONFIG.iconY + Math.sin(this.time * 2.4 + x) * CONFIG.bob;
  }

  /** Hide what wasn't used this frame. */
  end() { for (let i = this.used; i < this.pool.length; i++) this.pool[i].group.visible = false; }
}
