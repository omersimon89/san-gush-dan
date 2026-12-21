// @ts-check
/**
 * The highways' rules (pure: no three, no DOM, so the tests can run them): speed-camera checks and fines,
 * when a checkpoint is manned, and whether a car is passing a roadside point. Units: m, s, km/h for limits.
 */
export const ROAD_RULES = {
  camera: { limitKmh: 90, toleranceKmh: 8, reach: 7, cooldown: 12, fineBase: 250, finePerKmh: 6, fineRound: 10 },
  checkpoint: { limitKmh: 40, toleranceKmh: 6, reach: 16, warnAt: 95, on: 75, off: 110, stagger: 47 },
  pump: { range: 4.5, maxSpeed: 1.5, price: 60, repair: 0.25, boost: { seconds: 60, speed: 1.12, accel: 1.15 } },
};

/** m/s → km/h, rounded. */
export const kmh = (ms) => Math.round(Math.abs(ms) * 3.6);

/**
 * Is (x, z) at a roadside point on that road: within `reach` along the road and inside its width (plus a shoulder)?
 * @param {{axis:'x'|'z', c:number, at:number, half:number}} p
 */
export function atRoadPoint(p, x, z, reach, shoulder = 2.5) {
  const along = p.axis === 'z' ? z : x, across = p.axis === 'z' ? x : z;
  return Math.abs(along - p.at) <= reach && Math.abs(across - p.c) <= p.half + shoulder;
}

/** The fine for a speed (km/h) over a limit: a base plus so much per km/h over, rounded. */
export function speedFine(speedKmh, limitKmh, C = ROAD_RULES.camera) {
  const over = Math.max(0, speedKmh - limitKmh);
  return Math.round((C.fineBase + over * C.finePerKmh) / C.fineRound) * C.fineRound;
}

/**
 * One speed camera: call every step with the car's position and speed. Fines once per pass (then waits `cooldown`).
 * @returns {null | {kmh:number, fine:number}}
 */
export function cameraCheck(cam, x, z, speedMs, dt, C = ROAD_RULES.camera) {
  cam.cd = Math.max(0, (cam.cd ?? 0) - dt);
  if (cam.cd > 0 || !atRoadPoint(cam, x, z, C.reach)) return null;
  const v = kmh(speedMs);
  if (v <= C.limitKmh + C.toleranceKmh) return null;
  cam.cd = C.cooldown;
  return { kmh: v, fine: speedFine(v, C.limitKmh, C) };
}

/** Is checkpoint number `i` manned at time `t` (s)? Each runs on / off in turn, staggered so they don't all switch together. */
export function checkpointManned(i, t, C = ROAD_RULES.checkpoint) {
  const period = C.on + C.off, phase = (((t + i * C.stagger) % period) + period) % period;
  return phase < C.on;
}

/**
 * What a car passing a manned checkpoint gets: 'spotted' if it's wanted, 'run' if it's too fast, 'wave' if neither.
 * @param {number} speedMs @param {number} stars
 */
export function checkpointVerdict(speedMs, stars, C = ROAD_RULES.checkpoint) {
  if (stars > 0) return 'spotted';
  return kmh(speedMs) > C.limitKmh + C.toleranceKmh ? 'run' : 'wave';
}
