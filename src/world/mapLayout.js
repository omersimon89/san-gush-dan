// @ts-check
import { mulberry32 } from '../core/Random.js';
import { buildLots, buildPark, buildSquare, buildCafe } from './layout/cityBlocks.js';
import { makeRoad, addCurbs, buildStreetFurniture, buildMarkings } from './layout/streets.js';
import { buildAzrieli, buildDiamondExchange, buildBursa, buildBoulevardMedian, buildHighwayMedian } from './layout/districts.js';
import { buildDesert } from './layout/desert.js';
import { coastRoads, buildCoast, buildDizengoffCenter } from './layout/coast.js';
import { NORTH, northRoads, buildNorth } from './layout/north.js';
import { southRoads, buildSouth } from './layout/south.js';
import { liftColliders } from './layout/regionKit.js';
import { airportRoads, buildAirport } from './layout/airport.js';
import { beershevaRoads, buildBeersheva } from './layout/beersheva.js';
import { addGarage } from './layout/garages.js';
import { buildAyalon } from './layout/ayalon.js';
import { buildAyalonSkyline } from './layout/skyline.js';
import { buildPetahTikva } from './layout/petahTikva.js';
import { buildBases } from './layout/bases.js';
import { buildResortExtras } from './layout/resortExtras.js';
import { newRegionRoads, buildNewRegions } from './layout/newRegions.js';
import { buildHighwayStops } from './layout/highwayStops.js';
import { buildStreetDetails } from './layout/streetDetails.js';
import { buildRoadDressing } from './layout/roadDressing.js';
import { expansionRoads, dressRoads, jordanRail } from './layout/expansionRoads.js';
import { buildSharon } from './layout/sharon.js';
import { buildShfela } from './layout/shfela.js';
import { buildNegev } from './layout/negev.js';
import { finishRoadEnds } from './layout/roadEnds.js';
import { buildNature } from './layout/nature.js';
import { terrainHeight } from './terrain.js';
import { ELEVATION } from './layout/elevation.js';
import { buildCableCar } from './layout/cableCar.js';
import { BOUNDS, NEW_DISTRICTS, SEAS } from './regions.js';

/**
 * Pure, seeded generator for the whole map: Tel Aviv (center, Rothschild, Azrieli, Dizengoff Center, the beach and hotels),
 * the Ayalon, Ramat Gan (Diamond Exchange, Bursa crater), Highway 1 to the desert and the Dead Sea, Highway 2 north to Haifa,
 * Route 70 to the Hermon, and Route 90 down the Arava to Eilat.
 * Output is plain data: rendering (WorldBuilder), physics (Colliders), AI and the mini-map all read it.
 */

