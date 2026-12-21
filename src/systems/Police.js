// @ts-check
import { Vehicle } from '../entities/Vehicle.js';
import { Officer } from '../entities/Officer.js';
import { Drone } from '../entities/Drone.js';
import { Helicopter } from '../entities/Helicopter.js';
import { AiDriver } from '../ai/AiDriver.js';
import { blinkSirens } from '../render/models/carModels.js';
import { VEHICLES } from '../data/vehicles.js';
import { POLICE, RESPONSE } from '../data/police.js';
import { HAZARDS } from '../data/events.js';
import { Arrest } from './Arrest.js';

/**
 * Everyone who comes after you, by wanted level (data/police.js RESPONSE):
 * inspectors and officers on foot, patrol cars, riot motorcycles, special-unit vans,
 * police drones, roadblocks and the helicopter. Decides whether the police can see you.
 */
const KIND_SPEC = { cars: 'police', motos: 'moto', vans: 'van' };

export class Police {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    /** @type {(Vehicle & {kind?:string, deployed?:boolean, life?:number})[]} */
    this.units = [];
    /** @type {(Officer & {fromCar?:boolean})[]} */
    this.officers = [];
    /** @type {Drone[]} */
    this.drones = [];
    this.heli = new Helicopter(game.renderer.scene, POLICE.heli);
    this.samples = game.roads.samples(10, 12);
    this.arrest = new Arrest(game, this);
    this.seen = false;
    /** Heat-decay multiplier while hiding (0 = not hiding). */
    this.hidden = 0;
    this.seenCd = 0;
    this.spawnCd = 0;
    this.roadblockCd = POLICE.roadblockEvery;
    this.time = 0;
    this.cullCd = 0;
    // A new star: the next wave takes a moment to react (no instant swarm).
    game.bus.on('wanted:changed', ({ stars, prev }) => {
      if (stars > prev) this.spawnCd = Math.max(this.spawnCd, POLICE.responseDelay[stars] ?? 0);
    });
  }

  /** The active player's body (or their vehicle's). */
  target() {
    const p = this.game.crew.active, b = p.vehicle ? p.vehicle.body : p.body;
    return { x: b.x, y: b.y, z: b.z, vx: b.vx, vz: b.vz, onFoot: !p.vehicle, stealth: p.stealth, player: p };
  }

  /** Line of sight between two points (eye heights included). */
  canSee(ax, ay, az, bx, by, bz) {
    return this.game.colliders.segmentClearFraction(ax, ay, az, bx, by, bz) === 1;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, w = g.wanted, t = this.target();
    this.time += dt;
    this.seenCd -= dt;
    if (this.seenCd <= 0) { this.seenCd = 0.2; this.hidden = this.#hiding(t); this.seen = this.#computeSeen(t); }
    w.update(dt, this.seen, this.hidden || 1);
    const want = RESPONSE[w.stars];

    this.#spawn(dt, want, t);
    this.cullCd -= dt;
    if (this.cullCd <= 0) { this.#cull(want, t, 0.5 - this.cullCd); this.cullCd = 0.5; }

    const canSee2D = (ax, az, bx, bz) => this.canSee(ax, 1, az, bx, 1, bz);
    for (const v of this.units) {
      if (!v.ai) continue;
      const d = Math.hypot(v.body.x - t.x, v.body.z - t.z);
      if (w.stars === 0) { v.ai.mode = 'cruise'; v.ai.speedCap = Infinity; v.ai.update(dt); continue; }
      if (v.kind === 'roadblock') { v.ai.update(dt); continue; }
      // On foot: stop next to you (no running people over), and let an officer out.
      v.ai.speedCap = t.onFoot && d < 9 ? 0 : Infinity;
      v.ai.update(dt, t, canSee2D);
      if (d < POLICE.pinRange && w.stars >= 2) this.arrest.pin(t);
      if (t.onFoot && d < POLICE.deployRange && !v.deployed && v.kind === 'cars' && w.stars >= 2 && Math.abs(v.body.forwardSpeed) < 3) {
        v.deployed = true;
        this.#addOfficer('officer', v.body.x - Math.sin(v.body.angle) * 1.6, v.body.z + Math.cos(v.body.angle) * 1.6, true);
      }
    }
    for (const o of this.officers) {
      const close = o.update(dt, w.stars > 0 ? t : o.body, g.colliders);
      if (close && w.stars > 0) this.arrest.contact(o, t);
    }
    this.arrest.update(dt, t);

    const dt3 = { x: t.x, y: t.y, z: t.z, stealth: t.stealth };
    for (const d of this.drones) d.update(dt, w.stars >= 4 ? dt3 : null, () => g.encounters.ticket(2));
    this.heli.update(dt, t, g.colliders.groundHeight(t.x, t.z));
    if (want.heli && !this.heli.active && w.stars > 0) this.heli.arrive(t.x, t.z);
    if (!want.heli && this.heli.active && !this.heli.leaving) this.heli.leave();

    this.roadblockCd -= dt;
    if (want.roadblocks && !t.onFoot && this.roadblockCd <= 0) { this.roadblockCd = POLICE.roadblockEvery; this.#roadblock(t); }
  }

  /** @param {ReturnType<Police['target']>} t */
  /** Hiding in the crater or in the pastry queue: a heat-decay multiplier, or 0. */
  #hiding(t) {
    const g = this.game;
    return Math.max(g.hazards?.hiding(t) ?? 0, g.events?.hiding(t) ?? 0);
  }

  #computeSeen(t) {
    if (this.game.wanted.stars === 0 || t.stealth) return false;
    // In a hideout, only someone standing right there sees you: no helicopter, no drones.
    const sight = this.hidden ? HAZARDS.crater.hideSight : POLICE.sight;
    if (!this.hidden && this.heli.lit(t.x, t.z)) return true;
    const ty = t.y + 1.2;
    for (const v of this.units) {
      const b = v.body;
      if (Math.hypot(b.x - t.x, b.z - t.z) < sight && this.canSee(b.x, b.y + 1.4, b.z, t.x, ty, t.z)) return true;
    }
    for (const o of this.officers) {
      if (!o.out && Math.hypot(o.x - t.x, o.z - t.z) < sight && this.canSee(o.x, o.y + 1.6, o.z, t.x, ty, t.z)) return true;
    }
    return !this.hidden && this.drones.some((d) => d.alive && Math.hypot(d.x - t.x, d.z - t.z) < POLICE.droneSight);
  }

  #spawn(dt, want, t) {
    this.spawnCd -= dt;
    if (this.spawnCd > 0 || this.game.wanted.stars === 0) return;
    const count = (k) => this.units.filter((v) => v.kind === k).length;
    const foot = (k) => this.officers.filter((o) => o.kind === (k === 'inspectors' ? 'inspector' : 'officer') && !o.fromCar).length;
    for (const k of /** @type {const} */ (['inspectors', 'officers'])) {
      if (foot(k) < want[k]) { const s = this.#footSpot(t); if (s) this.#addOfficer(k === 'inspectors' ? 'inspector' : 'officer', s.x, s.z, false); this.spawnCd = POLICE.spawnEvery; return; }
    }
    for (const k of /** @type {const} */ (['cars', 'motos', 'vans'])) {
      if (count(k) < want[k]) { this.#addUnit(k, t); this.spawnCd = POLICE.spawnEvery; return; }
    }
    if (this.drones.length < want.drones) {
      const d = new Drone({ kind: 'circle', cx: t.x, cz: t.z, r: 20, alt: 12 }, this.game.renderer.scene, this.game.colliders, { police: true });
      d.y += 20;
      this.drones.push(d);
      this.game.drones.push(d);
      this.spawnCd = POLICE.spawnEvery;
    }
  }

  #addUnit(kind, t) {
    const g = this.game;
    const s = this.#roadSpot(t, POLICE.spawnMin, POLICE.spawnMax);
    if (!s) return;
    const v = /** @type {any} */ (new Vehicle(VEHICLES[KIND_SPEC[kind]], { x: s.x, z: s.z, angle: s.angle }, g.renderer.scene));
    v.role = 'police'; v.kind = kind;
    v.ai = new AiDriver(v.body, g.roads, { mode: 'pursue', cruise: v.spec.maxSpeed * POLICE.pursuitSpeed });
    this.units.push(v);
    g.vehicles.push(v);
    return v;
  }

  #addOfficer(kind, x, z, fromCar) {
    const o = /** @type {any} */ (new Officer(kind, x, z, this.game.renderer.scene));
    o.fromCar = fromCar;
    o.body.y = this.game.colliders.groundHeight(x, z);
    this.officers.push(o);
  }

  /** A lane point at distance [min, max] from the target, out of its sight. */
  #roadSpot(t, min, max) {
    for (let tries = 0; tries < 20; tries++) {
      const s = this.samples[Math.floor(Math.random() * this.samples.length)];
      const d = Math.hypot(s.x - t.x, s.z - t.z);
      if (d < min || d > max) continue;
      if (this.game.vehicles.some((v) => Math.hypot(v.body.x - s.x, v.body.z - s.z) < 8)) continue;
      if (tries < 14 && this.canSee(t.x, 1.6, t.z, s.x, 1.2, s.z)) continue;
      return s;
    }
    return null;
  }

  #footSpot(t) {
    const walks = this.game.pedestrians.walks;
    for (let tries = 0; tries < 20; tries++) {
      const p = walks.pos(walks.random(Math.random));
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d < POLICE.footSpawnMin || d > POLICE.footSpawnMax) continue;
      if (tries < 14 && this.canSee(t.x, 1.6, t.z, p.x, 1.2, p.z)) continue;
      return p;
    }
    return null;
  }

  /** Two patrol cars parked across the road at the next intersection ahead. */
  #roadblock(t) {
    const g = this.game;
    const sp = Math.hypot(t.vx, t.vz);
    if (sp < 5) return;
    const hx = t.vx / sp, hz = t.vz / sp;
    const node = g.roads.nodes.find((n) => {
      const dx = n.x - t.x, dz = n.z - t.z, d = Math.hypot(dx, dz);
      return d > POLICE.roadblockMin && d < POLICE.roadblockMax && (dx * hx + dz * hz) / d > 0.85;
    });
    if (!node) return;
    const across = Math.atan2(hz, hx) + Math.PI / 2;
    for (const o of [-2.8, 2.8]) {
      const x = node.x + Math.cos(across) * o - hx * 4, z = node.z + Math.sin(across) * o - hz * 4;
      const v = /** @type {any} */ (new Vehicle(VEHICLES.police, { x, z, angle: across + (o > 0 ? 0 : Math.PI) }, g.renderer.scene));
      v.role = 'police'; v.kind = 'roadblock'; v.life = POLICE.roadblockLife;
      v.ai = new AiDriver(v.body, g.roads, { mode: 'park' });
      this.units.push(v);
      g.vehicles.push(v);
    }
  }

  /** Remove units that are too far, surplus for the current stars, wrecked, or (when calm) out of sight. */
  /** @param {any} want @param {any} t @param {number} dt time since the last cull */
  #cull(want, t, dt) {
    const g = this.game, calm = g.wanted.stars === 0;
    const visible = (x, z) => Math.hypot(x - t.x, z - t.z) < 60 && this.canSee(t.x, 1.6, t.z, x, 1.2, z);
    for (const v of [...this.units]) {
      const d = Math.hypot(v.body.x - t.x, v.body.z - t.z);
      if (v.kind === 'roadblock') v.life = (v.life ?? 0) - dt;
      const surplus = v.kind !== 'roadblock' && this.units.filter((u) => u.kind === v.kind).length > (want[v.kind] ?? 0);
      const gone = d > POLICE.despawn || (!v.body.alive && d > 60) || (v.kind === 'roadblock' && (v.life ?? 0) <= 0 && !visible(v.body.x, v.body.z));
      if (gone || ((calm || surplus) && !visible(v.body.x, v.body.z) && !v.driver)) this.#removeUnit(v);
    }
    for (const o of [...this.officers]) {
      const d = Math.hypot(o.x - t.x, o.z - t.z);
      if (d > POLICE.despawn || ((calm || d > 70) && !visible(o.x, o.z))) { o.dispose(); this.officers.splice(this.officers.indexOf(o), 1); }
    }
    for (const dr of [...this.drones]) {
      if (dr.state === 'dead' || (this.drones.length > want.drones && dr.alive && Math.hypot(dr.x - t.x, dr.z - t.z) > 50)) this.#removeDrone(dr);
    }
  }

  #removeUnit(v) {
    if (v.driver) return; // the crew stole it — it's theirs now
    v.dispose();
    this.units.splice(this.units.indexOf(v), 1);
    this.game.vehicles.splice(this.game.vehicles.indexOf(v), 1);
  }

  #removeDrone(d) {
    d.dispose();
    this.drones.splice(this.drones.indexOf(d), 1);
    this.game.drones.splice(this.game.drones.indexOf(d), 1);
  }

  /** The crew took a police vehicle: it stops being police. @param {Vehicle} v */
  release(v) {
    v.ai = null;
    v.role = 'crew';
    const i = this.units.indexOf(/** @type {any} */ (v));
    if (i >= 0) this.units.splice(i, 1);
  }

  /** Everyone goes home (busted / hospital). */
  clearAll() {
    for (const v of [...this.units]) this.#removeUnit(v);
    for (const o of this.officers) o.dispose();
    this.officers = [];
    for (const d of [...this.drones]) this.#removeDrone(d);
    if (this.heli.active) this.heli.leave();
    this.arrest.reset();
  }

  /** A flying chair: did it hit an officer? @param {{x:number, y:number, z:number}} c */
  chairHit(c) {
    return this.officers.find((o) => !o.out && c.y < o.y + 2 && Math.hypot(o.x - c.x, o.z - c.z) < 0.7) ?? null;
  }

  /** @param {number} dt */
  sync(dt) {
    for (const o of this.officers) o.sync(dt);
    this.heli.sync(dt);
    blinkSirens(this.time);
  }
}
