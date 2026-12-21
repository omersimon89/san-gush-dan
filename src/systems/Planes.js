// @ts-check
import { Plane } from '../entities/Plane.js';
import { PLANES } from '../data/vehicles.js';
import { buildAirliner, posePlane } from '../render/models/planeModels.js';
import { keepPrev } from '../core/math.js';
import { HE, pick } from '../ui/strings.he.js';

/**
 * The flyable planes at Ben Gurion (and the parked airliners). Planes aren't in game.vehicles: this system reads
 * the flight keys for the plane the active player is in and steps every plane itself.
 * Keys: W / S throttle, ↑ / ↓ pitch (↑ = climb), A / D (← / →) bank in the air / steer on the ground, Space brakes,
 * F gets in / out (out only on the ground and slow), R tows the plane back to its spot.
 */
const CONFIG = { exitMax: 4, wreckRespawn: 25, tails: ['#1d70b8', '#c1121f', '#2a9d8f'], lowWarn: 25, lowWarnEvery: 4 };

export class Planes {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    const A = game.layout.airport, scene = game.renderer.scene;
    /** @type {Plane[]} */
    this.list = (A?.planes ?? []).map((s) => new Plane(PLANES[s.type], s, scene));
    for (const [i, p] of (A?.airliners ?? []).entries()) {
      const m = buildAirliner(A.airlinerSize, CONFIG.tails[i % CONFIG.tails.length]);
      posePlane(m, p.x, 0, p.z, Math.PI / 2, 0, 0); // nose toward the terminal (+z)
      scene.add(m);
    }
    this.warnT = 0;
  }

  /** The plane the active player is flying, if any. */
  get current() { const v = this.game.crew.active.vehicle; return v?.plane ? v : null; }

  /** F next to a plane (on foot) or in one. Returns true when it handled F. */
  interact() {
    const g = this.game, p = g.crew.active, hud = g.hud;
    const cur = this.current;
    if (cur) {
      if (!cur.body.onGround) { hud.toast(pick(HE.planes.noParachute)); return true; }
      if (Math.abs(cur.body.speed) > CONFIG.exitMax) { hud.toast(HE.toasts.stopFirst); return true; }
      const r = g.crew.getOff(p);
      if (r === 'blocked') hud.toast(HE.toasts.exitBlocked);
      return true;
    }
    if (p.vehicle) return false;
    const pl = g.crew.nearestVehicle(p, this.list);
    if (!pl) return false;
    if (!pl.body.alive) { hud.toast(HE.planes.wreck); return true; }
    // Wanted (even ★★★★★ from walking airside) is no reason not to fly: the police keep chasing, the plane just leaves.
    g.crew.getOn(p, pl);
    hud.toast(HE.planes.board[pl.spec.id], 6000);
    if (g.wanted.stars > 0) hud.toast(HE.toasts3.planeWanted, 5000);
    return true;
  }

  /** Prompt line for the HUD. */
  prompt() {
    const g = this.game, p = g.crew.active, cur = this.current;
    if (cur) return cur.body.onGround && Math.abs(cur.body.speed) < CONFIG.exitMax ? HE.planes.promptExit : '';
    if (p.vehicle || p.down) return '';
    const pl = g.crew.nearestVehicle(p, this.list);
    return pl ? HE.planes.promptBoard.replace('{name}', HE.planes.names[pl.spec.id]) : '';
  }

  /** @param {number} dt @param {boolean} control */
  update(dt, control) {
    const g = this.game, input = g.input, me = g.crew.active;
    for (const pl of this.list) {
      const b = pl.body;
      keepPrev(b);
      const flying = !!pl.driver && pl.driver === me && control;
      b.occupied = !!pl.driver;
      b.throttleIn = flying ? input.axis('throttleDown', 'throttleUp') : -1;
      b.pitchIn = flying ? input.axis('pitchDown', 'pitchUp') : 0;
      b.rollIn = flying ? input.axis('left', 'right') : 0;
      b.brake = !pl.driver || (flying && input.isDown('handbrake'));
      b.step(dt, g.colliders, g.bus);
      if (pl.driver === me) this.#report(pl, dt);
      if (!b.alive) {
        if (pl.driver) { const d = pl.driver; g.crew.getOff(d, true); g.crew.sendToHospital(d); }
        if ((pl.wreckT += dt) > CONFIG.wreckRespawn) pl.respawn();
      }
    }
  }

  /** Toasts for the pilot: takeoff, landing, crash, too low. */
  #report(pl, dt) {
    const b = pl.body, hud = this.game.hud;
    if (b.lastEvent === 'takeoff') hud.toast(pick(HE.planes.takeoff));
    else if (b.lastEvent === 'landed') { hud.toast(pick(HE.planes.landed)); this.game.kombina.earn(2, 'landing'); }
    else if (b.lastEvent === 'crash') hud.toast(pick(HE.planes.crash));
    else if (b.lastEvent === 'ditch') hud.toast(HE.planes.ditch);
    this.warnT -= dt;
    if (!b.onGround && b.stalled && this.warnT <= 0) { hud.toast(HE.planes.stall, 1800); this.warnT = CONFIG.lowWarnEvery; }
  }

  /** @param {number} dt @param {number} t */
  sync(dt, t) { for (const pl of this.list) pl.sync(dt, t); }

  /** HUD gauges while flying. */
  view() {
    const pl = this.current;
    if (!pl) return null;
    const b = pl.body, g = this.game;
    return { alt: Math.max(0, Math.round(b.altitude(g.colliders))), kmh: Math.round(b.speed * 3.6), throttle: Math.round(b.throttle * 100), stall: b.stalled && !b.onGround, ground: b.onGround };
  }
}
