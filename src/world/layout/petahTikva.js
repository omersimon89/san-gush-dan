// @ts-check
import { addRoad, addBuilding, clearArea, cutPads, roadRect } from './regionKit.js';

/**
 * Petah Tikva, "the Censored Zone" (pure data). Two blocks north of Ramat Gan between Route 6 and the airport road,
 * on its own main street (T-junction with Route 6) and a cross street up to the airport road.
 * From outside it's an ordinary city. Inside the boundary (world/censoredZone.js) the hidden layer shows: black
 * redaction bars, pixelated blocks, "[מצונזר]" signs, a scrambled billboard, the arch, and the classified stuff:
 * volcanoes (standing where two apartment blocks seem to be), lava, roaming dinosaurs, aliens, hovering UFOs.
 * Fully drivable and walkable either way. Hidden things never stand outside `rect`, so they can't be touched unseen.
 */

export const PETAH_TIKVA = {
  rect: { minX: 298, maxX: 470, minZ: -181, maxZ: -133 },
  mainZ: -157, crossX: 385, roadW: 12, lot: [12, 16], gap: 3, floors: [3, 9],
  /** The lots nearest these points are volcanoes inside (an ordinary building from outside). */
  volcanoAt: [[335, -172], [430, -142]], volcanoH: 14, lavaW: 1.5, gutterLava: 22,
  /** Who roams where: `at` along the main / cross street. */
  dinos: [
    { kind: 'trex', x: 352, z: -157 }, { kind: 'raptor', x: 402, z: -155 }, { kind: 'raptor', x: 385, z: -174 },
    { kind: 'raptor', x: 445, z: -159 }, { kind: 'longneck', x: 318, z: -157 },
  ],
  aliens: 7,
  ufos: [{ x: 340, z: -157, y: 17, orbit: 9 }, { x: 425, z: -168, y: 24, orbit: 5 }, { x: 392, z: -142, y: 14, orbit: 6, beam: true }],
};

/** @param {any} ctx */
export function buildPetahTikva(ctx) {
  const { out, L, R, RI, rng, solid } = ctx, P = PETAH_TIKVA, Rc = P.rect;
  const T = () => 0;
  clearArea(out, Rc);
  const main = addRoad(ctx, { key: 'ptMain', z: P.mainZ, min: Rc.minX, max: 480 }, 'x');
  const cross = addRoad(ctx, { key: 'ptCross', x: P.crossX, min: -190, max: P.mainZ }, 'z');
  const hw = P.roadW / 2;
  for (const r of [main, cross]) cutPads(out, roadRect(r), ['sidewalk', 'grass', 'plaza', 'sand']);
  // Lane dashes (the generic marking pass ran before these roads existed) and roadworks at the dead end.
  for (let x = Rc.minX + 6; x < 474; x += 6) if (Math.abs(x - P.crossX) > hw + 3) out.dashes.push({ x, z: P.mainZ, alongX: true });
  for (let z = -182; z < P.mainZ - hw - 3; z += 6) out.dashes.push({ x: P.crossX, z, alongX: false });
  out.props.barriers.push({ x: Rc.minX + 1, z: P.mainZ, alongX: false, len: P.roadW });
  solid(Rc.minX + 0.55, Rc.minX + 1.45, P.mainZ - hw, P.mainZ + hw, 1, 'barrier');
  out.props.roadClosedSigns.push({ x: Rc.minX + 1, z: P.mainZ, angle: 0 });

  // Blocks: sidewalks, then lots of buildings with their facades blacked out.
  const blocks = [
    { minX: Rc.minX, maxX: P.crossX - hw, minZ: Rc.minZ, maxZ: P.mainZ - hw },
    { minX: P.crossX + hw, maxX: Rc.maxX, minZ: Rc.minZ, maxZ: P.mainZ - hw },
    { minX: Rc.minX, maxX: Rc.maxX, minZ: P.mainZ + hw, maxZ: Rc.maxZ },
  ];
  const bars = [], pixels = [], signs = [], lots = [];
  for (const b of blocks) {
    out.pads.push({ ...b, y: L.curbH, surface: 'sidewalk' });
    const inner = { minX: b.minX + 3.5, maxX: b.maxX - 3.5, minZ: b.minZ + 3.5, maxZ: b.maxZ - 3.5 };
    const facing = b.maxZ < P.mainZ ? '+z' : '-z';
    for (let x = inner.minX; x < inner.maxX - P.lot[0]; ) {
      const w = Math.min(R(P.lot[0], P.lot[1]), inner.maxX - x), floors = RI(P.floors[0], P.floors[1]);
      if (w < P.lot[0] - 0.5) break;
      const lot = { minX: x, maxX: x + w, minZ: inner.minZ, maxZ: inner.maxZ, floors, color: RI(0, L.buildingColors - 1), balconies: rng() < 0.5 };
      addBuilding(ctx, lot, T, facing);
      const bld = out.buildings[out.buildings.length - 1];
      bld.censored = true;
      lots.push(bld);
      // One or two redaction bars on the street face, at random floors.
      const face = facing === '+z' ? lot.maxZ + 0.08 : lot.minZ - 0.08;
      for (let k = 0, n = RI(1, 2); k < n; k++) bars.push({ x: x + w / 2 + R(-1, 1), z: face, angle: facing === '+z' ? Math.PI / 2 : -Math.PI / 2, y: R(3, Math.max(4, bld.h - 3)), w: w * R(0.55, 0.85), h: R(1.2, 2.2) });
      x += w + P.gap;
    }
    // Pixelated "mosaic" blocks: what used to be benches, kiosks, who knows.
    for (let k = 0; k < 4; k++) {
      // Right by the curb, clear of the pedestrians' walking line.
      const s = R(0.6, 1.0), px = R(b.minX + 2, b.maxX - 2), pz = facing === '+z' ? b.maxZ - 0.25 - s / 2 : b.minZ + 0.25 + s / 2;
      pixels.push({ x: px, z: pz, s });
      solid(px - s / 2, px + s / 2, pz - s / 2, pz + s / 2, s + L.curbH, 'pixels');
    }
  }
  // "[מצונזר]" street signs on poles, at both ends of the main street and on the cross street.
  for (const s of [{ x: 474 - 8, z: P.mainZ + hw + 1.5, angle: 0 }, { x: Rc.minX + 8, z: P.mainZ - hw - 1.5, angle: Math.PI }, { x: P.crossX + hw + 1.5, z: -176, angle: -Math.PI / 2 }]) {
    signs.push(s);
    solid(s.x - 0.12, s.x + 0.12, s.z - 0.12, s.z + 0.12, 3.5, 'sign');
  }
  // The blurred billboard and a "welcome" gate arch over the main street.
  const billboard = { x: 440, z: Rc.minZ + 1.5, w: 12, h: 6 };
  solid(billboard.x - 0.3, billboard.x + 0.3, billboard.z - 0.3, billboard.z + 0.3, 12, 'billboard');
  // Posts right at the curb, so walkers pass behind them.
  const gate = { x: 466, z: P.mainZ, w: P.roadW + 0.9 };
  for (const s of [-1, 1]) solid(gate.x - 0.3, gate.x + 0.3, gate.z + s * (gate.w / 2) - 0.3, gate.z + s * (gate.w / 2) + 0.3, 7, 'gate');
  const hidden = hiddenWorld(P, lots, out);
  out.petahTikva = { rect: Rc, mainZ: P.mainZ, bars: bars.filter((b) => !hidden.volcanoes.some((v) => onFace(v.lot, b))), pixels, signs, billboard, gate, main, cross, ...hidden };
  out.areas.push({ key: 'petahTikva', ...Rc });
}

