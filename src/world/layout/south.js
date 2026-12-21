// @ts-check
import { addRoad, addSidewalks, addSea, clearArea, cutPads, roadRect } from './regionKit.js';

/**
 * The south (pure data): Route 90 along the Dead Sea and down the Arava — with sinkholes that open
 * right in front of you — the mud spa hotel, and Eilat: boardwalk, kiosks, the No-VAT Mall, the Taba crossing.
 */
export const SOUTH = {
  route90X: 540,
  sudden: [330, 470, 615, 770, 925],          // z of sinkholes that open as you drive up to them
  spa: { plaza: { minX: 494, maxX: 530, minZ: 180, maxZ: 230 }, hotel: { minX: 498, maxX: 522, minZ: 184, maxZ: 204 }, pool: { minX: 500, maxX: 526, minZ: 210, maxZ: 225 } },
  eilat: {
    blvdZ: 1080, minX: 400, maxX: 676,
    mall: { minX: 425, maxX: 505, minZ: 1098, maxZ: 1140 }, plaza: { minX: 404, maxX: 676, minZ: 1089.5, maxZ: 1150 },
    boardwalk: { minX: 400, maxX: 690, minZ: 1150, maxZ: 1165 }, beach: { minX: 380, maxX: 700, minZ: 1165, maxZ: 1185 },
    hotels: { minX: 548, maxX: 670, minZ: 1028, maxZ: 1066 },
    taba: { x: 676, gateZ: [1074, 1086], fenceZ: [1000, 1185] },
  },
};

/** @param {any} ctx */
export function southRoads(ctx) {
  addRoad(ctx, { key: 'route90', x: SOUTH.route90X, min: -120, max: SOUTH.eilat.blvdZ, width: 12, highway: true }, 'z');
  const E = SOUTH.eilat;
  addRoad(ctx, { key: 'eilatBlvd', z: E.blvdZ, min: E.minX, max: E.maxX, noClose: true }, 'x');
}

