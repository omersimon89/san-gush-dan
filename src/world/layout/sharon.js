// @ts-check
import { addSea, addBuilding, clearArea, townRow } from './regionKit.js';

/**
 * The Sharon (pure data): the coast between Tel Aviv and Haifa, each town with its own landmark.
 * - Herzliya: the marina (breakwaters, floating docks, yachts) with a café promenade; Sokolov Street.
 * - Kfar Saba: Weizmann Street as a green boulevard (lawn median, ficus trees, benches; dressRoads builds it).
 * - Ra'anana: Ahuza Street's cafés and Ra'anana Park with its lake.
 * - Netanya: the town on a sandstone (kurkar) cliff: a promenade along the edge, Independence Square with its fountain.
 * - Hadera: the coal power plant on the beach, its four striped chimneys visible from far away; the eucalyptus grove.
 * - Caesarea: the Roman aqueduct along the beach, the theater facing the sea, the old harbor's stone walls.
 */
export const SHARON = {
  marina: {
    plaza: { minX: -250, maxX: -176, minZ: -282, maxZ: -212 },
    breakwaters: [{ minX: -308, maxX: -250, minZ: -215, maxZ: -210 }, { minX: -308, maxX: -303, minZ: -284, maxZ: -215 }, { minX: -289, maxX: -250, minZ: -289, maxZ: -284 }],
    docks: [{ minX: -294, maxX: -254, minZ: -238, maxZ: -235 }, { minX: -294, maxX: -254, minZ: -262, maxZ: -259 }],
    yachts: [[-284, -229, 0, 'sail'], [-270, -230, 0, 'motor'], [-260, -244, 0, 'sail'], [-286, -244, 0, 'motor'], [-276, -253, 0, 'sail'], [-262, -268, 0, 'motor'], [-282, -269, 0, 'sail']],
  },
  raanana: { park: { minX: 30, maxX: 132, minZ: -396, maxZ: -332 }, lake: { minX: 58, maxX: 104, minZ: -380, maxZ: -352 } },
  netanya: {
    cliff: { kind: 'ridge', h: 7, minX: -250, maxX: -150, minZ: -505, maxZ: -390, x: [-244, -230, -180, -154], z: [-500, -487, -408, -395], paint: 'desertHill' },
    promenade: { minX: -230, maxX: -223, minZ: -486, maxZ: -410 },
    square: { minX: -220, maxX: -186, minZ: -460, maxZ: -428 },
    fountain: { x: -203, z: -444, r: 4.2 },
    hotels: [{ minX: -221, maxX: -206, minZ: -487, maxZ: -478, floors: 9 }, { minX: -202, maxX: -186, minZ: -487, maxZ: -478, floors: 11 }],
    shops: [{ minX: -221, maxX: -209, minZ: -424, maxZ: -414, floors: 3 }, { minX: -205, maxX: -193, minZ: -424, maxZ: -414, floors: 4 }],
  },
  hadera: {
    plant: { minX: -246, maxX: -172, minZ: -562, maxZ: -498 }, gate: [-536, -524],
    halls: [{ minX: -238, maxX: -206, minZ: -552, maxZ: -518, h: 16 }, { minX: -202, maxX: -180, minZ: -550, maxZ: -514, h: 26 }],
    chimneys: [-232, -220, -208, -196].map((x) => ({ x, z: -505, r: 3.2, h: 82 })),
    pier: { minX: -300, maxX: -246, minZ: -532, maxZ: -527 },
    grove: { minX: 34, maxX: 134, minZ: -560, maxZ: -470 },
  },
  caesarea: {
    aqueduct: { x: -240, z0: -640, z1: -574, bay: 5.5, w: 2.4, h: 9 },
    theater: { x: -212, z: -620, r0: 7, r1: 19, tiers: 3 },
    parking: { minX: -228, maxX: -200, minZ: -598, maxZ: -580 },
    harbor: [{ minX: -300, maxX: -262, minZ: -614, maxZ: -610 }, { minX: -300, maxX: -296, minZ: -614, maxZ: -592 }, { minX: -292, maxX: -252, minZ: -584, maxZ: -580 }],
    golf: { minX: -122, maxX: -42, minZ: -582, maxZ: -544 }, // on the Carmel's lower south slope, below דרך הים
    columns: [[-226, -566, 0.4], [-219, -572, 1.9], [-231, -561, 2.6]],
  },
};

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildSharon(ctx, T) {
  const { out } = ctx, S = SHARON;
  out.terrain.push(S.netanya.cliff);
  out.sharon = {};
  marina(ctx);
  towns(ctx, T);
  raanana(ctx);
  netanya(ctx, T);
  hadera(ctx);
  caesarea(ctx);
}