export const LAYOUT = {
  bounds: BOUNDS,                                              // playable area (see regions.js)
  desertBounds: { minX: -130, maxX: 700, minZ: -130, maxZ: 250 }, // what the Phase 4 desert generator fills
  city: { minX: -130, maxX: 330, minZ: -130, maxZ: 250 },     // street grid; the desert is east of it
  road: 12, sidewalk: 3.5, curbH: 0.15, floorH: 3.1, lotSize: 16, redCurb: 10, buildingColors: 7,
  streetsNS: [
    { key: 'benYehuda', x: -90 }, { key: 'dizengoff', x: 0 }, { key: 'ibnGabirol', x: 90 },
    // North of the city it runs on to the airport road (→ Highway 2 → Haifa); sunk into a trench by layout/ayalon.js.
    { key: 'ayalon', x: 190, min: -190, width: 30, lane: 8, highway: true, median: 1, dashes: [-10.4, -5.6, 5.6, 10.4] },
    { key: 'jabotinsky', x: 290 },
  ],
  streetsEW: [
    { key: 'arlozorov', z: -90, min: -142 }, { key: 'frishman', z: 0, min: -142, max: 290 }, { key: 'gordon', z: 90, min: -142 },
    { key: 'rothschild', z: 170, width: 28, lane: 8, median: 10, dashes: [] },
    { key: 'highway1', z: 0, min: 290, max: 556, width: 16, lane: 4, highway: true },
  ],
  cafeZone: { minX: 6.2, maxX: 9.4, minZ: -34, maxZ: -11.5 },
  spawns: {
    crew: {
      avi: { x: 7.4, z: -22.6, angle: Math.PI },          // café "The White Chair", Dizengoff
      daniel: { x: -8.6, z: 15.7, angle: Math.PI / 2 },   // Dizengoff sidewalk by Meir Park
      hezi: { x: 29.5, z: 27, angle: 0.94 },              // Dizengoff Square, staring at the fountain
    },
    vehicles: [
      { type: 'mazda3', owner: 'avi', x: 3.6, z: -27, angle: -Math.PI / 2 },
      { type: 'ebike', owner: 'daniel', x: -8.3, z: 17.5, angle: Math.PI / 2 },
      { type: 'rzr', owner: 'hezi', x: 349, z: 22, angle: Math.PI },          // at the rest stop (off Highway 1's climb)
      { type: 'kayak', x: 566, z: 14, angle: 0 },                             // floating on the Dead Sea
    ],
  },
  /** Low ground that floods in the Rain Flood event (max water depth over the road). */
  floodZones: [
    { key: 'ayalon', minX: 175, maxX: 205, minZ: -130, maxZ: 250, depth: 1.6, base: -5, flow: { x: 0, z: -1.5 } }, // fills the trench from its floor; flows north
    { key: 'gordonLow', minX: 96, maxX: 175, minZ: 84, maxZ: 96, depth: 0.7, flow: { x: 0.6, z: 0 } }, // runs down into the Ayalon
    { key: 'arlozorovLow', minX: 205, maxX: 330, minZ: -96, maxZ: -84, depth: 0.7, flow: { x: -0.6, z: 0 } },
  ],
  /** Where the Viral Pastry Queue can form: a bakery on a sidewalk, its queue spilling over a street. */
  bakeries: [
    { x: 9.5, z: -62, road: 'dizengoff', side: 1 },
    { x: -50, z: 155, road: 'rothschild', side: -1 },
    { x: 298, z: 45, road: 'jabotinsky', side: 1 },
  ],
  districts: [
    ...NEW_DISTRICTS,
    { key: 'deadSeaDistrict', minX: 560, maxX: 610, minZ: -130, maxZ: 250 },
    { key: 'desert', minX: 330, maxX: 560, minZ: -130, maxZ: 250 },
    { key: 'ayalonDistrict', minX: 175, maxX: 205, minZ: -190, maxZ: 250 },
    { key: 'ramatGan', minX: 205, maxX: 330, minZ: -130, maxZ: 250 },
    { key: 'rothschildDistrict', minX: -130, maxX: 175, minZ: 96, maxZ: 250 },
    { key: 'azrieliDistrict', minX: 96, maxX: 175, minZ: -130, maxZ: 96 },
    { key: 'tlvCenter', minX: -130, maxX: 96, minZ: -130, maxZ: 96 },
  ],
};

/** Which block becomes what, by grid cell (column i between north–south streets, row j between east–west ones). */
function plan(i, j) {
  if (i === 1 && j === 2) return { kind: 'park' };
  if (i === 2 && j === 2) return { kind: 'square' };
  if (i === 1 && j === 1) return { kind: 'lots', towerChance: 0.12, construction: true };
  if (i === 2 && j === 1) return { kind: 'lots', towerChance: 0.12, cafe: true };
  if (i === 3 && j === 1) return { kind: 'azrieli' };
  if (i === 4 && j === 1) return { kind: 'diamond' };
  if (i === 4 && j === 2) return { kind: 'bursa' };
  if (i >= 4) return { kind: 'lots', towerChance: 0.3, balconies: 0.4 };                // Ramat Gan
  if (j >= 3) return { kind: 'lots', floors: [3, 4], balconies: 0.95 };                 // Rothschild: low Bauhaus
  return { kind: 'lots', towerChance: i === 3 ? 0.25 : 0 };
}

