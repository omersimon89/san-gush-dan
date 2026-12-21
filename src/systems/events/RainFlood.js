// @ts-check
import { Vehicle } from '../../entities/Vehicle.js';
import { VEHICLES } from '../../data/vehicles.js';
import { EVENTS } from '../../data/events.js';
import { clamp } from '../../core/math.js';
import { floatPose } from '../../physics/Water.js';
import { HE } from '../../ui/strings.he.js';

/**
 * Rain Flood: the first rain of the year. The Ayalon and the low streets fill with water,
 * car engines drown, and kayaks appear at the Ayalon — the fastest way across town.
 * The water flows (Water.currentAt: the Ayalon runs north): it carries kayaks, stalled cars and anyone wading
 * in deep water; boats bob and tilt on the waves; anything moving through the water throws up spray.
 */
const DRIFT = {
  boat: 0.75,       // share of the current a kayak / jet-ski drifts with
  car: 0.35,        // a stalled car, slowly
  person: 0.55,     // someone in water deeper than `swept`
  swept: 0.9,
  splashSpeed: 1.2, // moving faster than this through water deeper than `splashDepth` throws spray
  splashDepth: 0.12, splashEvery: 0.06,
  carBob: 0.35,     // cars in deep water bob a little (share of a boat's motion)
};
export class RainFlood {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.key = 'flood';
    /** @type {Vehicle[]} */
    this.kayaks = [];
    this.level = 0;
    this.stallToast = false;
  }

  start() {
    const g = this.game;
    this.level = 0;
    this.stallToast = false;
    g.hud.toast(HE.events.flood.start, 6000);
    const zone = g.water.zones.find((z) => z.key === 'ayalon');
    if (!zone) return;
    // Kayaks wait at the stretch of the Ayalon closest to the player.
    // On the trench floor (where the water is), never under a bridge.
    const A = g.layout.ayalon, F = EVENTS.flood;
    const cx = (zone.minX + zone.maxX) / 2, n = F.kayaks;
    let z0 = clamp(g.focus.z, F.kayakZ[0], F.kayakZ[1]);
    for (const b of A?.bridges ?? []) if (z0 > b.z0 - 8 && z0 < b.z1 + 8) z0 = b.z1 + 8;
    for (let k = 0; k < n; k++) {
      const x = cx + [-11, -5, 5][k % 3], z = z0 - Math.floor(k / 3) * 6; // clear of the median and the jam lane
      const v = new Vehicle(VEHICLES.kayak, { x, z, angle: -Math.PI / 2 }, g.renderer.scene);
      v.body.y = g.colliders.groundHeight(x, z, -Infinity);
      v.role = 'crew';
      v.eventKayak = true;
      this.kayaks.push(v);
      g.vehicles.push(v);
    }
    this.kayakToast = 4;
  }

  end() {
    this.game.hud.toast(HE.events.flood.end, 5000);
  }

  /** The water has drained: take back the kayaks nobody is sitting in. Returns true when all are gone. */
  cleanup() {
    const g = this.game;
    for (const v of [...this.kayaks]) {
      if (v.driver) continue;
      v.dispose();
      g.vehicles.splice(g.vehicles.indexOf(v), 1);
      this.kayaks.splice(this.kayaks.indexOf(v), 1);
    }
    return this.kayaks.length === 0;
  }

  /** @param {number} dt @param {number} t seconds since start @param {number} duration */
  update(dt, t, duration) {
    const g = this.game, F = EVENTS.flood;
    // Fill, hold, drain.
    this.level = clamp(Math.min(t / F.rise, (duration - t) / F.fall), 0, 1);
    g.water.setFlood(this.level);
    if (this.kayakToast > 0 && (this.kayakToast -= dt) <= 0) g.hud.toast(HE.events.flood.kayak, 4500);
    const v = g.crew.active.vehicle;
    if (v && v.body.stalled && !this.stallToast) { this.stallToast = true; g.hud.toast(HE.events.flood.stall, 4000); }
    this.#drift(dt);
  }

  /** The current pushes what floats or wades. */
  #drift(dt) {
    const g = this.game, W = g.water, col = g.colliders;
    for (const v of g.vehicles) {
      if (v.plane) continue;
      const b = v.body, depth = col.waterDepth(b.x, b.z, b.y);
      if (depth < 0.2) continue;
      const k = v.spec.floats ? DRIFT.boat * (v.driver ? 0.5 : 1) : b.stalled ? DRIFT.car : 0;
      if (!k) continue;
      const c = W.currentAt(b.x, b.z);
      b.x += c.x * k * dt; b.z += c.z * k * dt;
    }
    for (const p of g.crew.players) {
      if (p.vehicle) continue;
      const b = p.body;
      if (col.waterDepth(b.x, b.z, b.y) < DRIFT.swept) continue;
      const c = W.currentAt(b.x, b.z);
      b.x += c.x * DRIFT.person * dt; b.z += c.z * DRIFT.person * dt;
    }
  }

  hudMeter() { return { label: HE.events.flood.meter, value: this.level }; }

  /** @param {number} progress */
  mood(progress) {
    const rain = clamp(Math.min(progress * 8, (1 - progress) * 6), 0, 1);
    return { sunset: 0, rain };
  }

  /** Boats ride the waves; spray around anything moving through the water. @param {number} dt */
  sync(dt) {
    const g = this.game, col = g.colliders, fx = g.events.weather.flood;
    if (!fx || g.water.flood < 0.02) return;
    this.splashT = (this.splashT ?? 0) - dt;
    const spray = this.splashT <= 0;
    if (spray) this.splashT = DRIFT.splashEvery;
    for (const v of g.vehicles) {
      if (v.plane || !g.water.floodZoneAt(v.body.x, v.body.z)) continue;
      const b = v.body, level = g.water.levelAt(b.x, b.z), depth = level - col.groundHeight(b.x, b.z, b.y);
      if (depth < DRIFT.splashDepth) continue;
      const share = v.spec.floats ? 1 : depth > 0.6 ? DRIFT.carBob : 0;
      if (share) {
        // Vehicle.sync sets the root's height and the chassis' tilt every frame, so this rides on top of them.
        const fp = floatPose(level, b.x, b.z, fx.t, fx.calm), root = v.view.root, ch = v.view.chassis;
        if (v.spec.floats) root.position.y = fp.y + 0.1;
        else root.position.y += (fp.y - level) * share;
        ch.rotation.x += fp.roll * share; ch.rotation.z += fp.pitch * share;
      }
      const speed = Math.hypot(b.vx, b.vz);
      if (spray && speed > DRIFT.splashSpeed) {
        const fx0 = Math.cos(b.angle), fz0 = Math.sin(b.angle);
        fx.splash(b.x + fx0 * 1.6, level, b.z + fz0 * 1.6, speed, Math.min(10, 2 + Math.round(speed / 3)));
      }
    }
    const people = [...g.crew.players.filter((p) => !p.vehicle).map((p) => ({ x: p.body.x, z: p.body.z, y: p.body.y, s: p.body.speed ?? 0 })),
      ...g.pedestrians.peds.filter((p) => p.mode !== 'down').map((p) => ({ x: p.x, z: p.z, y: p.y, s: p.mode === 'flee' ? 3 : 1.3 }))];
    if (spray) for (const q of people) {
      if (!g.water.floodZoneAt(q.x, q.z) || q.s < DRIFT.splashSpeed * 0.8) continue;
      const level = g.water.levelAt(q.x, q.z);
      if (level - col.groundHeight(q.x, q.z, q.y) > DRIFT.splashDepth) fx.splash(q.x, level, q.z, q.s * 1.4, 3);
    }
  }
}
