// @ts-check
import { addBuilding, clearArea, townRow } from './regionKit.js';

/**
 * The Shfela (pure data): the green coastal plain south of Tel Aviv, on the way down to the Negev.
 * - Rishon LeZion: avenue blocks and the Cinema City complex (a big lit multiplex, its plaza and a parking lot).
 * - Rehovot: Herzl Street, a science campus (a tall accelerator tower with a ball on top, a dome, labs, a lawn)
 *   and the citrus groves that made the town famous.
 * - Ashdod: towers along the beach promenade, and the port (container stacks, two gantry cranes).
 * - The Pundak on Route 40: the gas station (layout/highwayStops.js) plus a roadside restaurant and parked trucks.
 */
export const SHFELA = {
  cinema: { minX: -122, maxX: -70, minZ: 352, maxZ: 388, h: 16 },
  cinemaPlaza: { minX: -126, maxX: -64, minZ: 339.5, maxZ: 352 },
  parking: { minX: -130, maxX: -40, minZ: 392, maxZ: 444 },
  campus: { minX: 110, maxX: 178, minZ: 356, maxZ: 446 },
  tower: { x: 160, z: 380, r: 3.2, h: 34 },
  dome: { x: 128, z: 382, r: 6 },
  labs: [{ minX: 114, maxX: 136, minZ: 420, maxZ: 440 }, { minX: 150, maxX: 176, minZ: 418, maxZ: 440 }],
  citrus: { minX: 6, maxX: 72, minZ: 362, maxZ: 446 },
  ashdodTowers: [270, 296, 322, 348].map((z) => ({ minX: -184, maxX: -166, minZ: z, maxZ: z + 16 })),
  promenade: { minX: -222, maxX: -200, minZ: 264, maxZ: 386 },
  port: { minX: -250, maxX: -160, minZ: 396, maxZ: 452 },
  cranes: [{ x: -236, z: 402 }, { x: -206, z: 402 }],
  pundak: { minX: 242, maxX: 258, minZ: 366, maxZ: 392, h: 5 },
  truckLot: { minX: 203, maxX: 254, minZ: 404, maxZ: 446 },
};

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildShfela(ctx, T) {
  const { out } = ctx;
  out.shfela = { cars: [], trucks: [] };
  rishon(ctx, T);
  rehovot(ctx, T);
  ashdod(ctx, T);
  pundak(ctx);
}

const road = (out, k) => out.roads.find((r) => r.key === k);

function rishon(ctx, T) {
  const { out, L, R, solid } = ctx, S = SHFELA;
  townRow(ctx, road(out, 'shfelaAve'), -1, { from: -128, to: -12, depth: 13, lot: 14, gap: 4, floors: [4, 9] }, T);
  for (const side of [-1, 1]) townRow(ctx, road(out, 'rishonHerzl'), side, { from: 266, to: 300, depth: 12, lot: 14, gap: 4, floors: [3, 6] }, T);
  // Cinema City: the multiplex, its plaza on the avenue, the parking lot behind.
  const C = S.cinema;
  clearArea(out, { minX: S.parking.minX, maxX: S.parking.maxX, minZ: S.cinemaPlaza.minZ, maxZ: S.parking.maxZ });
  out.pads.push({ ...S.cinemaPlaza, y: L.curbH, surface: 'plaza' }, { ...S.parking, y: 0.02, surface: 'apron' });
  solid(C.minX, C.maxX, C.minZ, C.maxZ, C.h, 'building');
  for (let x = S.cinemaPlaza.minX + 6; x < S.cinemaPlaza.maxX - 4; x += 12) { out.props.palms.push({ x, z: S.cinemaPlaza.minZ + 2, s: 1 }); solid(x - 0.3, x + 0.3, S.cinemaPlaza.minZ + 1.7, S.cinemaPlaza.minZ + 2.3, 7, 'palm'); }
  out.kiosks.push({ x: C.maxX + 3, z: S.cinemaPlaza.maxZ - 3, angle: -Math.PI / 2, y: L.curbH, sign: 'popcornKiosk' });
  solid(C.maxX + 1.3, C.maxX + 4.7, S.cinemaPlaza.maxZ - 4.7, S.cinemaPlaza.maxZ - 1.3, 3.2, 'kiosk');
  // Parked cars in rows (static), with gaps to drive through.
  const P = S.parking;
  for (let z = P.minZ + 6; z < P.maxZ - 4; z += 14) for (let x = P.minX + 4; x < P.maxX - 3; x += 3.2) {
    if (rngGap(x, z) || R(0, 1) < 0.3) continue;
    out.shfela.cars.push({ x, z, angle: Math.PI / 2, color: Math.floor(R(0, 6)) });
    solid(x - 0.95, x + 0.95, z - 2.2, z + 2.2, 1.5, 'parkedCar');
  }
  out.shfela.cinema = { ...C, plaza: S.cinemaPlaza, parking: P };
  out.areas.unshift({ key: 'cinemaCity', minX: P.minX, maxX: P.maxX, minZ: S.cinemaPlaza.minZ, maxZ: P.maxZ });
}

/** Lanes through the parking lot stay open. */
const rngGap = (x, z) => Math.abs(x + 85) < 4 || Math.abs(x + 55) < 3;

