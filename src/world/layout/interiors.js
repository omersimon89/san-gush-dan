// @ts-check
import { INTERIOR, INTERIORS } from '../../data/interiors.js';
import { buildHouse } from './houses.js';
import { decorate } from './interiorDecor.js';

/**
 * Pure layouts of the enterable interiors (no three.js): walls and solids as collider boxes, floors / the upper
 * gallery / escalator steps as pads, plus everything the models and shoppers need (shopfronts, benches,
 * plants, tables, ceiling lights, walking points per floor, staff spots, the entrance and the exit).
 *
 * @typedef {{minX:number, maxX:number, minZ:number, maxZ:number}} Rect
 * @typedef {Rect & {height:number, tag:string, y0?:number}} Solid  y0: where the visible block starts (default 0)
 * @typedef {{x:number, z:number, angle:number, w:number, y0:number, i:number, gate?:boolean}} Shopfront  angle faces out of the shop; gate: the terminal's boarding gate
 * @typedef {{x:number, z:number, angle?:number}} Spot
 * @typedef {ReturnType<typeof buildInterior>} InteriorLayout
 */

/** Every interior, placed side by side off the map. */
export function buildInteriors() {
  let z = INTERIOR.origin.z;
  return INTERIORS.map((spec) => {
    const L = buildInterior(spec, INTERIOR.origin.x, z);
    z += spec.d + INTERIOR.gap;
    return L;
  });
}

/** @param {import('../../data/interiors.js').InteriorSpec} spec @param {number} ox @param {number} oz */
export function buildInterior(spec, ox, oz) {
  const C = INTERIOR;
  const rect = { minX: ox, maxX: ox + spec.w, minZ: oz, maxZ: oz + spec.d };
  const cx = (rect.minX + rect.maxX) / 2, H = spec.h;
  /** @type {Solid[]} */ const solids = [];
  /** @type {{minX:number, maxX:number, minZ:number, maxZ:number, y:number, surface:string}[]} */ const pads = [];
  /** @type {Shopfront[]} */ const shops = [];
  const out = {
    key: spec.key, spec, rect, h: H, cx,
    solids, pads, shops,
    /** @type {(Rect & {y:number})[]} escalator steps (also pads) */ steps: [],
    /** @type {Spot[]} */ benches: [], /** @type {Spot[]} */ plants: [], /** @type {Spot[]} */ tables: [], /** @type {Spot[]} */ chairs: [],
    /** @type {Spot[]} */ lights: [], /** @type {Spot[]} */ staff: [],
    /** walking points per floor (0 = ground, 1 = gallery) */ walk: /** @type {Spot[][]} */ ([[], []]),
    gallery: spec.gallery ? { y: C.galleryY, maxZ: rect.minZ + C.galleryDepth } : null,
    /** Fountain / food court / kiosks / café, for the models. @type {Spot | null} */ center: null,
    inside: { x: cx, z: rect.maxZ - (spec.style === 'cafe' ? 1.7 : 3), angle: -Math.PI / 2 },
    exit: { x: cx, z: rect.maxZ - 0.8 },
    door: spec.door,
  };
  const solid = (minX, maxX, minZ, maxZ, height, tag, y0 = 0) => solids.push({ minX, maxX, minZ, maxZ, height, tag, y0 });

  // Shell: four walls (taller than the ceiling, so the camera never looks out) and the floor.
  const T = 1, WH = H + 2;
  solid(rect.minX - T, rect.maxX + T, rect.minZ - T, rect.minZ, WH, 'wall');
  solid(rect.minX - T, rect.maxX + T, rect.maxZ, rect.maxZ + T, WH, 'wall');
  solid(rect.minX - T, rect.minX, rect.minZ, rect.maxZ, WH, 'wall');
  solid(rect.maxX, rect.maxX + T, rect.minZ, rect.maxZ, WH, 'wall');
  pads.push({ ...rect, y: 0, surface: 'plaza' });
  for (let x = rect.minX + 6; x < rect.maxX - 3; x += 9) for (let z = rect.minZ + 5; z < rect.maxZ - 2; z += 9) out.lights.push({ x, z });

  if (spec.house) buildHouse(out, solid);
  else if (spec.style === 'cafe') buildCafe(out, solid);
  else buildMall(out, solid);
  decorate(out, solid); // displays, counters, carts, banners, browse spots (and the terminal's extras)

  // Walking points: a grid over the open floor, minus anything inside (or right next to) a solid.
  const clear = (x, z, y, m) => !solids.some((s) => s.height > y + 0.1 && (s.y0 ?? 0) <= y + 0.1
    && x > s.minX - m && x < s.maxX + m && z > s.minZ - m && z < s.maxZ + m);
  const g0 = out.gallery ? out.gallery.maxZ + C.escalator.len + 1 : rect.minZ + 2;
  const cafe = spec.style === 'cafe', step = cafe ? 1.5 : 5, margin = cafe ? 0.5 : 1;
  for (let x = rect.minX + 1.5; x < rect.maxX - 1; x += step) {
    for (let z = g0 + (cafe ? 1.5 : 1); z < rect.maxZ - 1; z += step) if (clear(x, z, 0, margin)) out.walk[0].push({ x, z });
  }
  if (out.gallery) {
    const zw = rect.minZ + C.upperShopDepth + (C.galleryDepth - C.upperShopDepth) / 2;
    for (let x = rect.minX + 3; x < rect.maxX - 2.5; x += 5) out.walk[1].push({ x, z: zw });
  }
  return out;
}

