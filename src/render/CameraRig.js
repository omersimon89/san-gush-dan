// @ts-check
import { clamp, damp, lerp, lerpAngle, wrapAngle } from '../core/math.js';

/**
 * Third-person chase camera.
 * - Mouse (pointer lock) orbits; after a pause the camera swings back behind the car.
 * - On foot it only swings while you walk roughly away from it, so strafing doesn't spin you in circles.
 * - Pulls in front of buildings that would block the view.
 */
const CONFIG = {
  footDist: 5.2, footHeight: 1.55, footPitch: 0.3,
  carDist: 7.4, carHeight: 1.35, carPitch: 0.2, carDistPerSpeed: 0.07,
  mouseSens: 0.0026, manualHold: 1.6, minPitch: -0.12, maxPitch: 1.25,
  fov: 62, fovPerSpeed: 0.38, fovMax: 76,
  switchHeight: 18,
  ceilingGap: 0.4, hillGap: 0.8,
  // Flying: further back and higher, follows the nose quickly and tilts with the plane's pitch.
  planeDist: 15, planeDistPerSpeed: 0.09, planeHeight: 2.6, planePitch: 0.2, planeFollow: 4.5, planeFovMax: 82,
  // The cable car: well back and above the cabin (looking past it at the slope and the view), turning slowly with the line.
  cableDist: 16, cableHeight: 2, cablePitch: 0.42, cableFollow: 0.8,
};

/** @typedef {{x:number, y:number, z:number, heading:number, speed:number, inVehicle:boolean, reversing:boolean, plane?:{pitch:number}|null, cable?:boolean}} Focus */

export class CameraRig {
  /** @param {import('three').PerspectiveCamera} camera @param {import('../physics/Colliders.js').Colliders} colliders */
  constructor(camera, colliders, yaw = 0) {
    this.camera = camera;
    this.colliders = colliders;
    this.yaw = yaw;
    this.pitch = CONFIG.footPitch;
    this.dist = CONFIG.footDist;
    this.manualT = 0;
    this.shake = 0;
    this.tx = 0; this.ty = 0; this.tz = 0;
    this.first = true;
    /** @type {{t:number, dur:number, fx:number, fy:number, fz:number, lx:number, ly:number, lz:number} | null} */
    this.trans = null;
    /** Indoors: the ceiling height at (x, z), or null outside. The camera stays under it. @type {((x:number, z:number) => number|null) | null} */
    this.ceilingAt = null;
  }

  addShake(amount) { this.shake = Math.max(this.shake, amount); }

  /**
   * Character switch: fly up and over from where the camera is now to the new character's chase view.
   * @param {number} duration seconds @param {number} heading the new character's heading
   */
  startTransition(duration, heading) {
    const c = this.camera.position;
    this.trans = { t: 0, dur: duration, fx: c.x, fy: c.y, fz: c.z, lx: this.tx, ly: this.ty, lz: this.tz };
    this.yaw = heading;
    this.pitch = CONFIG.footPitch;
    this.manualT = 0;
    this.first = true; // snap the target to the new character
  }

