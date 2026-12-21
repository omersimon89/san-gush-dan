// @ts-check
import { addRoad, addSidewalks, clearArea, cutPads, roadRect } from './regionKit.js';
import { buildLots } from './cityBlocks.js';
import { addGarage } from './garages.js';

/**
 * Be'er Sheva (pure data), in the Negev west of Route 90, reached by Route 25: a small street grid with the
 * old city, the Heat Mall (enterable), the university campus (the only lawn in the Negev), the Thursday market,
 * the old Turkish train station with its locomotive, and the water tower.
 */
export const BEERSHEVA = {
  ns: [{ key: 'tuviyahu', x: 140 }, { key: 'rager', x: 220 }, { key: 'hanesiim', x: 300 }],
  ew: [{ key: 'kkl', z: 500 }, { key: 'herzlBs', z: 660 }],
  route25: { z: 580, min: 100, max: 540 },
  grid: { minX: 120, maxX: 320, minZ: 480, maxZ: 680 },
  mall: { minX: 236, maxX: 286, minZ: 512, maxZ: 548, h: 12 },
  mallPlaza: { minX: 232, maxX: 290, minZ: 548, maxZ: 570 },
  station: { minX: 330, maxX: 362, minZ: 596, maxZ: 606, h: 6 },
  loco: { minX: 335, maxX: 352, minZ: 610, maxZ: 613.4, h: 3.6 },
  tracks: { minX: 322, maxX: 380, minZ: 610.5, maxZ: 613 },
  waterTower: { x: 340, z: 520, r: 4, h: 20 },
  campusLawn: { minX: 152, maxX: 208, minZ: 600, maxZ: 648 },
  market: { minX: 232, maxX: 288, minZ: 592, maxZ: 648 },
  /** Bounds of the whole town, for clearing the desert and the district name. */
  town: { minX: 100, maxX: 380, minZ: 470, maxZ: 690 },
};

/** @param {any} ctx */
export function beershevaRoads(ctx) {
  const B = BEERSHEVA, G = B.grid;
  addRoad(ctx, { key: 'route25', z: B.route25.z, min: B.route25.min, max: B.route25.max, width: 14, lane: 3.5, highway: true, dashes: [0] }, 'x');
  for (const s of B.ns) addRoad(ctx, { key: s.key, x: s.x, min: G.minZ, max: G.maxZ }, 'z');
  for (const s of B.ew) addRoad(ctx, { key: s.key, z: s.z, min: G.minX, max: G.maxX }, 'x');
}

/** @param {any} ctx */
export function buildBeersheva(ctx) {
  const { out, L, R, rng, solid } = ctx, B = BEERSHEVA;
  const road = (key) => out.roads.find((r) => r.key === key);
  const r25 = roadRect(road('route25'));
  clearArea(out, B.town);
  clearArea(out, { minX: r25.minX, maxX: r25.maxX, minZ: r25.minZ - 4, maxZ: r25.maxZ + 4 });
  cutPads(out, B.town, ['sand', 'salt']);
  for (const s of [...B.ns, ...B.ew]) addSidewalks(ctx, road(s.key));
  addSidewalks(ctx, road('route25'));

  // Four blocks between the streets; each gets a raised pad, then its own use.
  const xs = B.ns.map((s) => s.x), zs = [B.ew[0].z, B.route25.z, B.ew[1].z];
  const hw = L.road / 2, sw = L.sidewalk;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const halfZ0 = j === 1 ? 7 : hw, halfZ1 = j === 0 ? 7 : hw; // Route 25 is wider
    const pad = { minX: xs[i] + hw, maxX: xs[i + 1] - hw, minZ: zs[j] + halfZ0, maxZ: zs[j + 1] - halfZ1 };
    out.pads.push({ ...pad, y: L.curbH, surface: 'sidewalk' });
    const inner = { minX: pad.minX + sw, maxX: pad.maxX - sw, minZ: pad.minZ + sw, maxZ: pad.maxZ - sw };
    if (i === 0 && j === 0) buildLots(ctx, inner, { floors: [1, 3], balconies: 0.2 });          // the old city
    else if (i === 1 && j === 0) buildMall(ctx);
    else if (i === 0 && j === 1) buildCampus(ctx, inner);
    else buildMarket(ctx);
  }
  // Outside the grid: brutalist housing blocks along Route 25's west end, the station, the water tower.
  for (let x = 104; x < 132; x += 14) {
    for (const z of [548, 600]) {
      const b = { minX: x, maxX: x + 11, minZ: z, maxZ: z + 22 }, floors = 4 + Math.floor(rng() * 4), h = floors * L.floorH;
      out.buildings.push({ ...b, h, floors, color: 5, facing: '+x', balconies: true, roof: [{ type: 'solar', x: x + 4, y: h, z: z + 6 }] });
      solid(b.minX, b.maxX, b.minZ, b.maxZ, h, 'building');
    }
  }
  const St = B.station, Lo = B.loco, W = B.waterTower;
  out.buildings.push({ ...St, h: St.h, floors: 2, color: 3, facing: '-z', balconies: false, roof: [] });
  solid(St.minX, St.maxX, St.minZ, St.maxZ, St.h, 'building');
  solid(Lo.minX, Lo.maxX, Lo.minZ, Lo.maxZ, Lo.h, 'loco');
  out.pads.push({ minX: 322, maxX: 380, minZ: 588, maxZ: 618, y: L.curbH, surface: 'plaza' });
  solid(W.x - W.r, W.x + W.r, W.z - W.r, W.z + W.r, W.h + 6, 'tower');
  addGarage(ctx, 355, 558, -Math.PI / 2); // drive in from Route 25, nose north
  for (let k = 0; k < 10; k++) {
    const x = R(330, 375), z = R(625, 680);
    out.props.palms.push({ x, z, s: R(0.9, 1.2) });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 7, 'palm');
  }
  out.beersheva = B;
  out.areas.unshift({ key: 'heatMall', ...B.mall }, { key: 'bguCampus', ...B.campusLawn }, { key: 'thursdayMarket', ...B.market },
    { key: 'oldStation', minX: 322, maxX: 380, minZ: 588, maxZ: 618 }, { key: 'beershevaOldCity', minX: 146, maxX: 214, minZ: 506, maxZ: 573 });
}