/** A mall: shops along both side walls, an upper gallery with escalators, and a centerpiece. */
function buildMall(out, solid) {
  const C = INTERIOR, { rect, cx, h: H, spec } = out;
  const SD = C.shopDepth, gal = out.gallery;
  let shopI = 0;
  // No gallery: a row of shops along the north wall instead.
  if (!gal) {
    const nn = Math.floor((rect.maxX - rect.minX - 2 * SD) / C.shopWidth), nw = (rect.maxX - rect.minX - 2 * SD) / nn;
    for (let k = 0; k < nn; k++) {
      const xa = rect.minX + SD + k * nw + 0.15, xb = xa + nw - 0.3, gate = spec.gate?.shop === k;
      // The terminal's boarding gate takes one slot: an open doorway in the north wall instead of a shop.
      if (!gate) solid(xa, xb, rect.minZ, rect.minZ + SD, H, 'shop');
      out.shops.push({ x: (xa + xb) / 2, z: rect.minZ + (gate ? 0.6 : SD), angle: Math.PI / 2, w: xb - xa, y0: 0, i: shopI++, gate });
    }
  }
  // Side shops, from behind the gallery (or the north wall) to short of the entrance.
  const z0 = gal ? gal.maxZ : rect.minZ + 0.5, z1 = rect.maxZ - C.entranceClear;
  const n = Math.max(1, Math.floor((z1 - z0) / C.shopWidth)), uw = (z1 - z0) / n;
  for (const side of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const za = z0 + k * uw + 0.15, zb = za + uw - 0.3;
      const x0 = side < 0 ? rect.minX : rect.maxX - SD, x1 = x0 + SD;
      solid(x0, x1, za, zb, H, 'shop');
      out.shops.push({ x: side < 0 ? x1 : x0, z: (za + zb) / 2, angle: side < 0 ? 0 : Math.PI, w: zb - za, y0: 0, i: shopI++ });
    }
  }
  if (gal) {
    // The gallery: a solid block under a walkable top, shops upstairs along the north wall, a glass railing.
    solid(rect.minX, rect.maxX, rect.minZ, gal.maxZ, gal.y, 'gallery');
    out.pads.push({ minX: rect.minX, maxX: rect.maxX, minZ: rect.minZ, maxZ: gal.maxZ, y: gal.y, surface: 'plaza' });
    const uz = rect.minZ + C.upperShopDepth, un = Math.floor((rect.maxX - rect.minX - 2) / C.shopWidth);
    const uw2 = (rect.maxX - rect.minX - 2) / un;
    for (let k = 0; k < un; k++) {
      const xa = rect.minX + 1 + k * uw2 + 0.15, xb = xa + uw2 - 0.3;
      solid(xa, xb, rect.minZ, uz, H, 'shop', gal.y);
      out.shops.push({ x: (xa + xb) / 2, z: uz, angle: Math.PI / 2, w: xb - xa, y0: gal.y, i: shopI++ });
    }
    // Escalators up to the gallery; the railing has a gap where each one arrives.
    const E = C.escalator, xs = [cx - spec.w * 0.22, cx + spec.w * 0.22];
    for (const ex of xs) {
      const len = E.len / E.steps;
      for (let k = 0; k < E.steps; k++) {
        const s = { minX: ex - E.w / 2, maxX: ex + E.w / 2, minZ: gal.maxZ + k * len, maxZ: gal.maxZ + (k + 1) * len, y: (gal.y * (E.steps - k)) / E.steps };
        out.steps.push(s);
        out.pads.push({ ...s, surface: 'plaza' });
      }
      for (const sx of [ex - E.w / 2 - E.side, ex + E.w / 2]) solid(sx, sx + E.side, gal.maxZ, gal.maxZ + E.len, gal.y + C.railH, 'escalatorSide', 0);
    }
    const gaps = xs.map((ex) => [ex - E.w / 2 - E.side, ex + E.w / 2 + E.side]).sort((a, b) => a[0] - b[0]);
    let x = rect.minX;
    for (const [a, b] of gaps) { solid(x, a, gal.maxZ - 0.2, gal.maxZ, gal.y + C.railH, 'rail', gal.y); x = b; }
    solid(x, rect.maxX, gal.maxZ - 0.2, gal.maxZ, gal.y + C.railH, 'rail', gal.y);
    // Ground-floor shopfronts on the gallery's face, between the escalators and the side shops.
    for (const [xa, xb] of [[rect.minX + SD + 1, gaps[0][0] - 1], [gaps[0][1] + 1, gaps[1][0] - 1], [gaps[1][1] + 1, rect.maxX - SD - 1]]) {
      if (xb - xa > 4) out.shops.push({ x: (xa + xb) / 2, z: gal.maxZ, angle: Math.PI / 2, w: xb - xa, y0: 0, i: shopI++ });
    }
  }
  // Centerpiece in the open atrium.
  const top = gal ? gal.maxZ + C.escalator.len + 2 : rect.minZ + 3;
  const zc = (top + rect.maxZ - C.entranceClear / 2) / 2;
  out.center = { x: cx, z: zc };
  if (spec.centerpiece === 'fountain') {
    solid(cx - 2.6, cx + 2.6, zc - 2.6, zc + 2.6, 0.9, 'fountain');
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, bx = cx + Math.cos(a) * 5.2, bz = zc + Math.sin(a) * 5.2;
      bench(out, solid, bx, bz, a + Math.PI);
    }
  } else if (spec.centerpiece === 'foodCourt') {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const tx = cx + i * 5, tz = zc + j * 3.6;
      out.tables.push({ x: tx, z: tz });
      solid(tx - 0.5, tx + 0.5, tz - 0.5, tz + 0.5, 0.78, 'table');
      out.chairs.push({ x: tx - 1, z: tz, angle: 0 }, { x: tx + 1, z: tz, angle: Math.PI });
    }
  } else if (spec.centerpiece === 'terminal') {
    buildTerminalHall(out, solid, zc);
  } else {
    for (const k of [-1, 0, 1]) { const kx = cx + k * 9; solid(kx - 1.4, kx + 1.4, zc - 0.9, zc + 0.9, 1.1, 'kiosk'); }
    for (const k of [-1, 1]) bench(out, solid, cx + k * 4.5, zc + 4, -Math.PI / 2);
  }
  for (const [px, pz] of [[rect.minX + SD + 2, top], [rect.maxX - SD - 2, top], [rect.minX + SD + 2, rect.maxZ - 3], [rect.maxX - SD - 2, rect.maxZ - 3]]) {
    out.plants.push({ x: px, z: pz });
    solid(px - 0.6, px + 0.6, pz - 0.6, pz + 0.6, 1.0, 'planter');
  }
  // Information desk by the entrance, with someone behind it.
  const dx = cx + 7, dz = rect.maxZ - 4.5;
  solid(dx - 1.3, dx + 1.3, dz - 0.5, dz + 0.5, 1.1, 'desk');
  out.staff.push({ x: dx, z: dz - 1.1, angle: Math.PI / 2 });
}