/** @param {number} seed */
export function buildMap(seed = 38) {
  const rng = mulberry32(seed);
  const R = (a, b) => a + (b - a) * rng();
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const L = LAYOUT, C = L.city;

  /** @type {any} */
  const out = {
    bounds: L.bounds, city: C, roads: [], pads: [], buildings: [], colliders: [], curbs: [], crosswalks: [], dashes: [], areas: [],
    props: { lamps: [], trees: [], pines: [], palms: [], benches: [], cones: [], barriers: [], chairs: [], tables: [], umbrellas: [], signs: [], roadClosedSigns: [], warnSigns: [], rocks: [], acacias: [] },
    towers: [], kiosks: [], jersey: [], highwaySigns: [], sinkholes: [], dunes: [], water: [], hideouts: [],
    hotelSigns: [], beachgoers: [], lifeguards: [], containers: [], cranes: [], boarSpawns: [], suddenSinkholes: [],
    terrain: [NORTH.carmel, NORTH.hermon, ELEVATION.carmelCrest], dizCenter: null, lodge: null, skiLift: null, spa: null, eilatMall: null, taba: null,
    construction: null, fountain: null, crater: null, helipad: null, airport: null, beersheva: null, garages: [],
    ayalon: null, petahTikva: null, bases: [], ramon: null, jerusalem: null, galilee: null, stops: [], speedCameras: [], checkpoints: [], resort: { snowmen: [], sleds: [], skiRacks: [], loungers: [], boats: [], jetskis: [], stalls: [] },
    floodZones: L.floodZones, bakeries: L.bakeries, districts: L.districts, spawns: L.spawns,
  };
  const solid = (minX, maxX, minZ, maxZ, height, tag) => out.colliders.push({ minX, maxX, minZ, maxZ, height, tag });
  const ctx = { out, rng, R, RI, solid, L };

  for (const s of L.streetsNS) out.roads.push(makeRoad(s, 'z', L));
  for (const s of L.streetsEW) out.roads.push(makeRoad(s, 'x', L));
  const ns = out.roads.filter((r) => r.axis === 'z'), ew = out.roads.filter((r) => r.axis === 'x');

  // Blocks between the streets.
  const xs = [C.minX, ...ns.map((r) => r.c), C.maxX];
  const zs = [C.minZ, ...[...new Set(ew.map((r) => r.c))].sort((a, b) => a - b), C.maxZ];
  const roadOn = (axis, c, a, b) => out.roads.find((r) => r.axis === axis && r.c === c && r.min <= a + 1 && r.max >= b - 1);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const w = i > 0 && roadOn('z', xs[i], zs[j], zs[j + 1]), e = i < xs.length - 2 && roadOn('z', xs[i + 1], zs[j], zs[j + 1]);
      const n = j > 0 && roadOn('x', zs[j], xs[i], xs[i + 1]), s = j < zs.length - 2 && roadOn('x', zs[j + 1], xs[i], xs[i + 1]);
      const pad = {
        minX: xs[i] + (w ? w.width / 2 : 0), maxX: xs[i + 1] - (e ? e.width / 2 : 0),
        minZ: zs[j] + (n ? n.width / 2 : 0), maxZ: zs[j + 1] - (s ? s.width / 2 : 0),
        y: L.curbH, surface: 'sidewalk',
      };
      const road = { w: !!w, e: !!e, n: !!n, s: !!s };
      addCurbs(out, pad, road, L);
      const inner = {
        minX: pad.minX + (w ? L.sidewalk : 0), maxX: pad.maxX - (e ? L.sidewalk : 0),
        minZ: pad.minZ + (n ? L.sidewalk : 0), maxZ: pad.maxZ - (s ? L.sidewalk : 0),
      };
      const p = plan(i, j);
      let hole = null;
      if (p.kind === 'park') buildPark(ctx, inner);
      else if (p.kind === 'square') buildSquare(ctx, inner);
      else if (p.kind === 'azrieli') buildAzrieli(ctx, inner);
      else if (p.kind === 'diamond') buildDiamondExchange(ctx, inner);
      else if (p.kind === 'bursa') hole = buildBursa(ctx, inner).hole;
      else buildLots(ctx, inner, p);
      for (const part of hole ? frame(pad, hole) : [pad]) out.pads.push({ ...part, y: pad.y, surface: pad.surface });
    }
  }
  for (const r of out.roads) {
    if (r.median && r.highway) buildHighwayMedian(ctx, r);
    else if (r.median) buildBoulevardMedian(ctx, r);
  }
  buildDesert({ ...ctx, L: { ...L, bounds: L.desertBounds } }, out.roads.find((r) => r.key === 'highway1'));
  buildCafe(ctx);
  coastRoads(ctx); northRoads(ctx); southRoads(ctx);
  airportRoads(ctx); beershevaRoads(ctx); newRegionRoads(ctx); // last, so the roads before them keep their street furniture
  buildStreetFurniture(ctx);
  buildMarkings(ctx);
  // The regions added after Phase 4 draw from their own random stream, so the old city stays as it was.
  const rng2 = mulberry32(seed + 1000), R2 = (a, b) => a + (b - a) * rng2();
  const ctx2 = { ...ctx, rng: rng2, R: R2, RI: (a, b) => Math.floor(R2(a, b + 1)) };
  const T = (x, z) => terrainHeight(out.terrain, x, z);
  buildCoast(ctx2);
  buildDizengoffCenter(ctx2);
  buildNorth(ctx2, T);
  buildCableCar(ctx2, T); // the Hermon cable car: no random stream, so nothing after it moves
  buildSouth(ctx2);
  // Ben Gurion Airport and Be'er Sheva: their own stream again, so the regions above don't change.
  const rng3 = mulberry32(seed + 2000), R3 = (a, b) => a + (b - a) * rng3();
  const ctx3 = { ...ctx, rng: rng3, R: R3, RI: (a, b) => Math.floor(R3(a, b + 1)) };
  buildAirport(ctx3);
  buildBeersheva(ctx3);
  addGarage(ctx3, 166, -34, Math.PI); // Tel Aviv's garage: on the plaza by the Ayalon, drive in from the east
  // The sunken Ayalon with its bridges, the glass canyon along it, and the later regions (their own stream again).
  buildAyalon(ctx);
  buildAyalonSkyline(out, out.roads.find((r) => r.key === 'ayalon'));
  const rng4 = mulberry32(seed + 3000), R4 = (a, b) => a + (b - a) * rng4();
  const ctx4 = { ...ctx, rng: rng4, R: R4, RI: (a, b) => Math.floor(R4(a, b + 1)) };
  buildPetahTikva(ctx4);
  buildBases(ctx4, T);
  buildResortExtras(ctx4, T);
  // Ramon Crater, the Jerusalem hills, the Sea of Galilee, highway stops / cameras / checkpoints, the airport fence.
  const rng5 = mulberry32(seed + 4000), R5 = (a, b) => a + (b - a) * rng5();
  const ctx5 = { ...ctx, rng: rng5, R: R5, RI: (a, b) => Math.floor(R5(a, b + 1)) };
  buildNewRegions(ctx5, T);
  // The expansion: new roads (so the highway stops can use them), the Sharon and Shfela towns, the western Negev.
  const rng6 = mulberry32(seed + 5000), R6 = (a, b) => a + (b - a) * rng6();
  const ctx6 = { ...ctx, rng: rng6, R: R6, RI: (a, b) => Math.floor(R6(a, b + 1)) };
  expansionRoads(ctx6);
  buildHighwayStops(ctx5, T);
  dressRoads(ctx6);
  buildSharon(ctx6, T);
  buildShfela(ctx6, T);
  buildNegev(ctx6, T);
  finishRoadEnds(ctx); // junction, destination, roadworks or a proper dead end (no random stream)
  buildStreetDetails(ctx, T); // traffic lights, bus stops, bollards: no random stream, so nothing above moves
  buildRoadDressing(ctx, T); // edge / stop lines, guardrails on the hills, talus boulders: no random stream either
  jordanRail(ctx6, T);
  buildNature({ ...ctx, seed }, T); // last: mounds and natural props on whatever ground is still open
  // Sea names, checked after every landmark area: in the water you're "in the Mediterranean" / "in the Red Sea".
  for (const s of SEAS) for (const w of out.water) if (s.water.includes(w.key)) out.areas.push({ key: s.key, minX: w.minX, maxX: w.maxX, minZ: w.minZ, maxZ: w.maxZ });
  liftColliders(out, T);
  return out;
}

