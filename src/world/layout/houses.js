// @ts-check
import { HOUSES, FURNITURE, WALL_ITEMS } from '../../data/houses.js';

/**
 * A safehouse room (pure): partition walls, furniture (each with a collider unless it hangs on a wall) and the
 * perk spots (bed, wardrobe, locker, phone) placed just in front of their furniture.
 * Called by buildInterior for specs with `house`.
 * @param {any} out the interior layout being built @param {Function} solid
 */
export function buildHouse(out, solid) {
  const H = HOUSES[out.spec.house], { rect, h } = out;
  const X = (u) => rect.minX + u, Z = (v) => rect.minZ + v;
  for (const p of H.partitions) solid(X(p.u0), X(p.u1), Z(p.v0), Z(p.v1), h + 2, 'partition');
  out.furniture = [];
  out.perks = [];
  for (const f of H.furniture) {
    const [w, d, fh] = FURNITURE[f.type];
    const a = f.a ?? 0, side = Math.abs(Math.sin(a)) > 0.5;
    const hw = (side ? d : w) / 2, hd = (side ? w : d) / 2;
    const x = X(f.u), z = Z(f.v);
    out.furniture.push({ type: f.type, x, z, a, color: f.color ?? null, w, d, h: fh });
    if (!WALL_ITEMS.has(f.type)) solid(x - hw, x + hw, z - hd, z + hd, fh, 'furniture');
    if (f.perk) {
      // Stand in front of it: "front" is +z turned by a (a = 0 faces south).
      const reach = (side ? hw : hd) + 0.7;
      out.perks.push({ kind: f.perk, x: x + frontX(a) * reach, z: z + frontZ(a) * reach, owner: out.spec.house });
    }
  }
  out.center = { x: out.cx, z: (rect.minZ + rect.maxZ) / 2 };
  out.lights.length = 0;
  for (const [u, v] of [[4, 3], [12, 3], [4, 9], [12, 9]]) out.lights.push({ x: X(u), z: Z(v) });
}

/** The direction a piece of furniture faces (a = 0: +z, π: −z, π/2: −x, −π/2: +x). */
const frontX = (a) => -Math.sin(a);
const frontZ = (a) => Math.cos(a);
