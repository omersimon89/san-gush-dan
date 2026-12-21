// @ts-check
import { clearArea, cutPads } from './regionKit.js';

/**
 * Along the long highways (pure data): gas stations / rest stops (a canopy over two pump islands, a little shop,
 * a kiosk), speed cameras on poles, and police checkpoint spots (cones + a booth on the shoulder; the checkpoint is
 * manned only some of the time: systems/Highway.js). Also Ben Gurion's perimeter fence with a guarded service gate.
 *
 * Cameras and checkpoints are given as (road key, position along the road, side): side +1 = the +x / +z shoulder.
 */
export const HIGHWAY = {
  stops: [
    { key: 'aravaStop', road: 'route90', rect: { minX: 549, maxX: 585, minZ: 372, maxZ: 408 } },
    { key: 'ramonStop', road: 'route40', rect: { minX: 258, maxX: 292, minZ: 688, maxZ: 716 } },
    { key: 'hermonStop', road: 'hermonRoad', rect: { minX: 338, maxX: 372, minZ: -832, maxZ: -800 } },
    { key: 'pundakStop', road: 'route40N', rect: { minX: 203, maxX: 239, minZ: 362, maxZ: 398 } }, // the Pundak on Route 40
  ],
  shop: { w: 10, d: 8, h: 4.2 }, island: { len: 3.2, w: 0.9, h: 1.2 }, canopyH: 5.2,
  cameras: [
    { road: 'highway2', at: -480, side: 1 }, { road: 'route70', at: 140, side: -1 }, { road: 'hermonRoad', at: -940, side: -1 },
    { road: 'route90', at: 690, side: -1 }, { road: 'route90', at: 120, side: -1 }, { road: 'route40', at: 940, side: 1 },
    { road: 'highway1', at: 320, side: 1 }, { road: 'airportRoad', at: 40, side: 1 }, { road: 'route25', at: 380, side: 1 },
    { road: 'route90N', at: -600, side: -1 }, { road: 'highway2S', at: 360, side: -1 },
  ],
  checkpoints: [
    { key: 'jerusalemCp', road: 'highway1Up', at: 150, side: -1 }, // on the climb to the city
    { key: 'eilatCp', road: 'route90', at: 1040, side: 1 },
    { key: 'carmelCp', road: 'highway2', at: -640, side: 1 },
    { key: 'negevCp', road: 'route40', at: 975, side: -1 },
    { key: 'jordanCp', road: 'route90N', at: -400, side: -1 },
  ],
  /** Ben Gurion: the fence around the airside (with a gap only at the service gate), and that gate. */
  fence: { h: 3.2, t: 0.2 },
  serviceRoad: { key: 'airportService', x: 405, min: -248, max: -197, width: 9 }, // between the terminal and the tower
};