function rehovot(ctx, T) {
  const { out, L, R, solid } = ctx, S = SHFELA;
  townRow(ctx, road(out, 'shfelaAve'), 1, { from: 6, to: 176, depth: 12, lot: 14, gap: 4, floors: [3, 6] }, T);
  townRow(ctx, road(out, 'rehovotHerzl'), -1, { from: 362, to: 442, depth: 12, lot: 14, gap: 4, floors: [2, 5] }, T);
  const C = S.campus;
  clearArea(out, C);
  out.pads.push({ ...C, y: 0.03, surface: 'grass' }, { minX: C.minX + 2, maxX: C.maxX - 2, minZ: 398, maxZ: 402, y: L.curbH, surface: 'plaza' });
  const t = S.tower, d = S.dome;
  solid(t.x - t.r, t.x + t.r, t.z - t.r, t.z + t.r, t.h, 'tower');
  solid(d.x - d.r, d.x + d.r, d.z - d.r, d.z + d.r, d.r, 'dome');
  for (const b of S.labs) addBuilding(ctx, { ...b, floors: 4, color: 6, balconies: false }, T, '-z');
  for (let k = 0; k < 14; k++) {
    const x = R(C.minX + 4, C.maxX - 4), z = R(C.minZ + 4, 414);
    if (Math.hypot(x - t.x, z - t.z) < 8 || Math.hypot(x - d.x, z - d.z) < 10 || Math.abs(z - 400) < 4) continue;
    out.props.trees.push({ x, z, s: R(1, 1.4) }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree');
  }
  out.groves = (out.groves ?? []).concat([{ kind: 'citrus', ...S.citrus }]);
  out.shfela.campus = { ...C, tower: t, dome: d };
  out.areas.unshift({ key: 'weizmannCampus', ...C }, { key: 'citrusGrove', ...S.citrus });
}

function ashdod(ctx, T) {
  const { out, L, R, RI, solid } = ctx, S = SHFELA;
  clearArea(out, { minX: -250, maxX: -155, minZ: 262, maxZ: 452 }); // (the speed camera on Highway 2's shoulder stays)
  for (const b of S.ashdodTowers) {
    out.pads.push({ ...b, minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1, y: L.curbH, surface: 'sidewalk' });
    addBuilding(ctx, { ...b, floors: RI(12, 18), color: RI(0, 6), balconies: true }, T, '-x');
  }
  const Pr = S.promenade;
  out.pads.push({ ...Pr, y: L.curbH, surface: 'plaza' });
  for (let z = Pr.minZ + 6; z < Pr.maxZ - 4; z += 14) {
    out.props.palms.push({ x: Pr.minX + 2, z, s: 1.05 }); solid(Pr.minX + 1.7, Pr.minX + 2.3, z - 0.3, z + 0.3, 7, 'palm');
    out.props.benches.push({ x: Pr.minX + 4, z: z + 6, angle: Math.PI });
    out.props.umbrellas.push({ x: R(-246, -228), z: z + R(-4, 4) });
  }
  out.lifeguards.push({ x: -236, z: 300 }, { x: -236, z: 360 });
  solid(-237.4, -234.6, 298.6, 301.4, 3, 'lifeguard'); solid(-237.4, -234.6, 358.6, 361.4, 3, 'lifeguard');
  out.kiosks.push({ x: Pr.maxX - 3, z: Pr.minZ + 40, angle: 0, y: L.curbH, sign: 'ashdodKiosk' });
  solid(Pr.maxX - 4.7, Pr.maxX - 1.3, Pr.minZ + 38.3, Pr.minZ + 41.7, 3.2, 'kiosk');
  // The port: a concrete apron, container stacks (with lanes between), two gantry cranes.
  const P = S.port;
  out.pads.push({ ...P, y: 0.02, surface: 'apron' });
  const colors = ['#c0392b', '#1d6fa5', '#2e8b57', '#d35400', '#7f8c8d', '#f1c40f', '#5d6d7e'];
  for (let x = P.minX + 14; x < P.maxX - 14; x += 15) for (let z = P.minZ + 14; z < P.maxZ - 4; z += 7) {
    if (Math.abs(z - 420) < 5) continue; // the lane from the gate
    const n = RI(1, 3);
    for (let k = 0; k < n; k++) out.containers.push({ x, z, y: k * 2.6, len: 12, w: 2.45, h: 2.6, color: colors[RI(0, colors.length - 1)] });
    solid(x - 6, x + 6, z - 1.25, z + 1.25, n * 2.6, 'container');
  }
  for (const c of S.cranes) { out.cranes.push(c); for (const dx of [-5, 5]) solid(c.x + dx - 0.4, c.x + dx + 0.4, c.z - 0.4, c.z + 0.4, 30, 'crane'); }
  out.areas.unshift({ key: 'ashdodPort', ...P }, { key: 'ashdodPromenade', ...Pr });
}

function pundak(ctx) {
  const { out, solid } = ctx, S = SHFELA, Pk = S.pundak, Lot = S.truckLot;
  clearArea(out, Pk); clearArea(out, Lot);
  solid(Pk.minX, Pk.maxX, Pk.minZ, Pk.maxZ, Pk.h, 'building');
  out.pads.push({ ...Lot, y: 0.02, surface: 'apron' });
  for (let k = 0; k < 4; k++) {
    const x = Lot.minX + 10 + k * 11, z = 428;
    out.shfela.trucks.push({ x, z, angle: Math.PI / 2 });
    solid(x - 1.4, x + 1.4, z - 6, z + 6, 3.6, 'truck');
  }
  out.shfela.pundak = { ...Pk, lot: Lot };
  out.areas.unshift({ key: 'truckStop', ...Lot }, { key: 'pundak', ...Pk });
}
