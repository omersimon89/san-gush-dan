// @ts-check
import { Vehicle } from '../entities/Vehicle.js';
import { AiDriver, clearAhead } from '../ai/AiDriver.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { VEHICLES } from '../data/vehicles.js';
import { TRAFFIC } from '../data/police.js';
import { pickTraffic } from '../data/vehicleDesigns.js';
import { HE, pick } from '../ui/strings.he.js';

/**
 * Ambient traffic: sedans cruising the right-hand lanes, keeping their distance, honking.
 * Plus the jam: the northbound Ayalon, crawling forever.
 * Cars spawn out of sight around the active player and vanish far away.
 */
export class Traffic {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.samples = game.roads.samples(10, 12);
    /** @type {Vehicle[]} */
    this.cars = [];
    this.spawnCd = 0;
    this.honks = Array.from({ length: 3 }, () => new SpeechBubble(game.renderer.scene, 1.4));
    this.honkI = 0;
    const road = game.layout.roads.find((r) => r.key === TRAFFIC.jam.road);
    this.jam = { ...TRAFFIC.jam, x: road.c + road.lane * -TRAFFIC.jam.dir, angle: TRAFFIC.jam.dir > 0 ? Math.PI / 2 : -Math.PI / 2 };
    this.jamTailCd = 0;
    /** Yom Kippur: no cars at all. */
    this.suspended = false;
    this.#fillJam();
  }

  #fillJam() {
    const j = this.jam, n = Math.floor(Math.abs(j.to - j.from) / j.spacing);
    for (let k = 0; k <= n; k++) {
      const z = j.from + j.dir * k * j.spacing;
      if (!this.game.vehicles.some((v) => Math.hypot(v.body.x - j.x, v.body.z - z) < 5)) this.#spawnAt(j.x, z, j.angle, true);
    }
  }

  /** Every AI car vanishes (on) or comes back (off). Stolen cars stay where they are. @param {boolean} on */
  suspend(on) {
    if (on === this.suspended) return;
    this.suspended = on;
    if (on) for (const v of [...this.cars]) this.remove(v);
    else this.#fillJam();
  }

  /** Is (x, z) inside the jam lane? */
  inJam(x, z) {
    const j = this.jam;
    return Math.abs(x - j.x) < 2.5 && z <= Math.max(j.from, j.to) + 4 && z >= Math.min(j.from, j.to) - 4;
  }

  #spawnAt(x, z, angle, jam = false) {
    const g = this.game, T = TRAFFIC;
    // The mix of Israeli traffic; the jam's tight spacing has no room for a bus.
    const spec = VEHICLES[pickTraffic(Math.random(), jam)];
    const color = spec.livery ? spec.color : T.colors[Math.floor(Math.random() * T.colors.length)];
    const v = new Vehicle(spec, { x, z, angle, color }, g.renderer.scene);
    v.role = 'traffic';
    v.jam = jam;
    v.ai = new AiDriver(v.body, g.roads, { mode: 'cruise', cruise: jam ? T.jam.speed : T.cruise, turnSpeed: T.turnSpeed, slowZone: T.slowZone, lookahead: T.lookahead, straight: jam });
    v.ai.attach();
    // Start on the right level: Ayalon cars in the trench (even under a bridge), everyone else on top.
    v.body.y = g.colliders.groundHeight(x, z, v.ai.edge?.road === 'ayalon' ? -Infinity : Infinity);
    v.stuckT = 0;
    this.cars.push(v);
    g.vehicles.push(v);
    return v;
  }

  /** Take a car out of the world. @param {Vehicle} v */
  remove(v) {
    const g = this.game;
    v.dispose();
    this.cars.splice(this.cars.indexOf(v), 1);
    g.vehicles.splice(g.vehicles.indexOf(v), 1);
  }

  /** The crew stole it: it stops being traffic. @param {Vehicle} v */
  release(v) {
    v.ai = null;
    v.role = 'crew';
    const i = this.cars.indexOf(v);
    if (i >= 0) this.cars.splice(i, 1);
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, T = TRAFFIC;
    const focus = g.focus;
    if (this.suspended) return;
    // Things cars should not drive into: other cars, people on foot.
    const things = g.obstacles();

    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i], b = v.body, ai = /** @type {AiDriver} */ (v.ai);
      const room = clearAhead(b, things, 30, T.laneHalfWidth);
      const gap = T.gap + Math.max(0, b.forwardSpeed) * T.gapPerSpeed;
      ai.speedCap = room < gap ? Math.max(0, (room - 3.5) * 1.2) : Infinity;
      if (v.jam) {
        if (this.inJam(b.x, b.z)) ai.cruise = T.jam.speed * (1 + Math.sin(g.time * 0.7 + i) * 0.6);
        else { v.jam = false; ai.cruise = T.cruise; ai.straight = false; } // made it out of the jam. Mazal tov.
      }
      ai.update(dt);
      if (ai.blockedT > T.honkAfter && Math.random() < dt * 0.6) this.#honk(v);
      // Stuck for long and out of sight: tow it away.
      v.stuckT = Math.abs(b.forwardSpeed) < 0.3 && !v.jam ? v.stuckT + dt : 0;
      const far = Math.hypot(b.x - focus.x, b.z - focus.z);
      if ((far > T.despawn && !v.jam) || (v.stuckT > T.stuckDespawn && far > 40) || (!b.alive && far > 60)) this.remove(v);
    }

    // Keep the jam fed from the tail.
    this.jamTailCd -= dt;
    const j = this.jam;
    if (!this.cars.some((v) => v.jam && Math.abs(v.body.z - j.from) < j.spacing * 1.5)) this.jamTailCd = Math.min(this.jamTailCd, 0);
    if (this.jamTailCd <= 0) {
      this.jamTailCd = 1;
      const tailFree = !g.vehicles.some((v) => Math.abs(v.body.x - j.x) < 3 && Math.abs(v.body.z - j.from) < j.spacing);
      if (tailFree && Math.hypot(j.x - focus.x, j.from - focus.z) > 30) this.#spawnAt(j.x, j.from, j.angle, true);
    }

    // Roaming traffic: top up out of sight.
    this.spawnCd -= dt;
    const roaming = this.cars.filter((v) => !v.jam).length;
    if (roaming < T.maxCars && this.spawnCd <= 0) {
      this.spawnCd = 0.7;
      const s = this.#pickSpawn(focus);
      if (s) this.#spawnAt(s.x, s.z, s.angle);
    }
  }

  /** A lane point at the right distance, not visible from the focus, with room around it. */
  #pickSpawn(focus) {
    const g = this.game, T = TRAFFIC;
    for (let tries = 0; tries < 12; tries++) {
      const s = this.samples[Math.floor(Math.random() * this.samples.length)];
      const d = Math.hypot(s.x - focus.x, s.z - focus.z);
      if (d < T.spawnMin || d > T.spawnMax) continue;
      if (this.inJam(s.x, s.z)) continue;
      if (g.vehicles.some((v) => Math.hypot(v.body.x - s.x, v.body.z - s.z) < 9)) continue;
      if (d < 80 && g.colliders.segmentClearFraction(focus.x, 1.6, focus.z, s.x, 1.2, s.z) === 1) continue;
      return s;
    }
    return null;
  }

  /** @param {Vehicle} v */
  #honk(v) {
    const b = this.honks[this.honkI++ % this.honks.length];
    b.say(pick(HE.speech.honk), 1.2);
    b.anchor = v;
    this.game.bus.emit('horn', { x: v.body.x, z: v.body.z });
  }

  /** @param {number} dt */
  sync(dt) {
    for (const b of this.honks) {
      const v = b.anchor;
      if (v) b.update(dt, v.body.x, v.body.y + v.spec.height + 0.2, v.body.z);
    }
  }
}
