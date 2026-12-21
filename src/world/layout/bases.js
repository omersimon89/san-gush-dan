// @ts-check
import { addRoad, addBuilding, clearArea } from './regionKit.js';

/**
 * Two army bases (pure data), each fenced with a gate, a guard booth and watchtowers, reached by a short access road:
 * - the Negev base east of Be'er Sheva: hangars, a helipad, trucks and jeeps, sandbags, camouflage nets;
 * - the Hermon base on the mountain's western slope: snow-roofed barracks, the radar dome, antennas, all-terrain trucks.
 * Generic and fictional: no unit names, no insignia.
 */

export const BASES = [
  {
    key: 'negevBase', kind: 'negev', rect: { minX: 392, maxX: 492, minZ: 606, maxZ: 686 }, gateSide: 'n', gateAt: 442,
    road: { key: 'negevBaseRoad', x: 442, min: 580, max: 606 }, ground: 'dirt',
    barracks: [[400, 430, 616, 628], [400, 430, 634, 646], [400, 430, 652, 664]], hangars: [[446, 482, 640, 676]],
    helipad: { x: 412, z: 674, r: 7 }, vehicles: [['truck', 452, 618, 0], ['truck', 452, 626, 0], ['jeep', 470, 618, Math.PI / 2], ['jeep', 476, 618, Math.PI / 2], ['apc', 466, 632, 0]],
    nets: [[448, 482, 612, 634]], sandbags: [[436, 448, 610, 612]],
  },
  {
    key: 'hermonBase', kind: 'hermon', rect: { minX: 206, maxX: 286, minZ: -1012, maxZ: -950 }, gateSide: 'e', gateAt: -980,
    road: { key: 'hermonBaseRoad', z: -980, min: 286, max: 330 }, ground: 'plaza',
    barracks: [[214, 244, -1004, -994], [214, 244, -988, -978], [250, 272, -1004, -994]], hangars: [],
    radar: { x: 262, z: -966, r: 6 }, antennas: [[222, -962], [232, -960], [246, -958]],
    vehicles: [['truck', 270, -984, Math.PI], ['jeep', 276, -976, Math.PI], ['jeep', 276, -970, Math.PI]],
    nets: [], sandbags: [[280, 282, -992, -986], [280, 282, -974, -968]],
  },
];
const FENCE_H = 2.6, GATE_W = 14, TOWER_H = 8;

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildBases(ctx, T) {
  const { out, solid } = ctx;
  for (const B of BASES) {
    const r = B.rect, y = (x, z) => T(x, z);
    clearArea(out, { minX: r.minX - 2, maxX: r.maxX + 2, minZ: r.minZ - 2, maxZ: r.maxZ + 2 });
    const rd = B.road, road = 'x' in rd ? addRoad(ctx, { key: rd.key, x: rd.x, min: rd.min, max: rd.max }, 'z') : addRoad(ctx, { key: rd.key, z: rd.z, min: rd.min, max: rd.max }, 'x');
    for (let t = road.min + 3; t < road.max - 2; t += 6) out.dashes.push(road.axis === 'z' ? { x: road.c, z: t, alongX: false } : { x: t, z: road.c, alongX: true });
    out.pads.push({ ...r, y: 0.05, surface: B.ground });
    // Fence with a gate gap facing the access road; a guard booth and a barrier arm at the gate.
    const fences = [];
    const side = (s, a, b) => {
      const run = (u0, u1) => {
        if (u1 - u0 < 0.5) return;
        const f = s === 'n' ? [u0, u1, r.minZ - 0.15, r.minZ + 0.15] : s === 's' ? [u0, u1, r.maxZ - 0.15, r.maxZ + 0.15] : s === 'w' ? [r.minX - 0.15, r.minX + 0.15, u0, u1] : [r.maxX - 0.15, r.maxX + 0.15, u0, u1];
        fences.push(f);
        solid(f[0], f[1], f[2], f[3], FENCE_H, 'fence');
      };
      if (s === B.gateSide) { run(a, B.gateAt - GATE_W / 2); run(B.gateAt + GATE_W / 2, b); } else run(a, b);
    };
    side('n', r.minX, r.maxX); side('s', r.minX, r.maxX); side('w', r.minZ, r.maxZ); side('e', r.minZ, r.maxZ);
    const gx = B.gateSide === 'n' ? B.gateAt : r.maxX, gz = B.gateSide === 'n' ? r.minZ : B.gateAt;
    const inward = B.gateSide === 'n' ? { x: 0, z: 1 } : { x: -1, z: 0 }, along = { x: inward.z, z: -inward.x };
    const booth = { x: gx + along.x * (GATE_W / 2 + 2) + inward.x * 3, z: gz + along.z * (GATE_W / 2 + 2) + inward.z * 3 };
    solid(booth.x - 1.3, booth.x + 1.3, booth.z - 1.3, booth.z + 1.3, 2.8, 'booth');
    const gate = { x: gx, z: gz, angle: Math.atan2(inward.z, inward.x), w: GATE_W, booth };
    // Watchtowers in the corners.
    const towers = [[r.minX + 2, r.minZ + 2], [r.maxX - 2, r.minZ + 2], [r.minX + 2, r.maxZ - 2], [r.maxX - 2, r.maxZ - 2]].map(([x, z]) => ({ x, z }));
    for (const t of towers) solid(t.x - 1.4, t.x + 1.4, t.z - 1.4, t.z + 1.4, TOWER_H, 'watchtower');
    // Buildings: barracks (plain blocks), hangars (big, low, curved roofs drawn by the models).
    for (const [x0, x1, z0, z1] of B.barracks) {
      addBuilding(ctx, { minX: x0, maxX: x1, minZ: z0, maxZ: z1, floors: 1, color: B.kind === 'negev' ? 2 : 0, noRoof: B.kind === 'hermon' }, T, '+x');
      out.buildings[out.buildings.length - 1].military = B.kind;
    }
    const hangars = B.hangars.map(([x0, x1, z0, z1]) => {
      const h = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, h: 9, y: y(x0, z0) };
      out.colliders.push({ ...h, height: h.y + h.h, tag: 'hangar', abs: true });
      return h;
    });
    const vehicles = B.vehicles.map(([type, x, z, angle]) => {
      const v = { type: String(type), x: +x, z: +z, angle: +angle, y: y(+x, +z) };
      const [hl, hw] = type === 'truck' ? [3.6, 1.3] : type === 'apc' ? [3.2, 1.5] : [2.2, 1];
      const c = Math.abs(Math.cos(v.angle)) > 0.5;
      solid(v.x - (c ? hl : hw), v.x + (c ? hl : hw), v.z - (c ? hw : hl), v.z + (c ? hw : hl), 2.4, 'milVehicle');
      return v;
    });
    for (const [x0, x1, z0, z1] of B.sandbags) solid(x0, x1, z0, z1, 1.1, 'sandbags');
    const flag = { x: gx + inward.x * 10 - along.x * 6, z: gz + inward.z * 10 - along.z * 6 };
    solid(flag.x - 0.12, flag.x + 0.12, flag.z - 0.12, flag.z + 0.12, 10, 'flagpole');
    let radar = null, antennas = [];
    if (B.radar) { radar = { ...B.radar, y: y(B.radar.x, B.radar.z) }; solid(radar.x - radar.r, radar.x + radar.r, radar.z - radar.r, radar.z + radar.r, 9, 'radar'); }
    if (B.antennas) for (const [x, z] of B.antennas) { antennas.push({ x, z, y: y(x, z) }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 16, 'antenna'); }
    if (B.helipad) out.pads.push({ minX: B.helipad.x - B.helipad.r, maxX: B.helipad.x + B.helipad.r, minZ: B.helipad.z - B.helipad.r, maxZ: B.helipad.z + B.helipad.r, y: 0.1, surface: 'apron' });
    out.bases.push({ key: B.key, kind: B.kind, rect: r, fences, gate, towers, hangars, vehicles, flag, radar, antennas, helipad: B.helipad ?? null, nets: B.nets, sandbags: B.sandbags, groundY: y((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2) });
    out.areas.push({ key: B.key, ...r });
  }
}