/** The Heat Mall: a big air-conditioned box with a plaza and benches in front (enterable). */
function buildMall(ctx) {
  const { out, solid } = ctx, B = BEERSHEVA, m = B.mall;
  out.pads.push({ ...B.mallPlaza, y: ctx.L.curbH, surface: 'plaza' });
  solid(m.minX, m.maxX, m.minZ, m.maxZ, m.h, 'building');
  for (let x = B.mallPlaza.minX + 6; x < B.mallPlaza.maxX - 4; x += 12) {
    out.props.benches.push({ x, z: B.mallPlaza.maxZ - 4, angle: -Math.PI / 2 });
    solid(x - 0.9, x + 0.9, B.mallPlaza.maxZ - 4.3, B.mallPlaza.maxZ - 3.7, 0.5, 'bench');
  }
}

/** Ben-Gurion-style campus: three concrete blocks around a lawn that's watered every hour. */
function buildCampus(ctx, inner) {
  const { out, L, solid } = ctx, lawn = BEERSHEVA.campusLawn;
  out.pads.push({ ...lawn, y: L.curbH, surface: 'grass' });
  const blocks = [{ minX: inner.minX, maxX: inner.minX + 14, minZ: inner.minZ, maxZ: inner.minZ + 40 },
    { minX: inner.maxX - 14, maxX: inner.maxX, minZ: inner.minZ, maxZ: inner.minZ + 40 },
    { minX: inner.minX + 18, maxX: inner.maxX - 18, minZ: inner.maxZ - 12, maxZ: inner.maxZ }];
  for (const b of blocks) {
    const floors = 5, h = floors * L.floorH;
    out.buildings.push({ ...b, h, floors, color: 6, facing: '+z', balconies: false, roof: [{ type: 'ac', x: b.minX + 3, y: h, z: b.minZ + 3 }] });
    solid(b.minX, b.maxX, b.minZ, b.maxZ, h, 'building');
  }
  for (let k = 0; k < 6; k++) {
    const x = lawn.minX + 18 + (k % 3) * 12, z = lawn.minZ + 12 + Math.floor(k / 3) * 22; // between the three blocks
    out.props.trees.push({ x, z, s: 1.1 });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree');
  }
}

/** The Thursday market: rows of stalls under umbrellas. */
function buildMarket(ctx) {
  const { out, L, solid } = ctx, M = BEERSHEVA.market;
  out.pads.push({ ...M, y: L.curbH, surface: 'plaza' });
  for (let x = M.minX + 8; x < M.maxX - 4; x += 12) for (let z = M.minZ + 8; z < M.maxZ - 4; z += 14) {
    out.kiosks.push({ x, z, angle: Math.PI / 2, y: L.curbH });
    solid(x - 1.7, x + 1.7, z - 1.7, z + 1.7, 3.2, 'kiosk');
    out.props.umbrellas.push({ x: x + 3.4, z: z + 2.5 });
  }
}
