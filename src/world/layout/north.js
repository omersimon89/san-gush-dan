// @ts-check
import { addRoad, addSidewalks, addBuilding, roadRect } from './regionKit.js';
import { ELEVATION } from './elevation.js';
import { GARDENS, buildGardens } from './haifaGardens.js';
import { HAIFA_CLIMB, carmelShape, haifaRoads } from './cityClimbs.js';
import { terrainHeight } from '../terrain.js';

/**
 * The north (pure data): Haifa — the port with its container stacks, the lower town, the city up on its 100 m Carmel
 * plateau (layout/cityClimbs.js: the roads that climb to it), wild boars in the pines — then Route 70 at the mountain's
 * foot and the road up the snowy Hermon with its ski lift.
 */
export const NORTH = {
  // The plateau's west face above the port carries the Bahá'í Gardens' terraces (layout/haifaGardens.js).
  carmel: carmelShape(GARDENS.terraces),
  // The old 75 m peak is now the shoulder the ski area sits on; the summit rises behind it (layout/elevation.js).
  hermon: { kind: 'peak', key: 'hermon', h: 75, x: 470, z: -1130, r: 330, pow: 1.2, ...ELEVATION.hermon.rect, parts: ELEVATION.hermon.parts },
  port: { minX: -245, maxX: -152, minZ: -900, maxZ: -858 },
  lowerTown: { minX: -245, maxX: -149, minZ: -843, maxZ: -652 },
  lodge: { minX: 340, maxX: 362, minZ: -1222, maxZ: -1200 },
  parking: { minX: 314, maxX: 346, minZ: -1212, maxZ: -1180 },
  lift: { from: { x: 368, z: -1196 }, to: { x: 462, z: -1132 }, pylons: 6 },
  icePatches: [[323, 337, -1105, -1080], [323, 337, -990, -968], [323, 337, -1170, -1150]],
  containerColors: ['#c0392b', '#1d70b8', '#2f8f4e', '#e0a030', '#7a4b9a', '#d35400', '#5d6d7e'],
};

/** Roads first (the generic street furniture and markings need them). @param {any} ctx */
export function northRoads(ctx) {
  addRoad(ctx, { key: 'hanamal', z: -850, min: -240, max: -142 }, 'x');
  addRoad(ctx, { key: 'route70', z: -780, min: -142, max: 330, width: 14, lane: 3.5, highway: true }, 'x');
  addRoad(ctx, { key: 'haifaUp', z: -720, min: -142, max: -15 }, 'x');
  addRoad(ctx, { key: 'moriah', x: -15, min: -880, max: -720 }, 'z');
  addRoad(ctx, { key: 'hermonRoad', x: 330, min: -1196, max: -780, width: 12, highway: true }, 'z');
}

