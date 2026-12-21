// @ts-check
import * as THREE from 'three';
import { EVENTS } from '../data/events.js';
import { FloodWater } from './FloodWater.js';

/**
 * Rain (streaks that follow the camera) and the flood water (render/FloodWater.js: rippling surfaces, foam, debris, splashes).
 * `acid` (Petah Tikva, 0..1) turns the same streaks bright lime green and makes them heavier.
 */
const RAIN_COLOR = new THREE.Color('#c9d6e2'), ACID_COLOR = new THREE.Color('#a6ff2e');

export class Weather {
  /**
   * @param {THREE.Scene} scene @param {import('../physics/Water.js').Water} water
   * @param {(x:number, z:number) => number} ground @param {any} layout
   */
  constructor(scene, water, ground, layout) {
    const F = EVENTS.flood, n = F.rainDrops;
    this.water = water;
    this.rain = 0;
    this.acid = 0;
    // Each drop is a short vertical line (two vertices).
    const pos = new Float32Array(n * 6);
    this.drops = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * 2, y: Math.random(), z: (Math.random() - 0.5) * 2 }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c9d6e2', transparent: true, opacity: 0.55, fog: false }));
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
    this.flood = new FloodWater(scene, water, ground, layout);
  }


  /** @param {number} dt @param {THREE.Vector3} cam */
  update(dt, cam) {
    const F = EVENTS.flood, A = F.rainArea, H = 30;
    this.flood.update(dt);

    const amount = Math.max(this.rain, this.acid);
    this.lines.visible = amount > 0.02;
    if (!this.lines.visible) return;
    const mat = /** @type {THREE.LineBasicMaterial} */ (this.lines.material);
    mat.opacity = Math.min(0.9, 0.55 * this.rain + 0.85 * this.acid);
    mat.color.copy(RAIN_COLOR).lerp(ACID_COLOR, this.acid / amount);
    const a = /** @type {THREE.BufferAttribute} */ (this.lines.geometry.attributes.position);
    const arr = /** @type {Float32Array} */ (a.array), fall = (F.rainSpeed * (1 + 0.3 * this.acid) * dt) / H;
    this.drops.forEach((d, i) => {
      d.y -= fall;
      if (d.y < 0) { d.y += 1; d.x = (Math.random() - 0.5) * 2; d.z = (Math.random() - 0.5) * 2; }
      const x = cam.x + d.x * A, z = cam.z + d.z * A, y = cam.y - 8 + d.y * H;
      arr.set([x, y, z, x + 0.05, y + 0.9, z + 0.05], i * 6);
    });
    a.needsUpdate = true;
  }
}
