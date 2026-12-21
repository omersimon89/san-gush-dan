// @ts-check
import { INTERIOR, DECOR } from '../../data/interiors.js';

/**
 * Making the malls feel lived-in (pure data, called by buildInterior before the walking grid, so walkers avoid it all):
 * window displays in front of every shop (clothes racks, mannequins, sale bins, "1+1" boards), browse spots where
 * shoppers stop and look, carts in the atrium (each a counter you can buy at), hanging sale banners, light strips over
 * the shopfronts; in the terminal also check-in queue lines, flight boards, the baggage belt's loop and a boarding gate.
 *
 * @typedef {{x:number, z:number, angle:number, y:number, kind:string, i:number}} Decor
 * @typedef {{x:number, z:number, angle:number, kind:string, staff:{x:number, z:number, angle:number}}} Counter
 */

/** A small deterministic hash (shop index → which display), so the same mall always looks the same. */
const pickOf = (list, i, salt = 0) => list[Math.abs((i * 7919 + salt * 104729) % list.length)];

/** @param {any} out the interior layout being built @param {Function} solid */
export function decorate(out, solid) {
  const { spec, rect } = out;
  out.decor = /** @type {Decor[]} */ ([]);
  out.browse = /** @type {{x:number, z:number, angle:number}[][]} */ ([[], []]);
  out.counters = /** @type {Counter[]} */ ([]);
  out.banners = /** @type {{x:number, z:number, y:number, angle:number, i:number}[]} */ ([]);
  if (spec.house || spec.style === 'cafe') return;
  const D = DECOR, kinds = D.displays[spec.style] ?? D.displays.default;
  // Window displays and browse spots in front of every shop (not the ones with a counter: they get the counter).
  for (const sh of out.shops) {
    if (sh.gate) continue;
    const fx = Math.cos(sh.angle), fz = Math.sin(sh.angle), sx = -fz, sz = fx, level = sh.y0 > 0 ? 1 : 0;
    const store = spec.stores?.some((s) => s.shop === sh.i);
    const n = sh.w > 6 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const off = n === 1 ? -sh.w * 0.22 : (k === 0 ? -1 : 1) * sh.w * 0.3;
      const kind = store && k === 0 ? 'counter' : pickOf(kinds, sh.i, k);
      const x = sh.x + fx * D.out + sx * off, z = sh.z + fz * D.out + sz * off;
      out.decor.push({ x, z, angle: sh.angle, y: sh.y0, kind, i: sh.i * 3 + k });
      const r = D.size[kind] ?? 0.4;
      solid(x - r, x + r, z - r, z + r, sh.y0 + 1.6, 'decor', sh.y0);
    }
    out.browse[level].push({ x: sh.x + fx * D.browse + sx * sh.w * 0.12, z: sh.z + fz * D.browse + sz * sh.w * 0.12, angle: sh.angle + Math.PI });
    out.banners.push({ x: sh.x + fx * 0.05, z: sh.z + fz * 0.05, y: sh.y0 + INTERIOR.shopFrontH + 0.25, angle: sh.angle, i: sh.i });
  }
  // Carts in the open floor (a counter each), clear of the entrance and the centerpiece.
  const carts = D.carts[spec.style] ?? [];
  const cz = out.center ? out.center.z : (rect.minZ + rect.maxZ) / 2;
  const free = (x, z) => z < rect.maxZ - INTERIOR.entranceClear - 1 && z > rect.minZ + 3
    && !out.solids.some((s) => (s.y0 ?? 0) < 0.5 && x > s.minX - 1.6 && x < s.maxX + 1.6 && z > s.minZ - 1.6 && z < s.maxZ + 1.6);
  carts.forEach((kind, k) => {
    // Try spots around the centerpiece (ahead of it, then to the sides, then behind) until one is clear.
    const x0 = out.cx + (k - (carts.length - 1) / 2) * D.cartGap;
    let spot = null;
    for (const dz of [D.cartAhead, D.cartAhead - 3, D.cartAhead + 3, -D.cartAhead]) for (const dx of [0, -5, 5, -10, 10]) if (!spot && free(x0 + dx, cz + dz)) spot = { x: x0 + dx, z: cz + dz };
    if (!spot) return;
    const { x, z } = spot;
    solid(x - 1.1, x + 1.1, z - 0.6, z + 0.6, 1.1, 'cart');
    out.decor.push({ x, z, angle: Math.PI / 2, y: 0, kind: 'cart', i: 100 + k });
    out.counters.push({ x, z: z + 0.6, angle: Math.PI / 2, kind, staff: { x, z: z - 1.2, angle: Math.PI / 2 } });
    out.staff.push({ x, z: z - 1.2, angle: Math.PI / 2 });
  });
  // The kiosk centerpiece's three booths become counters too.
  if (spec.centerpiece === 'kiosks' && out.center) {
    (D.kioskKinds[spec.style] ?? D.kioskKinds.default).forEach((kind, k) => {
      const kx = out.cx + (k - 1) * 9;
      out.counters.push({ x: kx, z: out.center.z + 0.9, angle: Math.PI / 2, kind, staff: { x: kx, z: out.center.z - 1.6, angle: Math.PI / 2 } });
      out.staff.push({ x: kx, z: out.center.z - 1.6, angle: Math.PI / 2 });
    });
  }
  if (spec.centerpiece === 'terminal') terminalDecor(out, solid);
}

/** Terminal 3: queue lines at check-in, flight boards, the baggage belt's loop, and the boarding gate. */
function terminalDecor(out, solid) {
  const { rect, cx, center } = out, zDesk = center.z - 5;
  // Stanchions: two snaking rows in front of the check-in desks (the queue goes through the middle).
  out.stanchions = [];
  for (const row of [2.2, 3.8]) for (let x = cx - 12; x <= cx + 12; x += 2) if (Math.abs(x - cx) > 2) out.stanchions.push({ x, z: zDesk + row });
  for (const r of [2.2, 3.8]) for (const s of [-1, 1]) solid(Math.min(cx + s * 2.2, cx + s * 12), Math.max(cx + s * 2.2, cx + s * 12), zDesk + r - 0.05, zDesk + r + 0.05, 0.95, 'rope');
  out.boards = [{ x: cx + 18, z: rect.minZ + INTERIOR.shopDepth + 0.1, y: 7.4, angle: Math.PI / 2, w: 16, kind: 'departures' }, { x: rect.maxX - 14, z: center.z - 2.4, y: 3.4, angle: Math.PI / 2, w: 7, kind: 'arrivals' }];
  out.carousel = { x: rect.maxX - 14, z: center.z, hw: 3.4, hd: 0.85, y: 0.72 };
  const gate = out.shops.find((s) => s.gate);
  if (gate) {
    out.gateInside = { x: gate.x, z: gate.z + 2.2, angle: Math.PI / 2 };
    out.gateExit = { x: gate.x, z: gate.z + 0.8 };
    // Rows of gate seats facing the gate.
    for (const dz of [8, 10]) for (const dx of [-7, -4.6, 4.6, 7]) { const x = gate.x + dx, z = gate.z + dz; solid(x - 0.95, x + 0.95, z - 0.3, z + 0.3, 0.5, 'bench'); out.benches.push({ x, z, angle: -Math.PI / 2 }); }
  }
}