const road = (out, k) => out.roads.find((r) => r.key === k);

/** Town rows along the streets: Herzliya, Kfar Saba, Ra'anana's Ahuza, Netanya's towers, Hadera. */
function towns(ctx, T) {
  const { out } = ctx;
  const row = (k, side, from, to, o) => { const r = road(out, k); return r ? townRow(ctx, r, side, { from, to, depth: 13, lot: 14, gap: 4, floors: [3, 6], ...o }, T) : []; };
  row('sokolov', -1, -128, 6, { floors: [3, 7] });
  row('sokolov', 1, -128, 6, { depth: 12 });
  row('weizmannKs', 1, 30, 132, { floors: [3, 5] });
  row('weizmannKs', -1, 30, 132, { floors: [4, 7] });
  row('ahuza', 1, 30, 132, { depth: 11, floors: [2, 4], balconies: 0.8 });
  row('netanyaHerzl', -1, -128, 6, { floors: [8, 14], lot: 16, gap: 8, balconies: 0.7 });
  row('netanyaHerzl', 1, -128, 6, { floors: [9, 15], lot: 16, gap: 8, balconies: 0.7 });
  row('haderaRd', -1, -126, 6, { floors: [3, 8] });
  row('haderaRd', 1, -126, 6, { floors: [2, 5] });
  // Street cafés on Ahuza (Ra'anana) and on the boulevard (Kfar Saba).
  cafes(ctx, road(out, 'ahuza'), 1, [44, 76, 108]);
  cafes(ctx, road(out, 'weizmannKs'), 1, [40, 96]);
}

/** Tables and chairs on a street's sidewalk, with umbrellas. */
function cafes(ctx, r, side, at) {
  if (!r) return;
  const { out, L } = ctx, o = r.c + side * (r.width / 2 + L.sidewalk - 1.2);
  for (const t of at) for (const k of [0, 3.2]) {
    const x = t + k, z = o;
    out.props.tables.push({ x, z }); out.props.umbrellas.push({ x, z });
    out.props.chairs.push({ x: x - 0.8, z, angle: 0 }, { x: x + 0.8, z, angle: Math.PI });
  }
}

/** Herzliya marina: stone breakwaters you can walk on, floating docks, moored yachts, a café plaza. */
function marina(ctx) {
  const { out, L, solid } = ctx, M = SHARON.marina;
  clearArea(out, M.plaza);
  out.pads.push({ ...M.plaza, y: L.curbH, surface: 'plaza' });
  for (const b of M.breakwaters) out.pads.push({ ...b, y: 1.2, base: -2.5, surface: 'plaza', override: true });
  for (const d of M.docks) out.pads.push({ ...d, y: 0.6, base: -1.5, surface: 'pier', override: true });
  solid(-306.9, -304.1, -213.9, -211.1, 12, 'lighthouse'); // at the end of the breakwater (world/sharonModels.js)
  for (const [x, z, angle, type] of M.yachts) { out.resort.boats.push({ x, z, angle, type }); solid(x - 3.2, x + 3.2, z - 1.4, z + 1.4, 1.6, 'boat'); }
  const P = M.plaza;
  for (let z = P.minZ + 8; z < P.maxZ - 4; z += 14) {
    out.props.palms.push({ x: P.minX + 3, z, s: 1.05 }); solid(P.minX + 2.7, P.minX + 3.3, z - 0.3, z + 0.3, 7, 'palm');
    for (const x of [P.minX + 20, P.minX + 34]) { out.props.tables.push({ x, z }); out.props.umbrellas.push({ x, z }); out.props.chairs.push({ x: x - 0.8, z, angle: 0 }, { x: x + 0.8, z, angle: Math.PI }); }
  }
  out.kiosks.push({ x: P.minX + 50, z: P.minZ + 6, angle: Math.PI, y: L.curbH, sign: 'marinaKiosk' });
  solid(P.minX + 48.3, P.minX + 51.7, P.minZ + 4.3, P.minZ + 7.7, 3.2, 'kiosk');
  out.sharon.marina = M;
  out.areas.unshift({ key: 'herzliyaMarina', minX: -308, maxX: P.maxX, minZ: -289, maxZ: P.maxZ });
}

