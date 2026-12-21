// @ts-check
import * as THREE from 'three';

/**
 * Wireframe boxes for every collider (debug overlay). Colliders change at runtime
 * (roadworks, the guard's checkpoint), so call refresh() while it's visible.
 */
export class ColliderDebug {
  /** @param {THREE.Object3D} scene @param {import('../physics/Colliders.js').Colliders} colliders */
  constructor(scene, colliders) {
    this.colliders = colliders;
    this.count = -1;
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ff2d55', depthTest: false, transparent: true, opacity: 0.6 }));
    this.lines.visible = false;
    this.lines.renderOrder = 999;
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  /** @param {boolean} on */
  set visible(on) { this.lines.visible = on; if (on) this.refresh(true); }

  refresh(force = false) {
    const boxes = this.colliders.boxes;
    if (!force && boxes.length === this.count) return;
    this.count = boxes.length;
    const pts = [];
    for (const b of boxes) {
      const c = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
      for (let i = 0; i < 4; i++) {
        const [x1, z1] = c[i], [x2, z2] = c[(i + 1) % 4];
        pts.push(x1, 0.05, z1, x2, 0.05, z2, x1, b.height, z1, x2, b.height, z2, x1, 0.05, z1, x1, b.height, z1);
      }
    }
    this.lines.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.lines.geometry = geo;
  }
}
