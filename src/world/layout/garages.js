// @ts-check
/**
 * A garage lot (pure): a concrete pad you drive onto, a back wall with a roof over the work bay, tire stacks.
 * `angle` is the way a car faces when parked in the bay (bought cars wait here). The store spot is the pad's
 * center (data/economy.js STORES.garageRange).
 * @param {any} ctx @param {number} x @param {number} z @param {number} angle bay heading: 0 / π (bay along x) or ±π/2
 */
export function addGarage(ctx, x, z, angle) {
  const { out, solid } = ctx;
  const alongX = Math.abs(Math.cos(angle)) > 0.5;
  const hw = alongX ? 7 : 5, hd = alongX ? 5 : 7;
  out.pads.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, y: 0, surface: 'apron' });
  // Back wall on the side the car's nose points to, so you drive in and stop.
  const fx = Math.round(Math.cos(angle)), fz = Math.round(Math.sin(angle));
  const wx = x + fx * (hw + 0.3), wz = z + fz * (hd + 0.3);
  const wall = alongX ? { minX: wx - 0.3, maxX: wx + 0.3, minZ: z - hd, maxZ: z + hd } : { minX: x - hw, maxX: x + hw, minZ: wz - 0.3, maxZ: wz + 0.3 };
  solid(wall.minX, wall.maxX, wall.minZ, wall.maxZ, 4.2, 'garage');
  // Tire stacks in the corners away from the bay.
  const tires = [];
  for (const s of [-1, 1]) {
    const tx = alongX ? wx - fx * 1.2 : x + s * (hw - 1), tz = alongX ? z + s * (hd - 1) : wz - fz * 1.2;
    tires.push({ x: tx, z: tz });
    solid(tx - 0.45, tx + 0.45, tz - 0.45, tz + 0.45, 1.2, 'tires');
  }
  (out.garages ??= []).push({ x, z, angle, wall, tires, hw, hd });
}