/** @param {any} ctx */
export function buildSouth(ctx) {
  const { out, L, R, RI, rng, solid } = ctx, S = SOUTH, E = S.eilat;
  const road = (key) => out.roads.find((r) => r.key === key);
  const r90 = roadRect(road('route90'));
  // Route 90 cuts through the desert built earlier: no salt crust, rocks or sinkholes on the asphalt.
  cutPads(out, r90, ['sand', 'salt']);
  clearArea(out, { minX: r90.minX - 4, maxX: r90.maxX + 4, minZ: r90.minZ, maxZ: r90.maxZ });
  out.dunes = [];

  // The mud spa: a hotel, a terrace and a pool of very expensive mud.
  const sp = S.spa;
  clearArea(out, { minX: sp.plaza.minX - 3, maxX: sp.plaza.maxX + 3, minZ: sp.plaza.minZ - 3, maxZ: sp.plaza.maxZ + 3 });
  cutPads(out, sp.plaza, ['sand', 'salt']);
  out.pads.push({ ...sp.plaza, y: L.curbH, surface: 'plaza' });
  cutPads(out, sp.pool, ['plaza']);
  const h = 7 * L.floorH;
  out.buildings.push({ ...sp.hotel, h, floors: 7, color: 2, facing: '+x', balconies: false, roof: [{ type: 'solar', x: sp.hotel.minX + 5, y: h, z: sp.hotel.minZ + 5 }] });
  solid(sp.hotel.minX, sp.hotel.maxX, sp.hotel.minZ, sp.hotel.maxZ, h, 'building');
  addSea(ctx, { key: 'mud', ...sp.pool }, { ...sp.pool }, { bedY: -0.6, level: 0.05, look: 'mud', bed: 'mud' });
  out.spa = sp;
  out.areas.unshift({ key: 'spaHotel', ...sp.plaza });

  // Sinkholes waiting under Route 90, each with a (useless) warning sign before it.
  for (const z of S.sudden) {
    out.suddenSinkholes.push({ x: S.route90X + R(-2.5, 2.5), z, r: R(3.2, 4.4) });
    out.props.warnSigns.push({ x: r90.maxX + 2, z: z - 40, angle: rng() * 0.6 });
  }
  // The Arava: rocks and acacias along the road.
  for (let k = 0; k < 60; k++) {
    const x = R(340, 690), z = R(260, 990);
    if (Math.abs(x - S.route90X) < 14) continue;
    if (rng() < 0.6) { const s = R(0.8, 2.4); out.props.rocks.push({ x, z, s, angle: rng() * 6 }); solid(x - s * 0.75, x + s * 0.75, z - s * 0.75, z + s * 0.75, s * 1.2, 'rock'); }
    else { out.props.acacias.push({ x, z, s: R(0.9, 1.3), angle: rng() * 6 }); solid(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 4, 'tree'); }
  }

  // Eilat.
  const blvd = road('eilatBlvd');
  addSidewalks(ctx, blvd);
  out.pads.push({ ...E.plaza, y: L.curbH, surface: 'plaza' }, { ...E.boardwalk, y: L.curbH, surface: 'plaza' }, { ...E.beach, y: 0, surface: 'sand' });
  out.pads.push({ ...E.hotels, maxZ: 1070.5, y: L.curbH, surface: 'sidewalk' });
  addSea(ctx, { key: 'redSea', minX: E.beach.minX, maxX: E.beach.maxX, minZ: E.beach.maxZ, maxZ: L.bounds.maxZ }, { minX: E.beach.minX, maxX: 1400, minZ: E.beach.maxZ, maxZ: 1500 });
  const m = E.mall;
  out.eilatMall = { ...m, h: 15 };
  solid(m.minX, m.maxX, m.minZ, m.maxZ, 15, 'building');
  for (let x = E.boardwalk.minX + 16; x < E.boardwalk.maxX - 20; x += 34) {
    out.kiosks.push({ x, z: E.boardwalk.minZ + 4, angle: Math.PI / 2, y: L.curbH });
    solid(x - 1.7, x + 1.7, E.boardwalk.minZ + 2.3, E.boardwalk.minZ + 5.7, 3.2, 'kiosk');
    out.props.palms.push({ x: x + 12, z: E.boardwalk.maxZ - 2, s: 1.15 });
    solid(x + 11.7, x + 12.3, E.boardwalk.maxZ - 2.3, E.boardwalk.maxZ - 1.7, 7, 'palm');
  }
  for (let x = E.beach.minX + 30; x < E.beach.maxX - 30; x += R(14, 22)) {
    const z = R(E.beach.minZ + 4, E.beach.maxZ - 5);
    out.props.umbrellas.push({ x, z });
    out.props.chairs.push({ x: x - 0.9, z, angle: -Math.PI / 2 });
    out.beachgoers.push({ x: x - 0.9, z, angle: -Math.PI / 2 });
  }
  for (let x = E.hotels.minX; x < E.hotels.maxX - 20; x += 32) {
    const floors = RI(6, 11), hh = floors * L.floorH, b = { minX: x, maxX: x + 24, minZ: E.hotels.minZ, maxZ: E.hotels.minZ + 26 };
    out.buildings.push({ ...b, h: hh, floors, color: RI(0, L.buildingColors - 1), facing: '+z', balconies: false, roof: [{ type: 'ac', x: x + 5, y: hh, z: b.minZ + 5 }] });
    solid(b.minX, b.maxX, b.minZ, b.maxZ, hh, 'building');
  }
  // Taba: a booth, a boom gate across the road, a fence to the sea.
  const T = E.taba;
  out.taba = T;
  solid(T.x - 0.6, T.x + 0.6, T.gateZ[0], T.gateZ[1], 1.3, 'gate');
  solid(T.x + 1, T.x + 1.6, T.fenceZ[0], T.gateZ[0], 2.8, 'fence');
  solid(T.x + 1, T.x + 1.6, T.gateZ[1], T.fenceZ[1], 2.8, 'fence');
  solid(T.x - 5, T.x - 1.5, T.gateZ[1] + 4, T.gateZ[1] + 8, 3, 'booth');
  out.areas.unshift({ key: 'taba', minX: T.x - 30, maxX: 700, minZ: 1060, maxZ: 1110 });
  out.areas.push({ key: 'noVatMall', ...E.mall }, { key: 'eilatBoardwalk', ...E.boardwalk }, { key: 'eilatBeach', ...E.beach });
}
