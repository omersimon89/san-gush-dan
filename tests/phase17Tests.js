// @ts-check
// Phase 12: the mountains' height hierarchy measured against Tel Aviv's towers (the Hermon above them all, the Carmel
// and the Jerusalem hills within the tall towers' range), roads that keep their gentle grades, the Bahֳ¡'ֳ­ Gardens'
// terraces and shrine on the Carmel, Jerusalem's southern streets and the Western Wall.
import { buildMap, locationAt } from '../src/world/mapLayout.js';
import { Colliders } from '../src/physics/Colliders.js';
import { terrainHeight, shapeTop } from '../src/world/terrain.js';
import { ELEVATION } from '../src/world/layout/elevation.js';
import { roadEndKind } from '../src/world/layout/roadEnds.js';
import { RoadGraph } from '../src/ai/RoadGraph.js';
import { REGIONS, makeBackground } from '../src/world/regions.js';
import { styleRegion } from '../src/world/buildingStyles.js';
import { landmarkIcons } from '../src/ui/Minimap.js';
import { HE } from '../src/ui/strings.he.js';

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase17Tests(test, assert) {
  const L = buildMap();
  const T = (x, z) => terrainHeight(L.terrain, x, z);
  const world = () => {
    const w = new Colliders();
    L.colliders.forEach((c) => w.addBox(c));
    L.pads.forEach((p) => w.addPad(p));
    w.setBounds(L.bounds.minX, L.bounds.maxX, L.bounds.minZ, L.bounds.maxZ);
    w.terrain = T;
    w.background = makeBackground(L.roads, T);
    return w;
  };
  const shape = (k) => L.terrain.find((s) => s.key === k);
  // Tel Aviv's skyline: every tower's top (the Azrieli trio and the Ayalon's glass towers).
  const tops = (L.towers ?? []).map((t) => (t.y0 ?? 0) + t.h);
  const tallest = Math.max(...tops), tall = tops.filter((h) => h >= ELEVATION.tallTower), lowTall = Math.min(...tall);

  test('elevation: the Hermon stands clearly above Tel Aviv\'s tallest tower', () => {
    assert(tops.length >= 5 && tallest > 150, `the skyline was measured (${tops.length} towers, top ${tallest.toFixed(0)} m)`);
    const H = shapeTop(shape('hermon'), 5);
    assert(H.h > tallest * 1.4, `Hermon ${H.h.toFixed(0)} m vs the tallest tower ${tallest.toFixed(0)} m`);
    for (const k of ['carmelCrest', 'carmel', 'jerusalem']) assert(H.h > shapeTop(shape(k), 5).h * 2, `the Hermon is far above ${k}`);
    assert(H.x <= 700 && H.z >= -1450, 'the summit is inside the map');
  });

  test('elevation: the Carmel crest and the Jerusalem hills sit in the tall towers\' height range', () => {
    for (const k of ['carmelCrest', 'jerusalem']) {
      const top = shapeTop(shape(k), 4).h;
      assert(top >= lowTall && top <= tallest, `${k} ${top.toFixed(0)} m within ${lowTall.toFixed(0)}–${tallest.toFixed(0)} m`);
      assert(top > 6 * 14, `${k} rises far above the plains`);
    }
  });

  test('raised cities: Haifa and Jerusalem stand on their mountains, every street up there', () => {
    const J = ELEVATION.jerusalem.plateau, H = ELEVATION.haifa;
    assert(J >= 85 && J <= 110 && H >= 90 && H <= 125, `plateaus Jerusalem ${J} m, Haifa ${H} m`);
    const on = (keys, y, tol) => keys.forEach((k) => {
      const r = L.roads.find((q) => q.key === k);
      assert(r, `${k} exists`);
      for (let a = r.min + 8; a < r.max - 8; a += 4) {
        const h = r.axis === 'x' ? T(a, r.c) : T(r.c, a);
        assert(Math.abs(h - y) < tol, `${k} at ${a.toFixed(0)}: ${h.toFixed(1)} m, not on the ${y} m plateau`);
      }
    });
    on(['jaffaRoad', 'kingGeorge', 'herzlBlvd'], J, 0.01);
    on(['hebronRoad'], J, 0.01);
    on(['carmelAve', 'haifaUp', 'moriah'], H, 0.01);
    // The old city, the Western Wall's plaza, the gardens' shrine, the Hermon above them all.
    const W = L.westernWall;
    assert(W.base > J - 1, `the Western Wall stands on the plateau (${W.base.toFixed(1)} m)`);
    assert(L.haifaGardens.shrine.y > 40, `the shrine halfway up the gardens (${L.haifaGardens.shrine.y.toFixed(0)} m)`);
    assert(Math.abs(T(-30, -720) - H) < 0.01 && Math.abs(T(416, 0) - J) < 0.01, 'the teleports land up in the cities');
    // The climbs start at sea level and end on top; the old ways across stay at the foot.
    const ends = (k) => { const r = L.roads.find((q) => q.key === k); return r.axis === 'x' ? [T(r.min + 2, r.c), T(r.max - 2, r.c)] : [T(r.c, r.min + 2), T(r.c, r.max - 2)]; };
    const [d0, d1] = ends('derechHaYam'), [n0, n1] = ends('hanassi'), [u0, u1] = ends('highway1Up');
    assert(d0 < 1 && d1 > 50 && n0 > H - 1 && n1 > 50, `Haifa's climb: ${d0.toFixed(0)} → ${d1.toFixed(0)}, ${n1.toFixed(0)} → ${n0.toFixed(0)} m`);
    assert(u0 < 1 && u1 > J - 1, `Highway 1's climb: ${u0.toFixed(0)} → ${u1.toFixed(0)} m`);
    for (const k of ['route70', 'kinneretRd', 'highway1North', 'highway1Link', 'highway1East', 'hanamal']) {
      const [a, b] = ends(k);
      assert(a < 1 && b < 1, `${k} stays at the foot`);
    }
    // Buildings, trees and lamps up there stand on the new ground (bases follow the terrain).
    const city = L.buildings.filter((b) => b.minX > 392 && b.maxX < 440 && b.minZ > -82 && b.maxZ < 82);
    assert(city.length > 6 && city.every((b) => Math.abs((b.base ?? 0) - J) < 0.5), 'the old city\'s houses on the plateau');
    const haifa = L.buildings.filter((b) => b.minX >= -40 && b.maxX < 40 && b.minZ > -880 && b.maxZ < -700);
    assert(haifa.length > 6 && haifa.every((b) => Math.abs((b.base ?? 0) - H) < 0.5), 'Haifa\'s houses up on the Carmel');
    for (const k of ['derechHaYam', 'hanassi', 'carmelAve', 'kinneretRd', 'highway1Up', 'herzlBlvd', 'kingGeorge', 'highway1North']) assert(HE.streets[k], `${k} is named`);
  });

  test('elevation: roads keep gentle grades, and nothing old moved', () => {
    // The city climbs keep to ~0.3 (one meter up in three or more); the older hill roads keep the grades they had.
    const limit = { derechHaYam: 0.31, hanassi: 0.31, highway1Up: 0.31, haifaUp: 0.05,hermonRoad: 0.23, route40: 0.46, hermonBaseRoad: 0.21, netanyaBeach: 0.41 };
    for (const r of L.roads) {
      let worst = 0;
      for (let a = r.min; a < r.max - 2; a += 2) {
        const h0 = r.axis === 'x' ? T(a, r.c) : T(r.c, a), h1 = r.axis === 'x' ? T(a + 2, r.c) : T(r.c, a + 2);
        worst = Math.max(worst, Math.abs(h1 - h0) / 2);
      }
      assert(worst <= (limit[r.key] ?? 0.15), `${r.key}: grade ${worst.toFixed(2)}`);
    }
    // The ski area stays on the old shoulder: the lift's stations, the lodge, the sled run.
    assert(Math.abs(T(368, -1196) - 48.3) < 0.5 && Math.abs(T(462, -1132) - 74.8) < 0.5, 'the lift stations kept their heights');
    assert(Math.abs(T(351, -1211) - 40.2) < 0.5, 'the lodge kept its height');
  });

  test('Bahֳ¡\'ֳ­ Gardens: flat terraces stepping up the Carmel on one axis, a stair, the golden-domed shrine', () => {
    const G = L.haifaGardens;
    assert(G && G.levels.length >= 11, 'the gardens and their terraces exist');
    for (let k = 1; k < G.levels.length; k++) assert(G.levels[k] > G.levels[k - 1] + 0.5, `terrace ${k} is above terrace ${k - 1}`);
    const W = world();
    for (let k = 0; k < G.levels.length; k++) {
      const x0 = G.edges[k] + 0.5, x1 = G.edges[k + 1] - G.riser - 0.5;
      if (x1 <= x0) continue;
      for (const z of [G.rect.minZ + 6, G.rect.maxZ - 6]) assert(Math.abs(T(x0, z) - T(x1, z)) < 0.01, `terrace ${k} is flat`);
    }
    // Symmetry across the axis, and the stair climbs the axis without a cliff.
    for (const x of [-110, -70, -50]) assert(Math.abs(T(x, G.axisZ - 15) - T(x, G.axisZ + 15)) < 0.01, `mirrored at x ${x}`);
    let prev = T(G.edges[0], G.axisZ);
    for (let x = G.edges[0] + 1; x < G.edges[G.edges.length - 1]; x += 1) {
      const h = T(x, G.axisZ);
      // A steep flight now that the city is 100 m up (~2 m per meter at most), but never a jump or a drop.
      assert(h - prev < 2.2 && h >= prev - 0.01, `the stair rises smoothly at x ${x}`);
      prev = h;
    }
    // The shrine on its terrace, solid, and taller than the terraces around it.
    const S = G.shrine;
    assert(S.x > G.edges[G.whole] && S.x < G.edges[G.whole + 1], 'the shrine is on the middle terrace');
    assert(L.colliders.some((c) => c.tag === 'shrine' && c.height > S.y + 12), 'the shrine is solid and tall');
    assert(W.resolveCircle(S.x, S.z, 0.5, W.groundHeight(S.x, S.z)).hit, 'you can\'t walk through it');
    assert(locationAt(L, S.x + S.base / 2 + 1, S.z).key === 'bahaiShrine', 'the place is named');
  });

  test('Jerusalem: bigger city along the ridge, Hebron Road joined, the Western Wall facing its plaza', () => {
    const hebron = L.roads.find((r) => r.key === 'hebronRoad');
    assert(hebron && HE.streets.hebronRoad, 'Hebron Road exists and is named');
    for (const side of ['min', 'max']) assert(roadEndKind(L, hebron, side) !== 'open', `Hebron Road's ${side} end is not open`);
    // Hebron Road runs on south to שדרות הרצל, the top of Highway 1's climb: the city has two ways in.
    const g = new RoadGraph(L), id = (n) => n.id ?? g.nodes.indexOf(n), a = g.nearestNode(416, 324), b = g.nearestNode(330, 4);
    assert(Math.abs(a.x - 416) < 2 && a.z > 300, 'a node where Hebron Road meets Herzl Boulevard');
    assert(g.path(id(a), id(b)).length > 1, 'Hebron Road → Herzl Blvd → Highway 1\'s climb → Highway 1 is connected');
    const c = g.nearestNode(368, -120), d = g.nearestNode(540, 0);
    assert(g.path(id(c), id(d)).length > 1, 'Highway 1 goes on round the mountain to the Dead Sea');
    const south = L.buildings.filter((q) => (q.minZ + q.maxZ) / 2 > 82 && (q.minZ + q.maxZ) / 2 < 192 && q.minX > 376 && q.maxX < 478);
    assert(south.length >= 8, `new stone houses south of the wall (${south.length})`);
    assert(south.every((q) => styleRegion((q.minX + q.maxX) / 2, (q.minZ + q.maxZ) / 2) === 'jerusalem'), 'they are Jerusalem stone');
    const Wl = L.westernWall, A = Wl.wall, P = Wl.plaza;
    assert(A.h >= 15 && A.maxZ - A.minZ >= 50, 'the wall is tall and long');
    assert(Math.abs(P.maxX - A.minX) < 0.5 && P.maxZ - P.minZ >= 45, 'the plaza lies right in front of the wall');
    assert(L.colliders.some((c) => c.tag === 'westernWall' && c.abs && c.height >= Wl.base + 15), 'the wall is solid');
    const W = world();
    assert(W.surfaceAt((P.minX + P.maxX) / 2 + 6, (P.minZ + P.maxZ) / 2 + 8) === 'plaza', 'stone paving');
    assert(W.groundHeight(P.minX + 0.5, 110) > W.groundHeight(P.maxX - 2, 110) + 0.4, 'steps down from the street to the plaza');
    assert(Math.hypot(A.minX - 440, (A.minZ + A.maxZ) / 2 - (-82)) < 220, 'next to the old city');
    for (const k of ['westernWall', 'westernWallPlaza', 'mountZion']) assert(HE.areas[k], `${k} is named`);
    assert(locationAt(L, 440, 100).key === 'westernWallPlaza', 'the plaza is named where you stand');
  });

  test('maps: icons and labels for the gardens, the Western Wall, the Hermon summit and the expanded Jerusalem', () => {
    const icons = landmarkIcons(L).map((m) => m.icon);
    for (const k of ['gardens', 'wall', 'summit']) assert(icons.includes(k), `${k} icon`);
    for (const k of ['bahaiGardens', 'westernWall']) assert(REGIONS.some((r) => r.key === k) && HE.regions[k], `${k}: teleport + big-map label`);
    assert(HE.areas.carmelCrest && HE.areas.jerusalemHills && HE.areas.bahaiGardens, 'the hills and the gardens are named');
    assert(locationAt(L, -10, -1165).key === 'carmelCrest', 'the Carmel crest is named on the HUD');
    assert(locationAt(L, 432, 400).key === 'jerusalemHills', 'the Jerusalem hills are named on the HUD');
  });
}
