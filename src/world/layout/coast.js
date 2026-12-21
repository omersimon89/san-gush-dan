// @ts-check
import { addRoad, addSea, clearArea } from './regionKit.js';

/**
 * Tel Aviv's coast (pure data): the coastal road (Highway 2, north to Haifa), the hotel row,
 * the promenade, the beach and the Mediterranean — plus Dizengoff Center, two wings and a bridge over Dizengoff.
 */
const COAST = {
  roadX: -142, roadW: 14,
  strip: [-135, -130],          // sidewalk between the coastal road and the city
  hotels: [-178, -149],         // hotel row pad (x)
  promenade: [-190, -178],
  beach: [-250, -190],
  seaX: -250,
  tlv: [-130, 250],             // z range of the Tel Aviv waterfront
  hotelFloors: [10, 17],
};
export const DIZ_CENTER = {
  wings: [{ minX: -44, maxX: -12, minZ: -127, maxZ: -102 }, { minX: 12, maxX: 44, minZ: -127, maxZ: -102 }],
  podium: 13, upper: 9,
  bridge: { minX: -12, maxX: 12, minZ: -119, maxZ: -110, y0: 7, y1: 10.5 },
  ramp: { x: -16, z: -124, r: 5.5, h: 12 },
};

/** Roads first (so the generic street furniture sees them). @param {any} ctx */
export function coastRoads(ctx) {
  addRoad(ctx, { key: 'highway2', x: COAST.roadX, min: -850, max: 250, width: COAST.roadW, lane: 3.5, highway: true, dashes: [0] }, 'z');
}

