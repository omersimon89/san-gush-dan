// @ts-check
import { REGIONS } from '../world/regions.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * Debug-overlay keys (only while ` is on): T / Shift+T jump to the next / previous region (with your vehicle),
 * G gives every weapon with full ammo. (Y, the next world event, lives in WorldEvents.)
 * @param {any} g the Game
 */
export function debugKeys(g) {
  const I = g.input;
  if (I.wasPressed('debugTeleport')) {
    const dir = I.isDown('sprint') ? -1 : 1;
    g.debugRegion = ((g.debugRegion ?? -1) + dir + REGIONS.length) % REGIONS.length;
    teleport(g, REGIONS[g.debugRegion]);
  }
  if (I.wasPressed('debugGive')) {
    g.weapons.arsenal.giveAll();
    g.crew.chairs = g.crew.maxChairs;
    g.hud.toast(HE.toasts2.allWeapons, 2500);
  }
}

/** Put the active player (and whatever they ride) at a region's spot, facing its way. */
export function teleport(g, region) {
  const p = g.crew.active, t = region.tp, v = p.vehicle;
  const b = v ? v.body : p.body;
  b.x = t.x; b.z = t.z; b.angle = t.angle;
  b.y = g.colliders.groundHeight(t.x, t.z) + 0.3;
  if ('vx' in b) { b.vx = 0; b.vz = 0; }
  if ('vy' in b) b.vy = 0;
  if (v) { p.body.x = b.x; p.body.z = b.z; p.body.y = b.y; }
  b._good = null;
  g.cameraRig.yaw = t.angle;
  g.cameraRig.tx = t.x; g.cameraRig.tz = t.z; g.cameraRig.ty = b.y;
  g.focus.x = t.x; g.focus.z = t.z;
  g.hud.toast(fill(HE.toasts2.teleport, { region: HE.regions[region.key] }), 2500);
}