/** @param {any} out @param {Function} solid */
function bench(out, solid, x, z, angle) {
  out.benches.push({ x, z, angle });
  const along = Math.abs(Math.sin(angle)) > 0.5; // facing ±z: the bench runs along x
  const hw = along ? 0.95 : 0.3, hd = along ? 0.3 : 0.95;
  solid(x - hw, x + hw, z - hd, z + hd, 0.5, 'bench');
}

/** The café: a counter with shelves behind it, a barista, tables with white plastic chairs, a menu board. */
function buildCafe(out, solid) {
  const { rect, cx } = out;
  solid(rect.minX + 0.5, rect.maxX - 0.5, rect.minZ, rect.minZ + 0.6, 2.4, 'shelf');
  solid(rect.minX + 3, rect.maxX - 3, rect.minZ + 1.8, rect.minZ + 2.6, 1.05, 'counter');
  out.staff.push({ x: cx, z: rect.minZ + 1.2, angle: Math.PI / 2 });
  out.shops.push({ x: cx, z: rect.minZ + 0.61, angle: Math.PI / 2, w: 5, y0: 2.5, i: 0 });
  for (const tz of [rect.minZ + 4.6, rect.minZ + 7.4]) {
    for (let k = 0; k < 3; k++) {
      const tx = rect.minX + 3 + k * 4;
      out.tables.push({ x: tx, z: tz });
      solid(tx - 0.45, tx + 0.45, tz - 0.45, tz + 0.45, 0.75, 'table');
      out.chairs.push({ x: tx - 0.95, z: tz, angle: 0 }, { x: tx + 0.95, z: tz, angle: Math.PI });
    }
  }
  out.center = { x: cx, z: rect.minZ + 6.5 };
  out.plants.push({ x: rect.maxX - 1, z: rect.maxZ - 1.2 }, { x: rect.minX + 1, z: rect.maxZ - 1.2 });
}