/** Where a roadside item stands: on the shoulder of `road` at `at` along it. */
export function roadsidePoint(road, at, side, off = 2.2) {
  const d = road.width / 2 + off;
  return road.axis === 'z' ? { x: road.c + side * d, z: at, angle: side > 0 ? Math.PI : 0, alongZ: true } : { x: at, z: road.c + side * d, angle: side > 0 ? -Math.PI / 2 : Math.PI / 2, alongZ: false };
}

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildHighwayStops(ctx, T) {
  const { out, L, solid } = ctx, H = HIGHWAY;
  const road = (k) => out.roads.find((r) => r.key === k);
  out.stops = [];
  for (const s of H.stops) {
    const r = road(s.road), R = s.rect;
    if (!r) continue;
    clearArea(out, { minX: R.minX - 1, maxX: R.maxX + 1, minZ: R.minZ - 1, maxZ: R.maxZ + 1 });
    cutPads(out, R, ['sand', 'salt']);
    out.pads.push({ ...R, y: 0.02, surface: 'apron' });
    // Which side faces the road: the shop sits at the far side, the pumps in between.
    const alongZ = r.axis === 'z', sgn = alongZ ? Math.sign((R.minX + R.maxX) / 2 - r.c) : Math.sign((R.minZ + R.maxZ) / 2 - r.c);
    const cx = (R.minX + R.maxX) / 2, cz = (R.minZ + R.maxZ) / 2, S = H.shop;
    const far = alongZ ? (sgn > 0 ? R.maxX : R.minX) : (sgn > 0 ? R.maxZ : R.minZ);
    const shop = alongZ
      ? { minX: sgn > 0 ? far - S.d : far, maxX: sgn > 0 ? far : far + S.d, minZ: cz - S.w / 2, maxZ: cz + S.w / 2 }
      : { minX: cx - S.w / 2, maxX: cx + S.w / 2, minZ: sgn > 0 ? far - S.d : far, maxZ: sgn > 0 ? far : far + S.d };
    const lo = Math.min(T(shop.minX, shop.minZ), T(shop.maxX, shop.maxZ));
    solid(shop.minX, shop.maxX, shop.minZ, shop.maxZ, S.h, 'building');
    const face = -sgn, faceAngle = alongZ ? (face > 0 ? 0 : Math.PI) : (face > 0 ? Math.PI / 2 : -Math.PI / 2);
    // The kiosk counter in front of the shop (a food store), the pump islands under the canopy, nearer the road.
    const fx = alongZ ? (sgn > 0 ? shop.minX : shop.maxX) + face * 2.4 : cx + 3.2, fz = alongZ ? cz + 3.2 : (sgn > 0 ? shop.minZ : shop.maxZ) + face * 2.4;
    out.kiosks.push({ x: fx, z: fz, angle: faceAngle, y: T(fx, fz), sign: 'stopKiosk' });
    solid(fx - 1.7, fx + 1.7, fz - 1.7, fz + 1.7, 3.2, 'kiosk');
    const pc = alongZ ? { x: (shop.minX + shop.maxX) / 2 + face * 13, z: cz } : { x: cx, z: (shop.minZ + shop.maxZ) / 2 + face * 13 };
    const I = H.island, pumps = [];
    for (const o of [-3.2, 3.2]) {
      const p = alongZ ? { x: pc.x, z: pc.z + o } : { x: pc.x + o, z: pc.z };
      const hl = I.len / 2, hw = I.w / 2;
      if (alongZ) solid(p.x - hw, p.x + hw, p.z - hl, p.z + hl, I.h, 'pump'); else solid(p.x - hl, p.x + hl, p.z - hw, p.z + hw, I.h, 'pump');
      pumps.push({ ...p, alongZ });
    }
    const canopy = alongZ ? { minX: pc.x - 4, maxX: pc.x + 4, minZ: pc.z - 7, maxZ: pc.z + 7 } : { minX: pc.x - 7, maxX: pc.x + 7, minZ: pc.z - 4, maxZ: pc.z + 4 };
    for (const [x, z] of [[canopy.minX + 0.4, canopy.minZ + 0.4], [canopy.maxX - 0.4, canopy.minZ + 0.4], [canopy.minX + 0.4, canopy.maxZ - 0.4], [canopy.maxX - 0.4, canopy.maxZ - 0.4]]) solid(x - 0.18, x + 0.18, z - 0.18, z + 0.18, H.canopyH, 'post');
    out.stops.push({ key: s.key, road: s.road, rect: R, shop: { ...shop, h: S.h, base: lo, face: faceAngle }, pumps, canopy, base: T(cx, cz) });
    out.areas.unshift({ key: s.key, ...R });
  }
  // Speed cameras and checkpoints along the highways.
  out.speedCameras = [];
  for (const c of H.cameras) {
    const r = road(c.road);
    if (!r || c.at < r.min || c.at > r.max) continue;
    const p = roadsidePoint(r, c.at, c.side, 1.4);
    out.speedCameras.push({ ...p, road: c.road, at: c.at, axis: r.axis, c: r.c, half: r.width / 2 });
    solid(p.x - 0.15, p.x + 0.15, p.z - 0.15, p.z + 0.15, 4.5, 'camera');
  }
  out.checkpoints = [];
  for (const c of H.checkpoints) {
    const r = road(c.road);
    if (!r || c.at < r.min || c.at > r.max) continue;
    const booth = roadsidePoint(r, c.at, c.side, 3.2);
    clearArea(out, { minX: booth.x - 6, maxX: booth.x + 6, minZ: booth.z - 6, maxZ: booth.z + 6 });
    solid(booth.x - 1.1, booth.x + 1.1, booth.z - 1.1, booth.z + 1.1, 2.6, 'booth');
    // Cones along the shoulder lines on both sides, 30 m each way (never in a lane).
    const cones = [];
    for (let o = -30; o <= 30; o += 5) for (const sd of [-1, 1]) {
      const q = roadsidePoint(r, c.at + o, sd, 0.3);
      if (Math.abs(o) > 3 || sd !== c.side) cones.push({ x: q.x, z: q.z });
    }
    out.checkpoints.push({ key: c.key, road: c.road, at: c.at, side: c.side, axis: r.axis, c: r.c, half: r.width / 2, booth, cones,
      car: roadsidePoint(r, c.at + 9, c.side, 3) });
  }
  buildAirportFence(ctx);
}

