// @ts-check
/**
 * Car-vs-car collisions: each body is two circles. Overlapping pairs are pushed apart by mass,
 * exchange an impulse along the contact normal, take damage, and emit
 * 'vehicle:hit' { a, b, impact }. Pure: no three.js.
 */

import { LEVELS } from './Colliders.js';

/** @typedef {import('./VehicleBody.js').VehicleBody} VehicleBody */

const RESTITUTION = 0.25;

/** @param {VehicleBody[]} bodies @param {import('../core/EventBus.js').EventBus} [bus] */
export function resolveVehicleContacts(bodies, bus) {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      const reach = (a.spec.length + b.spec.length) / 2 + 0.2;
      if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach) continue;
      if (Math.abs(a.y - b.y) > LEVELS.headroom) continue; // one on a bridge, one under it
      contactPair(a, b, bus);
    }
  }
}

/** @param {VehicleBody} a @param {VehicleBody} b @param {import('../core/EventBus.js').EventBus} [bus] */
export function contactPair(a, b, bus) {
  const ma = a.spec.mass ?? 1300, mb = b.spec.mass ?? 1300;
  let worst = 0;
  for (const ca of a.circles()) {
    for (const cb of b.circles()) {
      const dx = cb.x - ca.x, dz = cb.z - ca.z, d = Math.hypot(dx, dz), min = ca.r + cb.r;
      if (!(d < min)) continue; // also skips NaN
      const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
      const push = min - d, wa = mb / (ma + mb), wb = ma / (ma + mb);
      a.x -= nx * push * wa; a.z -= nz * push * wa;
      b.x += nx * push * wb; b.z += nz * push * wb;
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (vn >= 0) continue; // already separating
      const jImp = (-(1 + RESTITUTION) * vn) / (1 / ma + 1 / mb);
      a.vx -= (jImp / ma) * nx; a.vz -= (jImp / ma) * nz;
      b.vx += (jImp / mb) * nx; b.vz += (jImp / mb) * nz;
      worst = Math.max(worst, -vn);
    }
  }
  if (worst <= 0) return 0;
  // The lighter vehicle feels it more.
  a.applyImpact(worst * Math.sqrt(mb / ma) * 0.8, bus);
  b.applyImpact(worst * Math.sqrt(ma / mb) * 0.8, bus);
  bus?.emit('vehicle:hit', { a, b, impact: worst });
  return worst;
}
