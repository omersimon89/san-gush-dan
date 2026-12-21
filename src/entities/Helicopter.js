// @ts-check
import * as THREE from 'three';
import { damp, lerp, lerpAngle } from '../core/math.js';

/**
 * ★5 police helicopter: circles above you and keeps you in its spotlight.
 * Standing in the light = the police can see you, no matter what's in between.
 */
const CONFIG = { orbit: 9, orbitSpeed: 0.35, lag: 1.2, spotLag: 2.2, leave: 9 };

export class Helicopter {
  /** @param {THREE.Object3D} scene @param {{alt:number, speed:number, spot:number}} cfg */
  constructor(scene, cfg) {
    this.cfg = cfg;
    this.root = new THREE.Group();
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; this.root.add(m); return m; };
    const navy = lam('#1c2a48'), white = lam('#eef1f4'), glass = lam('#22303e'), dark = lam('#222');
    add(new THREE.BoxGeometry(3.4, 1.6, 1.7), navy, 0, 0, 0);
    add(new THREE.BoxGeometry(1.2, 1.1, 1.5), glass, 1.6, 0.05, 0);
    add(new THREE.BoxGeometry(3.6, 0.35, 0.35), white, -3.2, 0.35, 0);
    add(new THREE.BoxGeometry(0.6, 1.1, 0.1), navy, -4.9, 0.8, 0);
    add(new THREE.BoxGeometry(3.0, 0.08, 0.08), dark, 0, -1.05, 0.7);
    add(new THREE.BoxGeometry(3.0, 0.08, 0.08), dark, 0, -1.05, -0.7);
    this.rotor = add(new THREE.BoxGeometry(9, 0.05, 0.35), dark, 0, 1.0, 0);
    this.tailRotor = add(new THREE.BoxGeometry(1.4, 0.2, 0.04), dark, -4.9, 0.9, 0.12);
    // Spotlight: a soft additive cone down to a bright disc on the ground.
    const beamMat = new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(cfg.spot, 1, 24, 1, true), beamMat);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(cfg.spot, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(this.root, this.beam, this.disc);
    this.x = 0; this.z = 0; this.y = cfg.alt + 30; this.angle = 0; this.t = 0;
    this.spotX = 0; this.spotZ = 0;
    this.leaving = false;
    this.active = false;
    this.groundY = 0;
    this.setVisible(false);
  }

  /** @param {boolean} on */
  setVisible(on) { this.root.visible = this.beam.visible = this.disc.visible = on; }

  /** Fly in from off-screen. @param {number} x @param {number} z */
  arrive(x, z) {
    this.active = true; this.leaving = false;
    this.x = x + 120; this.z = z - 80; this.y = this.cfg.alt + 15;
    this.spotX = x; this.spotZ = z;
    this.setVisible(true);
  }

  leave() { this.leaving = true; }

  /** Is (x, z) inside the spotlight circle? */
  lit(x, z) { return this.active && !this.leaving && Math.hypot(x - this.spotX, z - this.spotZ) < this.cfg.spot; }

  /** @param {number} dt @param {{x:number, z:number}} target @param {number} groundY */
  update(dt, target, groundY) {
    if (!this.active) return;
    this.t += dt;
    const c = this.cfg;
    let gx, gz, gy = c.alt;
    if (this.leaving) { gx = this.x + Math.cos(this.angle) * 200; gz = this.z + Math.sin(this.angle) * 200; gy = c.alt + 20; }
    else { gx = target.x + Math.cos(this.t * CONFIG.orbitSpeed) * CONFIG.orbit; gz = target.z + Math.sin(this.t * CONFIG.orbitSpeed) * CONFIG.orbit; }
    const dx = gx - this.x, dz = gz - this.z, d = Math.hypot(dx, dz);
    const step = Math.min(d, c.speed * dt * Math.min(1, d / 10 + 0.3));
    if (d > 0.01) { this.x += (dx / d) * step; this.z += (dz / d) * step; }
    this.y = lerp(this.y, gy, damp(0.8, dt));
    if (d > 2) this.angle = lerpAngle(this.angle, Math.atan2(dz, dx), damp(1.5, dt));
    this.spotX = lerp(this.spotX, target.x, damp(CONFIG.spotLag, dt));
    this.spotZ = lerp(this.spotZ, target.z, damp(CONFIG.spotLag, dt));
    this.groundY = groundY;
    if (this.leaving && d > 150) { this.active = false; this.setVisible(false); }
  }

  /** @param {number} dt */
  sync(dt) {
    if (!this.active) return;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(0, -this.angle, -0.12);
    this.rotor.rotation.y += dt * 30;
    this.tailRotor.rotation.z += dt * 40;
    const gy = (this.groundY ?? 0) + 0.06;
    const top = this.y - 1;
    const len = Math.hypot(this.x - this.spotX, top - gy, this.z - this.spotZ);
    this.beam.visible = this.disc.visible = !this.leaving;
    // Cone from the helicopter's belly (apex) to the spot on the ground (base).
    this.beam.position.set((this.x + this.spotX) / 2, (top + gy) / 2, (this.z + this.spotZ) / 2);
    this.beam.scale.set(1, len, 1);
    this.beam.lookAt(this.spotX, gy, this.spotZ);
    this.beam.rotateX(-Math.PI / 2);
    this.disc.position.set(this.spotX, gy, this.spotZ);
  }
}