/** Ben Gurion's perimeter: a fence around the runway and apron, open only at the guarded service gate. */
function buildAirportFence(ctx) {
  const { out, solid } = ctx, A = out.airport, H = HIGHWAY;
  if (!A) return;
  const Z = A.airside, F = H.fence, S = H.serviceRoad, T = A.terminal, Hg = A.hangar;
  const gate = { minX: S.x - S.width / 2, maxX: S.x + S.width / 2 };
  const segs = [];
  const run = (x0, x1, z0, z1) => { if (x1 - x0 > 0.3 || z1 - z0 > 0.3) { solid(x0, x1, z0, z1, F.h, 'fence'); segs.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }); } };
  run(Z.minX - F.t, Z.maxX + F.t, Z.minZ - F.t, Z.minZ);           // north, behind the runway
  run(Z.minX - F.t, Z.minX, Z.minZ, Z.maxZ);                        // west
  run(Z.maxX, Z.maxX + F.t, Z.minZ, Z.maxZ);                        // east
  // South: the terminal, the hangar and Hezi's caravan close it themselves; the fence fills the gaps, minus the gate.
  const zf = Z.maxZ, xs = [[Z.minX, T.minX], [T.maxX, gate.minX], [gate.maxX, Hg.minX], [Hg.maxX, Z.maxX]];
  for (const [a, b] of xs) if (b > a) run(a, b, zf, zf + F.t);
  // Short returns up to the buildings' back walls, so nobody slips round behind them.
  for (const B of [T, Hg]) { run(B.minX - F.t, B.minX, zf, B.minZ); run(B.maxX, B.maxX + F.t, zf, B.minZ); }
  // The service road from the airport road up to the gate, a boom barrier and a guard booth.
  const road = { minX: gate.minX, maxX: gate.maxX, minZ: zf, maxZ: S.max };
  clearArea(out, { ...road, minX: road.minX - 1, maxX: road.maxX + 1 });
  out.pads.push({ ...road, y: 0.01, surface: 'road' });
  solid(gate.maxX + 0.5, gate.maxX + 3, zf + 2, zf + 4.5, 2.6, 'booth');
  A.fence = segs;
  A.gate = { x: S.x, z: zf + 0.6, minX: gate.minX, maxX: gate.maxX, booth: { x: gate.maxX + 1.75, z: zf + 3.25 } };
  out.areas.unshift({ key: 'airportGate', minX: gate.minX - 4, maxX: gate.maxX + 4, minZ: zf, maxZ: zf + 10 });
}