/** A rectangle minus a hole inside it, as up to four rectangles. */
function frame(r, h) {
  return [
    { minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: h.minZ },
    { minX: r.minX, maxX: r.maxX, minZ: h.maxZ, maxZ: r.maxZ },
    { minX: r.minX, maxX: h.minX, minZ: h.minZ, maxZ: h.maxZ },
    { minX: h.maxX, maxX: r.maxX, minZ: h.minZ, maxZ: h.maxZ },
  ].filter((p) => p.maxX - p.minX > 0.01 && p.maxZ - p.minZ > 0.01);
}

const inside = (a, x, z) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;

/**
 * Name of the place at (x, z) for the HUD: a landmark area, else a street, else the district.
 * @returns {{type:'area'|'street'|'district', key:string}}
 */
export function locationAt(layout, x, z) {
  for (const a of layout.areas) if (inside(a, x, z)) return { type: 'area', key: a.key };
  let best = null, bestD = Infinity;
  for (const r of layout.roads) {
    const d = r.axis === 'z' ? Math.abs(x - r.c) : Math.abs(z - r.c), t = r.axis === 'z' ? z : x;
    const reach = r.width / 2 + (r.highway ? 0.5 : LAYOUT.sidewalk + 0.5);
    if (d < reach && d < bestD && t >= r.min - 2 && t <= r.max + 2) { bestD = d; best = r.key; }
  }
  if (best) return { type: 'street', key: best };
  const dist = layout.districts.find((a) => inside(a, x, z));
  return { type: 'district', key: dist ? dist.key : 'city' };
}

/** The district at (x, z). */
export function districtAt(layout, x, z) {
  return layout.districts.find((a) => inside(a, x, z))?.key ?? 'tlvCenter';
}