/** @param {any} ctx @param {(x:number, z:number) => number} T terrain height */
export function buildNorth(ctx, T) {
  const { out, L, R, RI, rng, solid } = ctx, N = NORTH;
  const road = (key) => out.roads.find((r) => r.key === key);
  const around = () => out.roads.map(roadRect).map((r) => ({ minX: r.minX - 5, maxX: r.maxX + 5, minZ: r.minZ - 5, maxZ: r.maxZ + 5 }));
  // The random stream draws as it did before the city went up (the old roads and the old 30 m ridge decide what draws),
  // so the Hermon, the cable car and the south after it don't move; what is actually placed follows the new ground.
  const takenOld = around();
  haifaRoads(ctx);
  for (const k of ['hanamal', 'haifaUp', 'moriah']) addSidewalks(ctx, road(k));
  const taken = around();
  const freeIn = (list, b) => !list.some((t) => b.minX < t.maxX && b.maxX > t.minX && b.minZ < t.maxZ && b.maxZ > t.minZ);
  const build = (b, facing) => {
    if (!freeIn(takenOld, b)) return;
    takenOld.push(b);
    const color = RI(0, L.buildingColors - 1), balconies = rng() < 0.7;
    if (!freeIn(taken, b)) return;
    addBuilding(ctx, { ...b, color, balconies }, T, facing);
    taken.push(b);
  };
  const legacy = { ...HAIFA_CLIMB.legacy, parts: [{ ...GARDENS.terraces, levels: undefined }] };
  const Told = (x, z) => terrainHeight([legacy], x, z);

  // The port: container stacks, two gantry cranes.
  const P = N.port;
  out.pads.push({ ...P, y: 0, surface: 'plaza' });
  for (let x = P.minX + 4; x < P.maxX - 14; x += 15) {
    for (let z = P.minZ + 4; z < P.maxZ - 6; z += 7) {
      if (rng() < 0.2) continue;
      const n = RI(1, 3), col = N.containerColors;
      for (let k = 0; k < n; k++) out.containers.push({ x: x + 6, z: z + 1.25, y: k * 2.6, len: 12, w: 2.45, h: 2.6, color: col[RI(0, col.length - 1)] });
      solid(x, x + 12, z, z + 2.5, n * 2.6, 'container');
    }
  }
  for (const x of [P.minX + 20, P.minX + 60]) {
    out.cranes.push({ x, z: P.minZ - 3 });
    for (const dx of [-5, 5]) solid(x + dx - 0.4, x + dx + 0.4, P.minZ - 3.4, P.minZ - 2.6, 30, 'crane');
  }
  out.areas.push({ key: 'haifaPort', ...P });

  // Lower town: a grid of old stone houses on a plaza by the sea.
  const LT = N.lowerTown;
  out.pads.push({ ...LT, y: L.curbH, surface: 'plaza' });
  for (let z = LT.minZ + 4; z < LT.maxZ - 14; z += 22) for (let x = LT.minX + 4; x < LT.maxX - 14; x += 20) {
    if (rng() < 0.15) continue;
    build({ minX: x, maxX: x + R(11, 14), minZ: z, maxZ: z + R(11, 14), floors: RI(2, 4) }, '+x');
  }
  out.areas.push({ key: 'lowerTown', ...LT });

  // Houses on the Carmel along Haifa's streets (the old Route 70 line is the city's avenue now).
  for (let x = -132; x < 60; x += 18) {
    for (const [z0, z1] of [[-743, -731], [-709, -697], [-805, -793], [-767, -755]]) {
      if (z0 > -720 && x > -25) continue;
      build({ minX: x, maxX: x + R(10, 13), minZ: z0, maxZ: z1, floors: RI(3, 6) }, z0 < -720 && z0 > -760 ? '+z' : '-z');
    }
  }
  for (let z = -870; z < -735; z += 20) for (const x0 of [-40, -1]) build({ minX: x0, maxX: x0 + 14, minZ: z, maxZ: z + 13, floors: RI(4, 8) }, x0 < 0 ? '+x' : '-x');
  out.areas.push({ key: 'carmelCenter', minX: -45, maxX: 15, minZ: -880, maxZ: -720 });

  // Pines on the slopes, and the boars who live in them.
  for (let k = 0; k < 160; k++) {
    const x = R(-140, 75), z = R(-935, -650);
    const b = { minX: x - 1.5, maxX: x + 1.5, minZ: z - 1.5, maxZ: z + 1.5 };
    if (!freeIn(takenOld, b) || Told(x, z) < 4) continue;
    const s = R(0.9, 1.4);
    if (!freeIn(taken, b) || T(x, z) < 4) continue;
    out.props.pines.push({ x, z, s });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 6, 'tree');
  }
  for (let k = 0; k < 7; k++) out.boarSpawns.push({ x: R(-120, 40), z: R(-900, -690) });
  buildGardens(ctx, T); // after the pines (it clears its own ground); draws nothing from the random stream

  // Hermon: snowy peak, a ski lodge, the lift, and ice on the road.
  const lo = N.lodge, pk = N.parking;
  out.pads.push({ ...pk, y: 0, surface: 'ice' });
  for (const [a, b, c, d] of N.icePatches) out.pads.push({ minX: a, maxX: b, minZ: c, maxZ: d, y: 0, surface: 'ice' });
  addBuilding(ctx, { ...lo, floors: 2, color: 3, noRoof: true }, T, '-x');
  out.lodge = { ...lo, base: T(lo.minX, lo.maxZ) };
  out.skiLift = N.lift;
  const f = N.lift.from, t = N.lift.to;
  for (let k = 0; k <= N.lift.pylons; k++) {
    const u = k / N.lift.pylons, x = f.x + (t.x - f.x) * u, z = f.z + (t.z - f.z) * u;
    solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 12, 'pylon');
  }
  for (let k = 0; k < 70; k++) {
    const x = R(160, 690), z = R(-1240, -820), h = T(x, z);
    if (h < 3 || h > 30 || Math.abs(x - 330) < 12) continue;
    out.props.pines.push({ x, z, s: R(0.8, 1.2), snow: h > 14 });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 6, 'tree');
  }
  const top = ELEVATION.hermon.parts[0];
  out.areas.push({ key: 'hermonSummit', minX: top.x - 70, maxX: top.x + 70, minZ: top.z - 70, maxZ: top.z + 70 });
  out.areas.push({ key: 'skiSlopes', minX: 410, maxX: 530, minZ: -1190, maxZ: -1070 }); // the old top: the lift's upper station
  out.areas.push({ key: 'skiLodge', minX: pk.minX, maxX: lo.maxX + 8, minZ: lo.minZ - 4, maxZ: pk.maxZ });
}
