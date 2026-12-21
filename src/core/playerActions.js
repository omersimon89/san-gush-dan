// @ts-check
import { HE, pick } from '../ui/strings.he.js';

/** What the active player does with keys: F (missions, bribe, get on/off, carjack), abilities, sitting in the jam. */
const CONFIG = { carjackMaxSpeed: 4, jamRage: 6 };

/** What abilities can see and do, for one crew member. @param {any} g @param {import('../entities/Player.js').Player} p */
export function abilityContext(g, p) {
  const active = p === g.crew.active;
  return {
    player: p, kombina: g.kombina, crew: g.crew,
    aimYaw: g.cameraRig.yaw,
    sprinting: active && g.input.isDown('sprint'),
    toast: (/** @type {string} */ s, /** @type {number|undefined} */ ms) => { if (active) g.hud.toast(s, ms); },
    spawnRoadworks: (x, z, h) => g.roadworks.spawnLine(x, z, h),
    throwChair: (pl, yaw) => g.combat.throwChair(pl, yaw),
  };
}

/**
 * F: start a mission, bribe the guard, or get on / off a vehicle (including someone else's).
 * Returns false when there was nothing to do (on foot, F then fires the weapon). @param {any} g
 */
export function interact(g) {
  const p = g.crew.active, hud = g.hud;
  if (g.ext.interact()) return true; // planes, safehouse spots, store counters, job boards
  if (!p.vehicle && g.missions.tryStart()) return true;
  if (g.king.greet()) return true;
  if (!p.vehicle && g.interiors.tryUse()) return true;
  if (g.encounters.canBribe()) { g.encounters.bribe(); return true; }
  if (!p.vehicle) {
    const v = g.crew.nearestVehicle(p, g.vehicles);
    // Yom Kippur: a kid's bike (ridden, parked or fallen) comes before any empty vehicle that isn't right here.
    const close = v && Math.hypot(v.body.x - p.body.x, v.body.z - p.body.z) < 1.5;
    if (!close && g.events.active?.stealBike?.(p)) return true;
    if (!v) return false;
    if (v.ai) {
      if (Math.abs(v.body.forwardSpeed) > CONFIG.carjackMaxSpeed) return false;
      const police = v.role === 'police';
      (police ? g.police : g.traffic).release(v);
      g.wanted.crime('carjack', true);
      g.pedestrians.panic(v.body.x, v.body.z, 20);
      hud.toast(police ? HE.toasts.stealPolice : pick(HE.toasts.carjack));
    }
    g.crew.getOn(p, v);
    if (!v.body.alive) hud.toast(HE.toasts.carDead);
    else if (v.role === 'crew' && v.owner) hud.toast(pick(v.spec.riderVisible ? HE.toasts.enterBike : HE.toasts.enterCar));
    return true;
  }
  const r = g.crew.getOff(p);
  if (r === 'tooFast') hud.toast(HE.toasts.stopFirst);
  else if (r === 'blocked') hud.toast(HE.toasts.exitBlocked);
  return true;
}

/** Sitting in the jam: a toast, and Hezi's rage builds. @param {any} g @param {number} dt */
export function sitInJam(g, dt) {
  const p = g.crew.active, v = p.vehicle;
  g.jamToastCd -= dt;
  if (!v || !g.traffic.inJam(v.body.x, v.body.z) || Math.abs(v.body.forwardSpeed) > 3) return;
  if (g.jamToastCd <= 0) { g.hud.toast(HE.toasts.jam); g.jamToastCd = 60; }
  const a = g.abilities.get(p.id);
  if (a && 'addRage' in a) a.addRage(p, CONFIG.jamRage * dt);
}

/**
 * Safety net: if a crew member or crew vehicle ever ends up with a non-finite position (a physics edge case),
 * put it back where it last was fine instead of letting NaN spread through every push-out. @param {any} g
 */
export function nanWatchdog(g) {
  const fix = (b, key) => {
    if (Number.isFinite(b.x) && Number.isFinite(b.z) && Number.isFinite(b.y)) { b[key] = { x: b.x, y: b.y, z: b.z }; return; }
    const ok = b[key] ?? { x: 0, y: 0, z: 0 };
    console.warn('NaN position repaired', key);
    b.x = ok.x; b.y = ok.y; b.z = ok.z; b.vx = 0; b.vz = 0; if ('vy' in b) b.vy = 0;
  };
  for (const p of g.crew.players) fix(p.body, '_good');
  for (const v of g.vehicles) if (v.role === 'crew') fix(v.body, '_good');
}