  /** @param {number} dt @param {Focus} f @param {{x:number, y:number}} mouse */
  update(dt, f, mouse) {
    if (mouse.x || mouse.y) {
      this.yaw += mouse.x * CONFIG.mouseSens;
      this.pitch = clamp(this.pitch + mouse.y * CONFIG.mouseSens, CONFIG.minPitch, CONFIG.maxPitch);
      this.manualT = CONFIG.manualHold;
    }
    this.manualT -= dt;
    const speed = Math.abs(f.speed);
    if (this.manualT <= 0) {
      if (f.cable) {
        this.yaw = lerpAngle(this.yaw, f.heading, damp(CONFIG.cableFollow, dt));
        this.pitch = lerp(this.pitch, CONFIG.cablePitch, damp(1.2, dt));
      } else if (f.plane) {
        this.yaw = lerpAngle(this.yaw, f.heading, damp(speed > 2 ? CONFIG.planeFollow : 1.5, dt));
        this.pitch = lerp(this.pitch, clamp(CONFIG.planePitch - f.plane.pitch * 0.8, CONFIG.minPitch, 0.9), damp(2.5, dt));
      } else if (f.inVehicle) {
        if (speed > 2 && !f.reversing) this.yaw = lerpAngle(this.yaw, f.heading, damp(2.6, dt));
        this.pitch = lerp(this.pitch, CONFIG.carPitch, damp(1.5, dt));
      } else if (speed > 0.5 && Math.cos(wrapAngle(f.heading - this.yaw)) > 0.3) {
        this.yaw = lerpAngle(this.yaw, f.heading, damp(1.2, dt));
      }
    }

    const k = this.first ? 1 : damp(f.inVehicle ? 14 : 10, dt);
    this.first = false;
    this.tx = lerp(this.tx, f.x, k);
    this.ty = lerp(this.ty, f.y + (f.cable ? CONFIG.cableHeight : f.plane ? CONFIG.planeHeight : f.inVehicle ? CONFIG.carHeight : CONFIG.footHeight), f.plane ? 1 : k);
    this.tz = lerp(this.tz, f.z, k);
    if (f.plane) { this.tx = f.x; this.tz = f.z; } // fast planes: no lag, or the plane slides out of frame

    const want = f.cable ? CONFIG.cableDist : f.plane ? CONFIG.planeDist + speed * CONFIG.planeDistPerSpeed
      : f.inVehicle ? CONFIG.carDist + speed * CONFIG.carDistPerSpeed : CONFIG.footDist;
    const cp = Math.cos(this.pitch), dx = -Math.cos(this.yaw) * cp, dz = -Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch);
    const clear = this.colliders.segmentClearFraction(this.tx, this.ty, this.tz, this.tx + dx * want, this.ty + dy * want, this.tz + dz * want);
    const allowed = Math.max(1.2, want * clear - 0.3);
    this.dist = allowed < this.dist ? allowed : lerp(this.dist, allowed, damp(2.5, dt));

    const cam = this.camera;
    const cx = this.tx + dx * this.dist, cz = this.tz + dz * this.dist;
    // Never under a hill (riding the cable car down the Hermon's face, driving below a slope); flat ground keeps the old 0.4 m floor.
    const hill = this.colliders.terrain ? this.colliders.terrain(cx, cz) : 0;
    cam.position.set(cx, Math.max(hill > 0 ? hill + CONFIG.hillGap : 0.4, this.ty + dy * this.dist), cz);
    const ceil = this.ceilingAt?.(this.tx, this.tz);
    if (ceil != null) cam.position.y = Math.min(cam.position.y, ceil - CONFIG.ceilingGap);
    if (this.shake > 0.001) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-7 * dt);
    }
    cam.lookAt(this.tx, this.ty + 0.15, this.tz);
    if (this.trans) this.#applyTransition(dt);
    const fov = f.plane ? Math.min(CONFIG.planeFovMax, CONFIG.fov + speed * 0.2)
      : f.inVehicle ? Math.min(CONFIG.fovMax, CONFIG.fov + speed * CONFIG.fovPerSpeed) : CONFIG.fov;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = lerp(cam.fov, fov, damp(4, dt));
      cam.updateProjectionMatrix();
    }
  }

  /** Blend from the old view to the normal chase view along a high arc. @param {number} dt */
  #applyTransition(dt) {
    const tr = /** @type {NonNullable<typeof this.trans>} */ (this.trans);
    tr.t += dt;
    const u = Math.min(1, tr.t / tr.dur);
    const e = u * u * (3 - 2 * u);
    const cam = this.camera, arc = Math.sin(Math.PI * u);
    const dist = Math.hypot(cam.position.x - tr.fx, cam.position.z - tr.fz);
    cam.position.set(lerp(tr.fx, cam.position.x, e), lerp(tr.fy, cam.position.y, e) + arc * (CONFIG.switchHeight + dist * 0.25), lerp(tr.fz, cam.position.z, e));
    cam.lookAt(lerp(tr.lx, this.tx, e), lerp(tr.ly, this.ty + 0.15, e), lerp(tr.lz, this.tz, e));
    if (u >= 1) this.trans = null;
  }
}
