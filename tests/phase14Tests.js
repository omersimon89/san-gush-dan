// @ts-check
// Map expansion: the wider bounds, the Sharon and Shfela towns and their landmarks, Route 90 from the Dead Sea to the
// Hermon road, the road south to Be'er Sheva, the western Negev's points of interest, and the countryside fill
// (trees, rocks and small hills everywhere, but never on a road, a spawn or a landmark).
import { buildMap, locationAt } from '../src/world/mapLayout.js';
import { REGIONS } from '../src/world/regions.js';
import { RoadGraph } from '../src/ai/RoadGraph.js';
import { HE } from '../src/ui/strings.he.js';

const roadBox = (r, pad = 0) => { const h = r.width / 2 + pad; return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min - pad, maxZ: r.max + pad } : { minX: r.min - pad, maxX: r.max + pad, minZ: r.c - h, maxZ: r.c + h }; };
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase14Tests(test, assert) {
  const L = buildMap();

  test('expansion: the map reaches further north and south, and the old map is where it was', () => {
    const B = L.bounds;
    assert(B.minZ <= -1450 && B.maxZ >= 1450, `bounds z ${B.minZ}..${B.maxZ}`);
    for (const k of ['telAvivCenter', 'haifa', 'hermon', 'eilat', 'beerSheva']) {
      const r = REGIONS.find((q) => q.key === k);
      assert(!r || (r.tp.z > -1250 && r.tp.z < 1250), `${k} kept its place`);
    }
    for (const w of L.water) assert(w.minZ >= B.minZ - 1 && w.maxZ <= B.maxZ + 1, 'water inside the map');
  });

  test('expansion: every new town and stop has a place, a teleport, a Hebrew name and its landmark', () => {
    const keys = ['herzliya', 'kfarSaba', 'raanana', 'netanya', 'hadera', 'caesarea', 'route90North', 'rishon', 'rehovot', 'ashdod', 'pundak', 'desertCamp', 'dunes', 'observatory'];
    for (const k of keys) {
      const r = REGIONS.find((q) => q.key === k);
      assert(r, `region ${k}`);
      assert(HE.regions[k], `Hebrew name for ${k}`);
    }
    const S = L.sharon, F = L.shfela, N = L.negev;
    assert(S.marina.docks.length >= 2 && L.resort.boats.filter((b) => inRect(S.marina.plaza, b.x, b.z) || (b.x < -255 && b.z > -280 && b.z < -200)).length >= 6, 'Herzliya marina: docks + yachts');
    assert(S.raanana.park && L.water.some((w) => inRect(S.raanana.park, (w.minX + w.maxX) / 2, (w.minZ + w.maxZ) / 2)), "Ra'anana park lake");
    assert(S.netanya.fountain && S.netanya.promenade, 'Netanya fountain + cliff promenade');
    assert(S.hadera.chimneys.length === 4 && S.hadera.chimneys.every((c) => c.h > 60), 'Hadera chimneys, tall enough to see from afar');
    assert(S.caesarea.aqueduct && S.caesarea.theater && L.colliders.some((c) => c.tag === 'arch') && L.colliders.some((c) => c.tag === 'seats'), 'Caesarea aqueduct + theater');
    assert(F.cinema && F.cars.length > 10, 'Rishon: Cinema City + its parking lot');
    assert(F.campus.tower && F.campus.dome, 'Rehovot science campus');
    assert(L.cranes.filter((c) => c.z > 300).length === 2, 'Ashdod port cranes');
    assert(F.pundak && F.trucks.length >= 3, 'Pundak + trucks');
    assert(N.tents.length >= 3 && N.camels.length >= 3 && N.observatory && N.jumps.length >= 3, 'camp, observatory, dune jumps');
    assert(L.stops.some((s) => s.key === 'pundakStop'), 'the Pundak is a gas station');
    for (const [x, z, a] of [[-90, 360, 'cinemaCity'], [-212, -620, 'caesareaTheater'], [-214, -505, 'haderaPlant']]) {
      const loc = locationAt(L, x, z);
      assert(loc.key === a, `${a} has a location name (${JSON.stringify(loc)})`);
    }
    for (const a of L.areas) assert(HE.areas[a.key] || HE.streets[a.key], `area ${a.key} has a Hebrew name`);
    for (const r of L.roads) assert(HE.streets[r.key], `road ${r.key} has a Hebrew name`);
  });

  test('expansion: Route 90 runs on from the Dead Sea to the Hermon road, and Route 40 to Be\'er Sheva', () => {
    const g = new RoadGraph(L);
    const dead = g.nearestNode(540, -60), hermon = g.nearestNode(330, -860);
    assert(Math.hypot(hermon.x - 330, hermon.z + 860) < 2, 'a junction at the Hermon road');
    const p = g.path(dead.id ?? g.nodes.indexOf(dead), hermon.id ?? g.nodes.indexOf(hermon));
    assert(p.length > 1, 'Dead Sea → Hermon is connected');
    assert(p.some((i) => Math.abs(g.nodes[i].x - 672) < 1), 'by the eastern border (x 672)');
    const tlv = g.nearestNode(0, 0), bs = g.nearestNode(190, 500);
    assert(g.path(tlv.id ?? g.nodes.indexOf(tlv), bs.id ?? g.nodes.indexOf(bs)).length > 1, "Tel Aviv → Be'er Sheva connected");
    assert(L.props.guardrails.some((r) => r.road === 'route90N'), 'Route 90 north has a guardrail');
    assert(L.highwaySigns.filter((s) => s.z < -150 || s.z > 250).length >= 4, 'new highway signs');
  });

  test('expansion: the countryside is filled, but never on roads, spawns or landmarks', () => {
    const N = L.nature, all = Object.values(N).flat();
    assert(all.length > 5000, `nature items ${all.length}`);
    for (const k of ['tree', 'olive', 'bush', 'cactus', 'scrub', 'boulder', 'acacia']) assert(N[k].length > 50, `${k} ${N[k].length}`);
    const roads = L.roads.map((r) => roadBox(r, 2));
    const bad = all.filter((it) => roads.some((r) => inRect(r, it.x, it.z)));
    assert(bad.length === 0, `on a road: ${bad.slice(0, 3).map((b) => `${b.x.toFixed(0)},${b.z.toFixed(0)}`).join(' ')}`);
    for (const r of REGIONS) assert(!all.some((it) => Math.hypot(it.x - r.tp.x, it.z - r.tp.z) < 4), `teleport ${r.key} clear`);
    const camp = { minX: L.negev.fire.x - 30, maxX: L.negev.fire.x + 30, minZ: L.negev.fire.z - 25, maxZ: L.negev.fire.z + 25 };
    const marks = [L.sharon.netanya.square, L.shfela.cinema, L.sharon.hadera.plant, camp];
    for (const m of marks) assert(!all.some((it) => inRect(m, it.x, it.z)), 'landmarks clear');
    const mounds = L.terrain.filter((s) => s.mound);
    assert(mounds.length > 50, `small hills ${mounds.length}`);
    for (const s of mounds) assert(!L.roads.some((r) => { const b = roadBox(r, 1); return s.minX < b.maxX && s.maxX > b.minX && s.minZ < b.maxZ && s.maxZ > b.minZ; }), 'hills never under a road');
    // Every biome gets its own: desert has no olive trees, the green north has no cacti.
    assert(!N.cactus.some((c) => c.z < -200), 'cacti stay in the south');
    assert(!N.olive.some((o) => o.z > 520), 'olives stay out of the deep desert');
  });
}
