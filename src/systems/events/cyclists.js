// @ts-check
/**
 * Yom Kippur's riders as plain data (no three): who is riding, who stopped to chat with the bike parked beside them,
 * who was knocked over, and who just lost their bike and is running away. Pure, so the tests can drive it.
 *
 * A rider: { x, z, angle, state: 'ride'|'parked'|'down'|'flee', bike: boolean, color, fleeX, fleeZ, t }.
 * - 'parked': stopped, the kid stands beside the bike (it leans on its stand); a free bike to grab.
 * - 'down': knocked over by a car for a few seconds (the bike lies on the road; also grabbable).
 * - 'flee': the bike is gone; the kid runs away from the thief for a while, then is recycled with a new bike.
 */

export const CYCLISTS = {
  /** How close (m) you must be to a rider or a bike to take it with F. */
  reach: 2.4,
  /** Share of riders that spawn parked, chatting next to their bike. */
  parkedShare: 0.2,
  /** Seconds a parked kid stands before riding off again (random in range). */
  parkedTime: [6, 16],
  /** The robbed kid runs this fast, this long, then disappears (and comes back later with another bike). */
  fleeSpeed: 4.2, fleeTime: 6,
  /** Seconds a rider stays down after a car hits them. */
  downTime: 3,
};

/** The nearest bike that can be taken (a rider's, a parked one or a fallen one) within reach; -1 if none. @param {any[]} riders */
export function nearestBike(riders, x, z, reach = CYCLISTS.reach) {
  let best = -1, bestD = reach;
  riders.forEach((r, i) => {
    if (!r.bike || r.state === 'flee') return;
    const d = Math.hypot(r.x - x, r.z - z);
    if (d <= bestD) { bestD = d; best = i; }
  });
  return best;
}

/**
 * Take a rider's bike: the kid lets go (or falls off) and runs away from the thief, panicking.
 * Returns where the bike stands and which way it faces, for the drivable bicycle that replaces it.
 * @param {any} r @param {number} fromX @param {number} fromZ thief's position
 */
export function takeBike(r, fromX, fromZ) {
  const bike = { x: r.x, z: r.z, angle: r.angle ?? 0, color: r.color, wasRiding: r.state === 'ride' };
  let dx = r.x - fromX, dz = r.z - fromZ;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) { dx = -Math.sin(bike.angle); dz = Math.cos(bike.angle); } else { dx /= d; dz /= d; }
  // The kid steps off to the side away from the thief before running.
  Object.assign(r, { bike: false, state: 'flee', t: CYCLISTS.fleeTime, fleeX: dx, fleeZ: dz, x: r.x + dx * 0.9, z: r.z + dz * 0.9 });
  return bike;
}

/** Run a robbed kid away; true when they're gone (recycle them). @param {any} r @param {number} dt */
export function stepFleeing(r, dt) {
  r.t -= dt;
  r.x += r.fleeX * CYCLISTS.fleeSpeed * dt;
  r.z += r.fleeZ * CYCLISTS.fleeSpeed * dt;
  r.angle = Math.atan2(r.fleeZ, r.fleeX);
  r.phase = (r.phase ?? 0) + CYCLISTS.fleeSpeed * dt * 2.2;
  return r.t <= 0;
}

/** A parked kid's wait / a fallen kid getting up; true when they ride on. @param {any} r @param {number} dt */
export function stepStopped(r, dt) {
  r.t -= dt;
  if (r.t > 0) return false;
  r.state = 'ride';
  return true;
}
