// @ts-check
import * as THREE from 'three';
import { CharacterBody } from '../physics/CharacterBody.js';
import { buildCharacter, animateCharacter } from '../render/models/characterModel.js';
import { clamp, drawPose } from '../core/math.js';
import { buildWeaponModel, TWO_HANDED, AIMED } from '../render/models/weaponModels.js';
import { AssetRig } from '../render/models/assetPersonModel.js';
import { hasPerson } from '../render/assets.js';
import { PEOPLE_ASSETS, PROTAGONIST_LOOKS, GEAR } from '../data/assets.js';
import { addProtagonistGear } from '../render/models/protagonistGear.js';

const RIDER_HIP = 0.87;     // seat height above the rider's root (procedural rig)
const ASSET_RIDER_HIP = 0.9; // the same for the imported models
const THROW_TIME = 0.4;
const FLOAT_LIFT = 0.2;      // lying on the Dead Sea: how high the back rides

/** A playable protagonist: physics body + low-poly model + health and ability state. */
export class Player {
  /**
   * @param {import('../characters/protagonists.js').Protagonist} character
   * @param {{x:number, z:number, angle:number}} spawn
   * @param {THREE.Object3D} parent
   */
  constructor(character, spawn, parent) {
    this.character = character;
    this.spawn = spawn;
    this.body = new CharacterBody(character.move, spawn.x, spawn.z, spawn.angle);
    // The imported skinned model if it loaded, else the procedural low-poly rig.
    const asset = PEOPLE_ASSETS[character.id];
    /** @type {any} */
    const own = PROTAGONIST_LOOKS[character.id];
    this.rig = hasPerson(asset) ? new AssetRig(asset, character.look, { outfit: own?.outfit }) : buildCharacter(character.look);
    if (this.rig.isAsset && own?.gear) addProtagonistGear(this.rig, own.gear);
    parent.add(this.rig.root);
    this.health = character.maxHealth;
    /** @type {import('./Vehicle.js').Vehicle | null} */
    this.vehicle = null;
    this.phase = 0;
    /** Ability state read by systems. */
    this.stealth = false;
    this.rage = 0;
    this.speedMul = 1;
    /** Body armor points (absorb most of each hit) and seconds of coffee speed: both from the stores. */
    this.armor = 0; this.coffeeT = 0;
    this.throwT = 0;
    this.hospitalT = 0;
    this.hitCooldown = 0;
    /** Seconds left in the aiming pose (after firing). */
    this.aimT = 0;
    /** Aim pitch for the pose (radians, + = up). */
    this.aimPitch = 0;
    /** @type {string | null} weapon in hand */
    this.weaponId = null;
    /** @type {Map<string, THREE.Object3D>} */
    this._weaponModels = new Map();
    this._v = new THREE.Vector3();
    this._at = { x: 0, y: 0, z: 0, angle: 0 };
  }

  get id() { return this.character.id; }
  get down() { return this.hospitalT > 0; }

  /** @param {number} n @param {import('../core/EventBus.js').EventBus} bus */
  damage(n, bus) {
    if (this.down || n <= 0) return;
    if (this.armor > 0) { const a = Math.min(this.armor, n * 0.7); this.armor -= a; n -= a; } // the vest from the gear store
    this.health = Math.max(0, this.health - n);
    bus.emit('player:damaged', { player: this, n });
    if (this.health === 0) bus.emit('player:down', { player: this });
  }

  startThrow() { this.throwT = 0.001; }

  /** Show a weapon in the right hand (null = empty hands). @param {string | null} id */
  holdWeapon(id) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    for (const m of this._weaponModels.values()) m.visible = false;
    if (!id) return;
    let m = this._weaponModels.get(id);
    if (!m) {
      m = buildWeaponModel(id) ?? undefined;
      if (!m) return;
      this.rig.hand.add(m);
      this._weaponModels.set(id, m);
    }
    m.visible = true;
  }

  /** Copy physics state to the model. @param {number} dt @param {number} [t] render interpolation (0..1) */
  sync(dt, t = 1) {
    const root = this.rig.root, v = this.vehicle;
    const at = drawPose(this.body, t, this._at);
    root.visible = !this.down && (!v || v.spec.riderVisible);
    // The courier box is always on Daniel's back (it glows while Courier Stealth is on); others show the bag only then.
    this.rig.bag.visible = (this.stealth || !!this.rig.courierBox) && !v;
    if (this.rig.courierBox) this.rig.bag.material.emissive.set(this.stealth ? GEAR.courierBox.glowStealth : '#000000');
    if (this.throwT > 0) { this.throwT += dt / THROW_TIME; if (this.throwT >= 1) this.throwT = 0; }
    this.aimT = Math.max(0, this.aimT - dt);
    this.rig.hand.visible = !v;
    const asset = this.rig.isAsset;
    if (v && v.spec.riderVisible) {
      // Sit on the seat; lean with the bike.
      v.chassisPoint(this._v, v.spec.seat.x, v.spec.seat.y - (asset ? ASSET_RIDER_HIP : RIDER_HIP));
      root.position.copy(this._v);
      root.rotation.set(v.roll, -v.body.angle, 0);
      if (asset) this.rig.animate(dt, this.#pose('sit', 0));
      else animateCharacter(this.rig, 0, 0, false, { sitting: true });
      return;
    }
    if (asset) return this.#syncAsset(dt, at);
    const b = this.body;
    if (b.floatingBack) {
      // The Dead Sea: on your back, face to the sky, arms out like you're reading the paper.
      root.position.set(at.x, at.y + FLOAT_LIFT, at.z);
      root.rotation.set(0, -at.angle, Math.PI / 2);
      animateCharacter(this.rig, 0, 0, false);
      this.rig.armL.rotation.x = -1.1; this.rig.armR.rotation.x = 1.1;
      this.rig.legL.rotation.x = -0.12; this.rig.legR.rotation.x = 0.12;
      return;
    }
    this.rig.legL.rotation.x = this.rig.legR.rotation.x = 0;
    root.position.set(at.x, at.y, at.z);
    root.rotation.set(0, -at.angle, 0);
    this.phase += b.speed * dt * 2.3;
    const w = this.weaponId;
    const aim = w && AIMED.has(w) && this.aimT > 0 ? { pitch: this.aimPitch, two: TWO_HANDED.has(w) } : null;
    animateCharacter(this.rig, this.phase, clamp(b.speed / this.character.move.sprintSpeed, 0, 1) * 1.1, !b.grounded, { throwT: this.throwT, aim, carry: !!w && !aim });
  }

  /** On foot / floating with the imported model. @param {number} dt @param {{x:number, y:number, z:number, angle:number}} at */
  #syncAsset(dt, at) {
    const b = this.body, root = this.rig.root;
    if (b.floatingBack) {
      root.position.set(at.x, at.y + FLOAT_LIFT, at.z);
      root.rotation.set(0, -at.angle, Math.PI / 2);
      this.rig.animate(dt, this.#pose('float', 0));
      return;
    }
    root.position.set(at.x, at.y, at.z);
    root.rotation.set(0, -at.angle, 0);
    this.rig.animate(dt, this.#pose('move', b.speed, b.grounded));
  }

  /** @param {'move'|'sit'|'float'} mode @param {number} speed @param {boolean} [grounded] */
  #pose(mode, speed, grounded = true) {
    const w = this.weaponId;
    const aim = w && AIMED.has(w) && this.aimT > 0 ? { pitch: this.aimPitch, two: TWO_HANDED.has(w) } : null;
    return { mode, speed, grounded, aim, carry: !!w && !aim, throwT: this.throwT, weapon: w };
  }
}
