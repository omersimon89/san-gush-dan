// @ts-check
import { Player } from '../entities/Player.js';
import { PROTAGONISTS, CREW_ORDER } from '../characters/protagonists.js';

/**
 * The three protagonists: who's active, switching (C), getting on/off vehicles, hospital trips.
 * Each character keeps their own position, health and vehicle while you play someone else.
 */
const CONFIG = { switchTime: 1.5, hospitalTime: 3, startChairs: 6, maxChairs: 30, exitMaxSpeed: 3 };

export class Crew {
  /**
   * @param {{x:number,z:number,angle:number}} spawns map id → spawn
   * @param {import('three').Object3D} scene @param {import('../physics/Colliders.js').Colliders} colliders
   * @param {import('../core/EventBus.js').EventBus} bus
   */
  constructor(spawns, scene, colliders, bus) {
    this.colliders = colliders;
    this.bus = bus;
    this.players = CREW_ORDER.map((id) => {
      const p = new Player(PROTAGONISTS[id], spawns[id], scene);
      p.body.y = colliders.groundHeight(p.body.x, p.body.z);
      return p;
    });
    this.activeIndex = 0;
    /** @type {{t:number, dur:number} | null} */
    this.switching = null;
    /** Plastic chairs are a crew-wide stash; only Hezi throws them. */
    this.chairs = CONFIG.startChairs;
    this.maxChairs = CONFIG.maxChairs;
  }

  get active() { return this.players[this.activeIndex]; }
  /** @param {string} id */
  get(id) { return this.players.find((p) => p.id === id); }

  /** Cycle to the next character. Control is locked while the camera flies over. */
  /** Make a crew member active at once (loading a save: no fly-over). @param {string} id */
  setActive(id) {
    const i = this.players.findIndex((p) => p.id === id);
    if (i >= 0) this.activeIndex = i;
  }

  /** Switch with the fly-over: to the next character, or to `id` (a safehouse phone). @param {string} [id] */
  requestSwitch(id) {
    if (this.switching) return false;
    const i = id ? this.players.findIndex((p) => p.id === id) : -1;
    this.activeIndex = i >= 0 ? i : (this.activeIndex + 1) % this.players.length;
    this.switching = { t: 0, dur: CONFIG.switchTime };
    this.bus.emit('crew:switch', { player: this.active, duration: CONFIG.switchTime });
    return true;
  }

  /** @param {number} dt */
  update(dt) {
    if (this.switching && (this.switching.t += dt) >= this.switching.dur) this.switching = null;
    for (const p of this.players) {
      p.hitCooldown -= dt;
      if (p.hospitalT > 0 && (p.hospitalT -= dt) <= 0) {
        p.hospitalT = 0;
        p.health = p.character.maxHealth;
        p.body.place(p.spawn.x, p.spawn.z, p.spawn.angle);
        p.body.y = this.colliders.groundHeight(p.spawn.x, p.spawn.z);
        this.bus.emit('crew:hospital', { player: p }); // the bill and the toast: gameEvents
      }
    }
  }

  /** @param {Player} p */
  sendToHospital(p) {
    if (p.vehicle) this.getOff(p, true);
    p.hospitalT = CONFIG.hospitalTime;
    p.stealth = false;
  }

  /** @param {Player} p @param {import('../entities/Vehicle.js').Vehicle[]} vehicles */
  nearestVehicle(p, vehicles) {
    let best = null, bestD = Infinity;
    for (const v of vehicles) {
      if (v.driver) continue;
      const d = Math.hypot(v.body.x - p.body.x, v.body.z - p.body.z);
      if (d < v.reach && d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  /** @param {Player} p @param {import('../entities/Vehicle.js').Vehicle} v */
  getOn(p, v) {
    p.vehicle = v;
    v.driver = p;
    p.stealth = p.stealth && v.spec.riderVisible; // couriers stay invisible on a bike, not in a Mazda
  }

  /**
   * @param {Player} p @param {boolean} [force] skip the speed check (knocked out)
   * @returns {'ok'|'tooFast'|'blocked'}
   */
  getOff(p, force = false) {
    const v = p.vehicle;
    if (!v) return 'ok';
    const b = v.body;
    if (!force && Math.abs(b.forwardSpeed) > CONFIG.exitMaxSpeed) return 'tooFast';
    const spot = this.#exitSpot(v, p.body.radius) ?? (force ? { x: b.x, z: b.z } : null);
    if (!spot) return 'blocked';
    p.body.place(spot.x, spot.z, b.angle);
    p.body.y = this.colliders.groundHeight(spot.x, spot.z);
    p.vehicle = null;
    v.driver = null;
    return 'ok';
  }

  /** Driver's side (left) first, then right, behind, in front. */
  #exitSpot(v, r) {
    const b = v.body, fx = Math.cos(b.angle), fz = Math.sin(b.angle);
    const side = v.spec.width / 2 + 0.9, end = v.spec.length / 2 + 1.1;
    for (const [ox, oz] of [[fz * side, -fx * side], [-fz * side, fx * side], [-fx * end, -fz * end], [fx * end, fz * end]]) {
      const x = b.x + ox, z = b.z + oz;
      if (this.colliders.resolveCircle(x, z, r, 0).hit) continue;
      if (b.circles().some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r)) continue;
      return { x, z };
    }
    return null;
  }
}
