// @ts-check
import * as THREE from 'three';
import { VehicleBody } from '../physics/VehicleBody.js';
import { buildMazda3 } from '../render/models/mazda3Model.js';
import { buildEbike } from '../render/models/ebikeModel.js';
import { buildCar, buildMoto } from '../render/models/carModels.js';
import { buildRzr, buildKayak, buildJetski } from '../render/models/offroadModels.js';
import { buildAssetCar } from '../render/models/assetCarModel.js';
import { buildVehicle } from '../render/models/vehicleBuild.js';
import { buildMotorcycle, buildBicycle } from '../render/models/twoWheelModels.js';
import { addContactShadow } from '../render/models/carDressing.js';
import { clamp, damp, lerp, drawPose } from '../core/math.js';

/** Fallbacks for anything without a design (data/vehicleDesigns.js). */
const BUILDERS = { mazda3: buildMazda3, ebike: buildEbike, sedan: buildCar, police: buildCar, van: buildCar, moto: buildMotorcycle, scooter: buildMotorcycle, bicycle: buildBicycle, rzr: buildRzr, kayak: buildKayak, jetski: buildJetski, legacyMoto: buildMoto };
const BRAKE_ON = new THREE.Color('#ff2a1a'), BRAKE_OFF = new THREE.Color('#300000');
const BURNT = new THREE.Color('#2a2622');
const SMOKE_COUNT = 14;
/** Vehicles that ride on water get no contact shadow. */
const NO_SHADOW = new Set(['kayak', 'jetski']);

/** A drivable vehicle: physics body + model, wheels, roll/lean, brake lights, damage smoke. */
export class Vehicle {
  /**
   * @param {import('../data/vehicles.js').VehicleSpec} spec
   * @param {{x:number, z:number, angle:number, owner?:string, color?:string}} spawn
   * @param {THREE.Object3D} parent
   */
  constructor(spec, spawn, parent) {
    this.spec = { ...spec }; // own copy: upgrades change one vehicle, not the model line
    this.body = new VehicleBody(this.spec, spawn.x, spawn.z, spawn.angle);
    /** Back-reference so physics events ({body}) can find the vehicle. */
    /** @type {any} */ (this.body).vehicle = this;
    this.spawn = spawn;
    this.owner = spawn.owner ?? null;
    this.parent = parent;
    /** @type {import('./Player.js').Player | null} */
    this.driver = null;
    /** @type {import('../ai/AiDriver.js').AiDriver | null} AI at the wheel (traffic, police) */
    this.ai = null;
    /** @type {'crew'|'traffic'|'police'} */
    this.role = 'crew';
    // A designed car (the detailed procedural kit), else the imported model if there is one, else the old procedural one.
    this.view = spec.design ? buildVehicle(/** @type {any} */ (this.spec), spawn.color) : (buildAssetCar(this.spec, spawn.color) ?? BUILDERS[spec.model](this.spec, spawn.color));
    this.baseColor = this.view.mats.paint.color.clone();
    this.view.mats.tail.emissiveIntensity = 2.6; // brake lights bloom
    if (!NO_SHADOW.has(spec.model)) addContactShadow(this.view.root, spec.length, spec.width);
    parent.add(this.view.root);
    this.spin = 0; this.roll = spec.roll.parked; this.pitch = 0;
    this.smokeTimer = 0;
    /** @type {{mesh: THREE.Mesh, life:number, vy:number}[] | null} created on first heavy damage */
    this.smoke = null;
    this._v = new THREE.Vector3();
  }

  /** Remove from the scene (despawned traffic / police). */
  dispose() {
    this.view.root.removeFromParent();
    this.smoke?.forEach((p) => p.mesh.removeFromParent());
  }

  /** Radius around the center within which someone can get on. */
  get reach() { return this.spec.length / 2 + 1.4; }

  /** World position of a point in the (leaning) chassis frame. @param {THREE.Vector3} out */
  chassisPoint(out, x, y, z = 0) {
    return this.view.chassis.localToWorld(out.set(x, y, z));
  }

  /** @param {number} dt @param {number} [t] render interpolation between the last two logic steps */
  sync(dt, t = 1) {
    const b = this.body, v = this.view, s = this.spec;
    const at = drawPose(b, t, this._at ?? (this._at = { x: 0, y: 0, z: 0, angle: 0 }));
    v.root.position.set(at.x, at.y, at.z);
    v.root.rotation.y = -at.angle;
    const fwd = b.forwardSpeed;
    this.spin += (fwd * dt) / s.wheelRadius;
    for (const w of v.wheels) {
      w.wheel.rotation.z = -this.spin;
      if (w.front) w.pivot.rotation.y = -b.steerSmooth * 0.5;
    }
    const rollTarget = b.occupied ? clamp(-b.yawRate * fwd * s.roll.factor, -s.roll.max, s.roll.max) : s.roll.parked;
    this.roll = lerp(this.roll, rollTarget, damp(8, dt));
    this.pitch = lerp(this.pitch, clamp(b.accel * 0.004, -0.06, 0.05) + b.bump * 0.06, damp(8, dt));
    v.chassis.rotation.x = this.roll;
    v.chassis.rotation.z = this.pitch;
    v.mats.tail.emissive.copy(b.braking ? BRAKE_ON : BRAKE_OFF);
    const dmg = 1 - b.health / s.maxHealth;
    v.mats.paint.color.copy(this.baseColor).lerp(BURNT, dmg * 0.55);
    v.root.updateMatrixWorld(true);
    this.#updateSmoke(dt, dmg);
  }

  /** @param {number} dt @param {number} dmg */
  #updateSmoke(dt, dmg) {
    if (!this.smoke) {
      if (dmg <= 0.6) return;
      this.smoke = Array.from({ length: SMOKE_COUNT }, () => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshLambertMaterial({ color: '#8d8d8d', transparent: true, opacity: 0, depthWrite: false }));
        m.visible = false;
        this.parent.add(m);
        return { mesh: m, life: 0, vy: 0 };
      });
    }
    if (dmg > 0.6) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = this.body.alive ? 0.16 : 0.08;
        const p = this.smoke.find((s) => s.life <= 0);
        if (p) {
          this.chassisPoint(this._v, this.spec.smokeOffset.x, this.spec.smokeOffset.y);
          p.mesh.position.copy(this._v);
          p.life = 1.6; p.vy = 1.2 + Math.random() * 0.6;
          p.mesh.visible = true;
          /** @type {THREE.MeshLambertMaterial} */ (p.mesh.material).color.set(this.body.alive ? '#9a9a9a' : '#3a3a3a');
        }
      }
    }
    for (const p of this.smoke) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.x += (Math.random() - 0.5) * dt;
      const t = 1 - p.life / 1.6;
      p.mesh.scale.setScalar(0.6 + t * 2.2);
      /** @type {THREE.MeshLambertMaterial} */ (p.mesh.material).opacity = Math.max(0, 0.55 * (1 - t));
      if (p.life <= 0) p.mesh.visible = false;
    }
  }

  /** Towed back to where it was parked, repaired. */
  respawn() {
    this.body.reset(this.spawn.x, this.spawn.z, this.spawn.angle);
  }
}