/** @param {any} ctx */
export function buildCoast(ctx) {
  const { out, L, R, RI, solid } = ctx, C = COAST, [z0, z1] = C.tlv;
  const pad = (minX, maxX, minZ, maxZ, y, surface) => out.pads.push({ minX, maxX, minZ, maxZ, y, surface });

  // Sidewalk strip between the coastal road and the city, split where the east–west streets reach the coast.
  const ew = out.roads.filter((r) => r.axis === 'x' && r.min <= C.roadX + 1 && r.c > z0 && r.c < z1).map((r) => [r.c - r.width / 2, r.c + r.width / 2]).sort((a, b) => a[0] - b[0]);
  let a = z0;
  for (const [c0, c1] of [...ew, [z1, z1]]) { if (c0 - a > 1) { pad(C.strip[0], C.strip[1], a, c0, L.curbH, 'sidewalk'); out.curbs.push({ x1: C.strip[0], z1: a, x2: C.strip[0], z2: c0, red: L.redCurb }); } a = c1; }

  // Hotel row: tall slabs facing the sea, a promenade, then sand.
  pad(C.hotels[0], C.hotels[1], z0, z1, L.curbH, 'sidewalk');
  out.curbs.push({ x1: C.hotels[1], z1: z0, x2: C.hotels[1], z2: z1, red: 0 });
  pad(C.promenade[0], C.promenade[1], z0, z1, L.curbH, 'plaza');
  pad(C.beach[0], C.beach[1], -640, 1250, 0, 'sand');
  const names = ['hotelSea', 'hotelBeach', 'hotelBlue', 'hotelPalm', 'hotelSun', 'hotelWave'];
  let z = z0 + 4, k = 0;
  while (z < z1 - 20) {
    const w = R(18, 26), floors = RI(C.hotelFloors[0], C.hotelFloors[1]);
    const b = { minX: C.hotels[0] + 2, maxX: C.hotels[1] - 4, minZ: z, maxZ: z + w };
    const h = floors * L.floorH;
    out.buildings.push({ ...b, h, floors, color: RI(0, L.buildingColors - 1), facing: '-x', balconies: false, roof: [{ type: 'ac', x: b.minX + 4, y: h, z: b.minZ + 4 }, { type: 'ac', x: b.maxX - 4, y: h, z: b.maxZ - 4 }] });
    solid(b.minX, b.maxX, b.minZ, b.maxZ, h, 'building');
    out.hotelSigns.push({ x: b.minX - 0.2, y: h - 3, z: (b.minZ + b.maxZ) / 2, name: names[k++ % names.length] });
    z += w + R(7, 11);
  }
  out.areas.push({ key: 'hotelRow', minX: C.hotels[0], maxX: C.hotels[1], minZ: z0, maxZ: z1 });
  out.areas.push({ key: 'promenade', minX: C.promenade[0], maxX: C.promenade[1], minZ: z0, maxZ: z1 });
  out.areas.push({ key: 'tlvBeach', minX: C.beach[0], maxX: C.beach[1], minZ: z0, maxZ: z1 });

  // Promenade palms and lamps; beach umbrellas with white plastic chairs, lifeguard towers.
  for (let t = z0 + 8; t < z1 - 4; t += 16) {
    out.props.palms.push({ x: C.promenade[0] + 1.5, z: t, s: R(0.95, 1.2) });
    solid(C.promenade[0] + 1.2, C.promenade[0] + 1.8, t - 0.3, t + 0.3, 7, 'palm');
    out.props.lamps.push({ x: C.promenade[1] - 1, z: t + 8, angle: Math.PI });
    solid(C.promenade[1] - 1.14, C.promenade[1] - 0.86, t + 7.86, t + 8.14, 6, 'lamp');
  }
  for (let t = z0 + 10; t < z1 - 6; t += R(9, 15)) {
    const x = R(C.beach[0] + 12, C.beach[1] - 8);
    out.props.umbrellas.push({ x, z: t });
    out.props.chairs.push({ x: x - 0.9, z: t + 0.4, angle: Math.PI }, { x: x + 0.9, z: t - 0.4, angle: Math.PI });
    out.beachgoers.push({ x: x - 0.9, z: t + 0.4, angle: Math.PI }, ...(ctx.rng() < 0.5 ? [{ x: x + 0.9, z: t - 0.4, angle: Math.PI }] : []));
  }
  for (const t of [-60, 60, 180]) {
    const x = C.beach[0] + 22;
    out.lifeguards.push({ x, z: t });
    solid(x - 1.4, x + 1.4, t - 1.4, t + 1.4, 4.5, 'lifeguard');
  }

  // The Mediterranean (and Haifa Bay up north).
  addSea(ctx, { key: 'med', minX: L.bounds.minX, maxX: C.seaX, minZ: L.bounds.minZ, maxZ: L.bounds.maxZ }, { minX: -1400, maxX: C.seaX, minZ: -1500, maxZ: 1500 });
  addSea(ctx, { key: 'haifaBay', minX: C.seaX, maxX: -150, minZ: L.bounds.minZ, maxZ: -905 }, { minX: C.seaX, maxX: -150, minZ: -1500, maxZ: -905 });
}

/** Dizengoff Center: replaces whatever stood there with two wings, a bridge over the street and a car ramp. @param {any} ctx */
export function buildDizengoffCenter(ctx) {
  const { out, solid } = ctx, D = DIZ_CENTER, r = D.ramp;
  // Clear everything first: the ramp's area overlaps the west wing, and clearing it later removed the wing's collider.
  for (const w of D.wings) clearArea(out, { minX: w.minX - 1, maxX: w.maxX + 1, minZ: w.minZ - 1, maxZ: w.maxZ + 1 });
  clearArea(out, { minX: r.x - r.r, maxX: r.x + r.r, minZ: r.z - r.r, maxZ: r.z + r.r });
  for (const w of D.wings) solid(w.minX, w.maxX, w.minZ, w.maxZ, D.podium + D.upper, 'building');
  solid(r.x - r.r * 0.8, r.x + r.r * 0.8, r.z - r.r * 0.8, r.z + r.r * 0.8, r.h, 'ramp');
  out.dizCenter = D;
  out.areas.unshift({ key: 'dizengoffCenter', minX: -46, maxX: 46, minZ: -129, maxZ: -100 });
}