/** Ra'anana Park: lawns round a lake, paths, benches, trees, a fountain jet in the water. */
function raanana(ctx) {
  const { out, L, R, solid } = ctx, P = SHARON.raanana.park, K = SHARON.raanana.lake;
  clearArea(out, P);
  const lawn = (r) => out.pads.push({ ...r, y: 0.03, surface: 'grass' });
  lawn({ ...P, maxZ: K.minZ }); lawn({ ...P, minZ: K.maxZ }); lawn({ minX: P.minX, maxX: K.minX, minZ: K.minZ, maxZ: K.maxZ }); lawn({ minX: K.maxX, maxX: P.maxX, minZ: K.minZ, maxZ: K.maxZ });
  out.pads.push({ minX: K.minX - 3, maxX: K.maxX + 3, minZ: K.minZ - 3, maxZ: K.minZ - 1, y: L.curbH, surface: 'plaza' }, { minX: K.minX - 3, maxX: K.maxX + 3, minZ: K.maxZ + 1, maxZ: K.maxZ + 3, y: L.curbH, surface: 'plaza' });
  addSea(ctx, { key: 'raananaLake', ...K }, { ...K }, { bedY: -1.4 });
  for (let x = P.minX + 5; x < P.maxX - 3; x += 10) for (const z of [P.minZ + 4, P.maxZ - 4]) { out.props.trees.push({ x: x + R(-1, 1), z, s: R(1.1, 1.5) }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree'); }
  for (let x = K.minX + 4; x < K.maxX - 2; x += 10) out.props.benches.push({ x, z: K.minZ - 2, angle: Math.PI / 2 }, { x, z: K.maxZ + 2, angle: -Math.PI / 2 });
  out.sharon.raanana = { park: P, lake: K, jet: { x: (K.minX + K.maxX) / 2, z: (K.minZ + K.maxZ) / 2 } };
  out.areas.unshift({ key: 'raananaPark', ...P });
}

/** Netanya on its cliff: the promenade with a railing on the edge, Independence Square and its fountain, hotels. */
function netanya(ctx, T) {
  const { out, L, solid } = ctx, N = SHARON.netanya;
  clearArea(out, { minX: -250, maxX: -152, minZ: -500, maxZ: -395 });
  out.pads.push({ ...N.promenade, y: L.curbH, surface: 'plaza' }, { ...N.square, y: L.curbH, surface: 'plaza' },
    { minX: N.square.minX, maxX: N.square.maxX, minZ: N.square.maxZ, maxZ: -464, y: L.curbH, surface: 'plaza' }, // where the road from the highway ends
    { minX: N.promenade.maxX, maxX: -205, minZ: -477, maxZ: -464, y: L.curbH, surface: 'plaza' }); // a paved turn-around at the cliff, not sand
  solid(N.promenade.minX - 0.4, N.promenade.minX, N.promenade.minZ, N.promenade.maxZ, 1.1, 'railing');
  const F = N.fountain;
  solid(F.x - F.r, F.x + F.r, F.z - F.r, F.z + F.r, 0.8, 'fountain');
  const Q = N.square;
  for (const [x, z] of [[Q.minX + 3, Q.minZ + 3], [Q.maxX - 3, Q.minZ + 3], [Q.minX + 3, Q.maxZ - 3], [Q.maxX - 3, Q.maxZ - 3]]) { out.props.palms.push({ x, z, s: 1.1 }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 7, 'palm'); }
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) out.props.benches.push({ x: F.x + Math.cos(a) * 8, z: F.z + Math.sin(a) * 8, angle: a + Math.PI });
  for (const x of [Q.minX + 8, Q.maxX - 8]) { out.props.tables.push({ x, z: Q.maxZ - 6 }); out.props.umbrellas.push({ x, z: Q.maxZ - 6 }); }
  out.kiosks.push({ x: Q.maxX - 4, z: Q.minZ + 4, angle: Math.PI, y: T(Q.maxX - 4, Q.minZ + 4) + L.curbH, sign: 'netanyaKiosk' });
  solid(Q.maxX - 5.7, Q.maxX - 2.3, Q.minZ + 2.3, Q.minZ + 5.7, 3.2, 'kiosk');
  for (const b of [...N.hotels, ...N.shops]) ctxBuilding(ctx, b, T);
  for (let z = N.promenade.minZ + 6; z < N.promenade.maxZ; z += 16) out.props.benches.push({ x: N.promenade.minX + 1.5, z, angle: Math.PI });
  out.sharon.netanya = { ...N, base: T(F.x, F.z) };
  out.areas.unshift({ key: 'independenceSquare', ...Q }, { key: 'netanyaPromenade', ...N.promenade });
}

function ctxBuilding(ctx, b, T) {
  const { out, L } = ctx;
  out.pads.push({ ...b, minX: b.minX - 0.6, maxX: b.maxX + 0.6, minZ: b.minZ - 0.6, maxZ: b.maxZ + 0.6, y: L.curbH, surface: 'sidewalk' });
  addBuilding(ctx, { ...b, color: 1, balconies: true }, T, '+x');
}

/** Hadera: the power plant (fence, halls, chimneys, coal pier) on the beach; a eucalyptus grove inland. */
function hadera(ctx) {
  const { out, L, solid } = ctx, H = SHARON.hadera, P = H.plant;
  clearArea(out, P);
  out.pads.push({ ...P, y: 0.02, surface: 'apron' });
  const t = 0.25, fh = 3;
  solid(P.minX, P.maxX, P.minZ, P.minZ + t, fh, 'fence'); solid(P.minX, P.maxX, P.maxZ - t, P.maxZ, fh, 'fence');
  solid(P.minX, P.minX + t, P.minZ, P.maxZ, fh, 'fence');
  solid(P.maxX - t, P.maxX, P.minZ, H.gate[0], fh, 'fence'); solid(P.maxX - t, P.maxX, H.gate[1], P.maxZ, fh, 'fence');
  for (const b of H.halls) solid(b.minX, b.maxX, b.minZ, b.maxZ, b.h, 'building');
  for (const c of H.chimneys) solid(c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r, c.h, 'chimney');
  solid(P.maxX + 0.5, P.maxX + 3, H.gate[1] + 1, H.gate[1] + 3.5, 2.6, 'booth');
  out.sharon.hadera = H;
  out.groves = (out.groves ?? []).concat([{ kind: 'eucalyptus', ...H.grove }]);
  out.areas.unshift({ key: 'haderaPlant', ...P }, { key: 'eucalyptusGrove', ...H.grove });
}

/** Caesarea: aqueduct arches along the beach, the theater facing the sea, the harbor's broken stone walls, golf. */
function caesarea(ctx) {
  const { out, L, solid } = ctx, C = SHARON.caesarea, A = C.aqueduct, Th = C.theater;
  clearArea(out, { minX: -250, maxX: -186, minZ: -645, maxZ: -572 });
  for (let z = A.z0; z <= A.z1 + 0.01; z += A.bay) solid(A.x - A.w / 2, A.x + A.w / 2, z - 0.8, z + 0.8, A.h, 'arch');
  // The theater: three tiers of seats in a half ring on the east side, the stage facing the sea.
  for (let k = 0; k < Th.tiers; k++) {
    const r0 = Th.r0 + ((Th.r1 - Th.r0) * k) / Th.tiers, r1 = Th.r0 + ((Th.r1 - Th.r0) * (k + 1)) / Th.tiers, n = 7 + k * 2;
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + (Math.PI * i) / n, a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / n, am = (a0 + a1) / 2, rm = (r0 + r1) / 2;
      const x = Th.x + Math.cos(am) * rm, z = Th.z + Math.sin(am) * rm, hx = Math.max(1, Math.abs(Math.sin(am)) * (rm * (a1 - a0)) / 2 + Math.abs(Math.cos(am)) * (r1 - r0) / 2);
      const hz = Math.max(1, Math.abs(Math.cos(am)) * (rm * (a1 - a0)) / 2 + Math.abs(Math.sin(am)) * (r1 - r0) / 2);
      solid(x - hx * 0.8, x + hx * 0.8, z - hz * 0.8, z + hz * 0.8, 0.8 * (k + 1), 'seats');
    }
  }
  out.pads.push({ minX: Th.x - 6, maxX: Th.x + 2, minZ: Th.z - 7, maxZ: Th.z + 7, y: 0.5, surface: 'plaza' });
  out.pads.push({ ...C.parking, y: 0.02, surface: 'apron' });
  for (const h of C.harbor) out.pads.push({ ...h, y: 0.6, base: -2.5, surface: 'plaza', override: true });
  out.pads.push({ ...C.golf, y: 0.03, surface: 'grass' });
  out.sharon.caesarea = C;
  out.areas.unshift({ key: 'caesareaTheater', minX: Th.x - Th.r1, maxX: Th.x + Th.r1, minZ: Th.z - Th.r1, maxZ: Th.z + Th.r1 },
    { key: 'caesareaAqueduct', minX: A.x - 4, maxX: A.x + 4, minZ: A.z0 - 2, maxZ: A.z1 + 2 }, { key: 'caesareaGolf', ...C.golf });
  out.areas.push({ key: 'caesareaHarbor', minX: -300, maxX: -250, minZ: -614, maxZ: -580 });
}