/** Is redaction bar `b` on lot `l`'s street face? */
const onFace = (l, b) => b.x >= l.minX && b.x <= l.maxX && (Math.abs(b.z - l.maxZ) < 0.2 || Math.abs(b.z - l.minZ) < 0.2);

/**
 * The classified layer (no random numbers: the regions built after this keep their layout).
 * Volcano lots keep their building as an outside-only facade (`swap`: WorldBuilder leaves it to the zone's models);
 * lava runs from each volcano across the sidewalk and along the gutter; dinosaurs roam the two streets,
 * aliens walk the sidewalks (their lines step around the volcanoes), UFOs hover.
 */
function hiddenWorld(P, lots, out) {
  const hw = P.roadW / 2, Rc = P.rect;
  const volcanoes = P.volcanoAt.map(([x, z]) => {
    const lot = lots.reduce((a, b) => (dist(b, x, z) < dist(a, x, z) ? b : a));
    lot.swap = 'volcano'; lot.balconies = false; lot.roof = [];
    const cx = (lot.minX + lot.maxX) / 2, cz = (lot.minZ + lot.maxZ) / 2;
    const r = Math.min(lot.maxX - lot.minX, lot.maxZ - lot.minZ) / 2 + 0.8;
    return { x: cx, z: cz, r, h: P.volcanoH, lot, face: cz < P.mainZ ? lot.maxZ : lot.minZ };
  });
  const lava = [];
  for (const v of volcanoes) {
    const north = v.z < P.mainZ, curb = P.mainZ + (north ? -hw : hw), w = P.lavaW / 2;
    lava.push({ minX: v.x - w, maxX: v.x + w, minZ: Math.min(v.face, curb), maxZ: Math.max(v.face, curb) }); // across the sidewalk
    const gz = curb + (north ? 0.9 : -0.9); // then along the gutter
    lava.push({ minX: Math.max(Rc.minX + 4, v.x - P.gutterLava), maxX: Math.min(Rc.maxX - 4, v.x + P.gutterLava), minZ: gz - 0.45, maxZ: gz + 0.45 });
  }
  // Where dinosaurs may wander: the two streets, inside the zone.
  const roam = [
    { minX: Rc.minX + 4, maxX: Rc.maxX - 4, minZ: P.mainZ - hw + 1.5, maxZ: P.mainZ + hw - 1.5 },
    { minX: P.crossX - hw + 1.5, maxX: P.crossX + hw - 1.5, minZ: Rc.minZ + 2, maxZ: P.mainZ },
  ];
  // Aliens walk 1 m off the building line on both sidewalks, stepping around the volcanoes and the cross street.
  const alienLines = [];
  for (const [z, x0, x1] of [[P.mainZ - hw - 2.5, Rc.minX + 3, P.crossX - hw - 2], [P.mainZ - hw - 2.5, P.crossX + hw + 2, Rc.maxX - 3], [P.mainZ + hw + 2.5, Rc.minX + 3, Rc.maxX - 3]]) {
    let a = x0;
    const cuts = volcanoes.filter((v) => Math.abs(v.z - z) < 12).map((v) => [v.x - v.r - 1, v.x + v.r + 1]).sort((p, q) => p[0] - q[0]);
    for (const [c0, c1] of cuts) { if (c0 - a > 6) alienLines.push({ z, x0: a, x1: c0 }); a = Math.max(a, c1); }
    if (x1 - a > 6) alienLines.push({ z, x0: a, x1 });
  }
  return { volcanoes, lava, roam, alienLines, dinos: P.dinos, aliens: P.aliens, ufos: P.ufos, facades: volcanoes.map((v) => v.lot) };
}

const dist = (b, x, z) => Math.hypot((b.minX + b.maxX) / 2 - x, (b.minZ + b.maxZ) / 2 - z);