/**
 * The terminal hall: a row of check-in counters (with agents), two security gates, a baggage carousel and rows
 * of waiting seats. @param {any} out @param {Function} solid @param {number} zc
 */
function buildTerminalHall(out, solid, zc) {
  const { cx, rect } = out;
  const zDesk = zc - 5;
  for (let k = -3; k <= 3; k++) {
    if (k === 0) continue; // the queue goes through the middle
    const x = cx + k * 4.2;
    solid(x - 1.5, x + 1.5, zDesk - 0.45, zDesk + 0.45, 1.1, 'checkin');
    solid(x + 1.5, x + 1.9, zDesk - 0.5, zDesk + 0.5, 0.45, 'belt');
    out.staff.push({ x, z: zDesk - 1.0, angle: Math.PI / 2 });
  }
  // Security: two walk-through gates with an X-ray belt beside each.
  for (const s of [-1, 1]) {
    const x = cx + s * 3.2, z = zc + 2.5;
    solid(x - 0.75, x - 0.55, z - 0.4, z + 0.4, 2.3, 'scanner');
    solid(x + 0.55, x + 0.75, z - 0.4, z + 0.4, 2.3, 'scanner');
    solid(x + s * 1.6 - 0.45, x + s * 1.6 + 0.45, z - 1.6, z + 1.6, 0.9, 'xray');
  }
  // Baggage carousel on the east side, seats on the west.
  const bx = rect.maxX - 14;
  solid(bx - 4.5, bx + 4.5, zc - 1.2, zc + 1.2, 0.7, 'carousel');
  for (let r = 0; r < 3; r++) for (const dx of [0, 4.5]) bench(out, solid, rect.minX + 11 + dx, zc - 2 + r * 2.4, -Math.PI / 2);
}

/** Which interior (if any) contains this point. @param {InteriorLayout[]} list */
export function interiorAt(list, x, z) {
  return list.find((L) => x >= L.rect.minX && x <= L.rect.maxX && z >= L.rect.minZ && z <= L.rect.maxZ) ?? null;
}
