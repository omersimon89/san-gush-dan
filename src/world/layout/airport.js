// @ts-check
import { addRoad, addSidewalks, clearArea, cutPads, roadRect } from './regionKit.js';
import { addGarage } from './garages.js';

/**
 * Ben Gurion Airport (pure data), in the fields north-east of Tel Aviv: the access road from Highway 2, Route 6
 * (toll, naturally) down to Highway 1, the terminal (enterable), the apron with parked airliners, the runway,
 * a control tower, a hangar, and the flyable planes' parking spots. Hezi lives in a caravan by the fence.
 */
export const AIRPORT = {
  roadZ: -190, roadMinX: -142, roadMaxX: 480,
  route6X: 480,
  apron: { minX: 150, maxX: 640, minZ: -350, maxZ: -246 },
  runway: { minX: 150, maxX: 640, minZ: -420, maxZ: -350 },
  terminal: { minX: 230, maxX: 390, minZ: -244, maxZ: -212, h: 14 },
  curb: { minX: 222, maxX: 398, minZ: -212, maxZ: -197 },
  tower: { x: 430, z: -230, r: 3, h: 30 },
  hangar: { minX: 520, maxX: 600, minZ: -246, maxZ: -212, h: 12 },
  /** Parked airliners (decoration with colliders): nose toward the terminal (+z). */
  airliners: [{ x: 262, z: -290 }, { x: 312, z: -290 }, { x: 362, z: -290 }],
  airlinerSize: { length: 34, span: 30, body: 4.2, height: 9 },
  /** Flyable planes: type (data/vehicles.js) and where they wait. */
  planes: [
    { type: 'cessna', x: 560, z: -300, angle: -Math.PI / 2 },
    { type: 'cessna', x: 600, z: -300, angle: -Math.PI / 2 },
    { type: 'jet', x: 170, z: -385, angle: 0 },
  ],
  caravan: { minX: 612, maxX: 628, minZ: -240, maxZ: -228, h: 3.4 },
  /** The restricted aircraft zone (runway + apron): stepping in = five stars (systems/Airside.js). */
  airside: { minX: 150, maxX: 640, minZ: -420, maxZ: -248 },
  airsideSignEvery: 40, airsideSignX0: 190,
};

/** @param {any} ctx */
export function airportRoads(ctx) {
  const A = AIRPORT;
  addRoad(ctx, { key: 'airportRoad', z: A.roadZ, min: A.roadMinX, max: A.roadMaxX, width: 14, lane: 3.5, highway: true, dashes: [0] }, 'x');
  addRoad(ctx, { key: 'route6', x: A.route6X, min: A.roadZ, max: 0, width: 12, highway: true }, 'z');
}

/** @param {any} ctx */
export function buildAirport(ctx) {
  const { out, L, solid } = ctx, A = AIRPORT;
  const road = (key) => out.roads.find((r) => r.key === key);
  // Route 6 cuts across the north edge of the desert built earlier.
  const r6 = roadRect(road('route6'));
  cutPads(out, r6, ['sand', 'salt']);
  clearArea(out, { minX: r6.minX - 4, maxX: r6.maxX + 4, minZ: r6.minZ, maxZ: r6.maxZ });
  clearArea(out, { minX: A.runway.minX, maxX: A.apron.maxX, minZ: A.runway.minZ, maxZ: A.curb.maxZ });

  // Paving: asphalt runway, concrete apron, the terminal's curb.
  out.pads.push({ ...A.runway, y: 0, surface: 'road' }, { ...A.apron, y: 0, surface: 'apron' });
  out.pads.push({ ...A.curb, y: L.curbH, surface: 'plaza' });
  const cz = (A.runway.minZ + A.runway.maxZ) / 2;
  for (let x = A.runway.minX + 20; x < A.runway.maxX - 20; x += 14) out.dashes.push({ x, z: cz, alongX: true });
  for (const x of [A.runway.minX + 8, A.runway.maxX - 8]) for (let z = A.runway.minZ + 8; z < A.runway.maxZ - 6; z += 4) out.dashes.push({ x, z, alongX: true });
  addSidewalks(ctx, road('airportRoad'));

  // Terminal, tower, hangar.
  const T = A.terminal;
  out.airport = A;
  solid(T.minX, T.maxX, T.minZ, T.maxZ, T.h, 'building');
  solid(A.tower.x - A.tower.r, A.tower.x + A.tower.r, A.tower.z - A.tower.r, A.tower.z + A.tower.r, A.tower.h + 5, 'tower');
  const H = A.hangar;
  solid(H.minX, H.maxX, H.minZ, H.maxZ, H.h, 'building');
  // Parked airliners: a fuselage and wings you can crash into.
  const S = A.airlinerSize;
  for (const p of A.airliners) {
    solid(p.x - S.body / 2, p.x + S.body / 2, p.z - S.length / 2, p.z + S.length / 2, S.body + 1.2, 'plane');
    solid(p.x - S.span / 2, p.x + S.span / 2, p.z - 1.5, p.z + 3, 2.6, 'plane');
  }
  addGarage(ctx, 458, -228, Math.PI); // the airport garage, next to Route 6 (drive in from the east)
  // Hezi's caravan by the fence (enterable: data/interiors.js).
  const C = A.caravan;
  out.buildings.push({ ...C, h: C.h, floors: 1, color: 1, facing: '+z', balconies: false, roof: [{ type: 'solar', x: C.minX + 4, y: C.h, z: C.minZ + 4 }] });
  solid(C.minX, C.maxX, C.minZ, C.maxZ, C.h, 'building');
  // Tall floodlights along the apron's edge (not in front of the terminal, the hangar or the caravan).
  for (let x = A.apron.minX + 10; x < A.apron.maxX; x += 40) {
    const z = A.apron.maxZ + 1.2;
    if ([T, H, C].some((b) => x > b.minX - 2 && x < b.maxX + 2)) continue;
    out.props.lamps.push({ x, z, angle: -Math.PI / 2, tall: true });
    solid(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 9, 'lamp');
  }
  // "Restricted area" signs facing the terminal side, just outside the airside line.
  const Z = A.airside;
  A.airsideSigns = [];
  for (let x = A.airsideSignX0; x < Z.maxX - 10; x += A.airsideSignEvery) {
    const s = { x, z: Z.maxZ + 0.7 };
    A.airsideSigns.push(s);
    solid(x - 0.12, x + 0.12, s.z - 0.12, s.z + 0.12, 2.6, 'sign');
  }
  out.areas.unshift({ key: 'airportTerminal', minX: T.minX, maxX: T.maxX, minZ: T.minZ, maxZ: A.curb.maxZ });
  out.areas.push({ key: 'airside', ...Z });
  out.areas.push({ key: 'benGurion', minX: A.runway.minX, maxX: A.apron.maxX, minZ: A.runway.minZ, maxZ: A.curb.maxZ });
}
