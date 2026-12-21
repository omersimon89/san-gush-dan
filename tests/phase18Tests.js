// @ts-check
// The Hermon cable car: a lower station by the ski lodge, a summit station by the 285 m peak, pylons that stand on the
// slope with the cabins clear of it, the two-cabin shuttle (board → ride → step off at the top), teleports, strings, map icon.
import { buildMap } from '../src/world/mapLayout.js';
import { Colliders } from '../src/physics/Colliders.js';
import { terrainHeight, shapeTop } from '../src/world/terrain.js';
import { CABLE_CAR, trackPoint, trackLengths } from '../src/world/layout/cableCar.js';
import { Shuttle } from '../src/systems/cableShuttle.js';
import { REGIONS, makeBackground } from '../src/world/regions.js';
import { landmarkIcons } from '../src/ui/Minimap.js';
import { HE } from '../src/ui/strings.he.js';

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase18Tests(test, assert) {
  const L = buildMap(), C = L.cableCar;
  const T = (x, z) => terrainHeight(L.terrain, x, z);
  const W = new Colliders();
  L.colliders.forEach((c) => W.addBox(c));
  L.pads.forEach((p) => W.addPad(p));
  W.setBounds(L.bounds.minX, L.bounds.maxX, L.bounds.minZ, L.bounds.maxZ);
  W.terrain = T;
  W.background = makeBackground(L.roads, T);
  const peak = shapeTop(L.terrain.find((s) => s.key === 'hermon'), 5);
  const lodge = L.colliders.find((c) => c.tag === 'lodge') ?? { minX: 340, maxX: 362, minZ: -1222, maxZ: -1200 };
  const mid = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });

  test('cable car: a lower station by the ski area and a summit station by the 285 m peak', () => {
    assert(C && C.pylons.length >= 5, 'the cable car is laid out with its pylons');
    const lo = mid(C.lower), up = mid(C.upper), lg = mid(lodge);
    assert(Math.hypot(lo.x - lg.x, lo.z - lg.z) < 70, `the lower station is by the lodge (${Math.hypot(lo.x - lg.x, lo.z - lg.z).toFixed(0)} m)`);
    assert(Math.hypot(up.x - peak.x, up.z - peak.z) < 25, `the summit station is by the peak (${Math.hypot(up.x - peak.x, up.z - peak.z).toFixed(0)} m)`);
    assert(peak.h > 280 && C.upper.base > 265, `the summit station stands high up (${C.upper.base.toFixed(0)} m, peak ${peak.h.toFixed(0)} m)`);
    const top = W.groundHeight(C.board.upper.x, C.board.upper.z);
    assert(top > 280, `you step off at ${top.toFixed(0)} m`);
    assert(C.board.upper.x >= C.deck.minX && C.board.upper.x <= C.deck.maxX && C.board.upper.z >= C.deck.minZ && C.board.upper.z <= C.deck.maxZ, 'onto the viewing deck');
  });

  test('cable car: stations stand on the slope (not buried, not floating) and their doors are walkable', () => {
    for (const [k, s, a] of [['lower', C.lower, C.anchors[0]], ['upper', C.upper, C.anchors[1]]]) {
      const corners = [[s.minX, s.minZ], [s.maxX, s.minZ], [s.minX, s.maxZ], [s.maxX, s.maxZ]].map(([x, z]) => T(x, z));
      assert(Math.abs(s.base - Math.min(...corners)) < 0.01, `${k}: stands from its lowest corner`);
      assert(s.base + s.h > Math.max(...corners) + 2, `${k}: rises well out of the slope`);
      assert(s.base + s.h > a.y, `${k}: the cable enters the station hall (${a.y.toFixed(1)} under the roof ${(s.base + s.h).toFixed(1)})`);
      const floor = a.y - C.hang - C.cabin.h, ground = T(a.x, a.z);
      assert(floor >= ground && floor < ground + 2, `${k}: a docked cabin's floor is just above the ground (${(floor - ground).toFixed(2)} m)`);
      const b = C.board[k], gy = W.groundHeight(b.x, b.z);
      assert(!W.resolveCircle(b.x, b.z, 0.5, gy).hit, `${k}: the boarding spot is free to stand on`);
      assert(Math.hypot(b.x - a.x, b.z - a.z) < 40, `${k}: the boarding spot is at the station`);
    }
  });

  test('cable car: pylons stand on the ground and the cabins clear the slope all the way', () => {
    for (const p of C.pylons) {
      assert(Math.abs(p.ground - T(p.x, p.z)) < 0.01, `a pylon at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) stands on the ground`);
      assert(p.h >= CABLE_CAR.minPylon - 0.01 && p.h < 60, `pylon height ${p.h.toFixed(1)} m`);
      const box = L.colliders.find((c) => c.tag === 'pylon' && Math.abs((c.minX + c.maxX) / 2 - p.x) < 0.01 && Math.abs((c.minZ + c.maxZ) / 2 - p.z) < 0.01);
      assert(box && box.abs && Math.abs(box.height - p.top) < 0.01, 'and is solid up to its top');
    }
    for (const tr of C.tracks) {
      const len = trackLengths(tr).at(-1);
      let worst = Infinity, worstMid = Infinity;
      for (let i = 0; i <= 200; i++) {
        const u = i / 200, q = trackPoint(tr, u), clear = q.y - C.hang - C.cabin.h - T(q.x, q.z);
        worst = Math.min(worst, clear);
        if (u * len > CABLE_CAR.dock && (1 - u) * len > CABLE_CAR.dock) worstMid = Math.min(worstMid, clear);
      }
      assert(worst > -0.05, `a hanging cabin never touches the slope (worst ${worst.toFixed(2)} m)`);
      assert(worstMid >= CABLE_CAR.clearance - 0.3, `and clears it by ≥ ${CABLE_CAR.clearance} m between the stations (${worstMid.toFixed(2)} m)`);
    }
  });

  test('cable car: pylons and stations stay off the roads and other solid things', () => {
    const own = new Set(['pylon', 'cableStation', 'railing']);
    const ours = L.colliders.filter((c) => own.has(c.tag));
    const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;
    for (const c of ours) {
      const road = L.roads.find((r) => overlap(c, r, 1));
      assert(!road, `${c.tag} at (${c.minX.toFixed(0)}, ${c.minZ.toFixed(0)}) is off the roads${road ? ` (on ${road.name ?? road.id})` : ''}`);
      const other = L.colliders.find((o) => !own.has(o.tag) && overlap(c, o));
      assert(!other, `${c.tag} at (${c.minX.toFixed(0)}, ${c.minZ.toFixed(0)}) overlaps nothing${other ? ` (a ${other.tag})` : ''}`);
    }
  });

  test('cable car: the shuttle boards, rides smoothly to the summit and arrives on time', () => {
    const S = new Shuttle(trackLengths(C.tracks[0]).at(-1));
    assert(S.cabinAt('lower') === 0 && S.cabinAt('upper') === 1, 'cabins wait one at each station');
    assert(S.depart() && S.state === 'move' && S.cabinAt('lower') === -1, 'boarding sends them off');
    let t = 0, prev = 0, maxV = 0, maxJump = 0;
    while (!S.arrived && t < 120) {
      S.step(1 / 60); t += 1 / 60;
      assert(S.u >= prev - 1e-9, 'it only climbs');
      maxJump = Math.max(maxJump, S.u - prev);
      prev = S.u;
      maxV = Math.max(maxV, S.speed());
      assert(Math.abs(S.posOf(0) + S.posOf(1) - 1) < 1e-9, 'the cabins stay opposite');
    }
    assert(S.arrived && Math.abs(t - S.duration) < 0.05, `arrives in ${t.toFixed(1)} s (expected ${S.duration.toFixed(1)})`);
    assert(S.u === 1 && S.state === 'rest' && S.cabinAt('upper') === 0, 'the boarded cabin rests at the summit');
    assert(maxV <= S.cfg.speed + 1e-6 && t > 15 && t < 60, `a calm ride (≤ ${maxV.toFixed(1)} m/s)`);
    assert(maxJump * S.length < S.cfg.speed / 60 + 1e-6, 'no jumps along the cable');
    // The rider's place on arrival: the summit station's dock, then the deck.
    const end = trackPoint(C.tracks[0], 1), floor = end.y - C.hang - C.cabin.h;
    assert(Math.hypot(end.x - C.anchors[1].x, end.z - C.anchors[1].z) < CABLE_CAR.track + 0.01 && floor > 275, `docks at the top at ${floor.toFixed(0)} m`);
    // Left alone, it waits, then crosses back by itself.
    for (let i = 0; i < 60 * (S.cfg.wait + 1); i++) S.step(1 / 60);
    assert(S.state === 'move' && S.u < 1, 'idle cabins cross again on their own');
  });

  test('cable car: teleports, map icon and Hebrew text', () => {
    for (const k of ['hermonCableCar', 'hermonPeak']) {
      const r = REGIONS.find((x) => x.key === k);
      assert(r && HE.regions[k], `${k}: a teleport with a name`);
      const gy = W.groundHeight(r.tp.x, r.tp.z);
      assert(!W.resolveCircle(r.tp.x, r.tp.z, 0.6, gy).hit, `${k}: the teleport spot is clear`);
    }
    assert(W.groundHeight(REGIONS.find((x) => x.key === 'hermonPeak').tp.x, REGIONS.find((x) => x.key === 'hermonPeak').tp.z) > 280, 'the peak teleport is on top');
    assert(landmarkIcons(L).some((m) => m.icon === 'cable'), 'a 🚡 on the map');
    const H = HE.cableCar;
    for (const k of ['promptUp', 'promptDown', 'promptWait', 'promptRide', 'arriveTop', 'arriveBottom', 'wanted', 'inVehicle']) assert(typeof H[k] === 'string' && H[k].length > 3, `text: ${k}`);
    assert(H.boardUp.length && H.noExit.length && HE.vehicles.cableCar && HE.areas.cableCarTop && HE.world.cableCarSign, 'the rest of the text');
    assert(!/[<>]/.test(H.promptRide + H.promptWait + H.arriveTop), 'plain-text prompts and toasts (no markup)');
  });
}
