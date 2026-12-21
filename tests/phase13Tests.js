// @ts-check
// Terrain and roads polish: road lines (edge / stop) on the asphalt, guardrails beside the hill highways (off the lanes,
// with gaps where something sits beside the road), talus boulders at the foot of slopes (off roads and water),
// crater props standing on the crater, and smooth ground across the hill roads (no seams for the draped asphalt).
import { buildMap } from '../src/world/mapLayout.js';
import { ROAD_DRESSING } from '../src/world/layout/roadDressing.js';
import { terrainHeight } from '../src/world/terrain.js';
import { Colliders } from '../src/physics/Colliders.js';

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const roadBox = (r) => { const h = r.width / 2; return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h }; };
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase13Tests(test, assert) {
  const L = buildMap();
  const T = (x, z) => terrainHeight(L.terrain, x, z);
  const roads = L.roads.map(roadBox);
  const onSomeRoad = (x, z) => roads.some((r) => inRect(r, x, z));

  test('road lines: highway edge lines and city stop lines lie on the asphalt, the same every build', () => {
    const { edges, stops } = L.roadLines;
    assert(edges.length > 20 && stops.length > 40, `lines placed (${edges.length} edges, ${stops.length} stops)`);
    assert(edges.every((e) => [e.a, e.b, (e.a + e.b) / 2].every((t) => onSomeRoad(e.axis === 'z' ? e.c : t, e.axis === 'z' ? t : e.c))), 'edge lines on a road');
    assert(stops.every((s) => onSomeRoad(s.x, s.z) && Math.abs(T(s.x, s.z)) < 0.05), 'stop lines on flat roads');
    const again = buildMap().roadLines;
    assert(JSON.stringify(again) === JSON.stringify(L.roadLines), 'deterministic');
  });

  test('guardrails: on the hill highways, beside (never on) the lanes, solid and following the slope', () => {
    const rails = L.props.guardrails, G = ROAD_DRESSING.rail;
    const keys = new Set(rails.map((g) => g.road));
    assert(rails.length > 5 && keys.has('route40') && keys.has('highway1Up'), `rails on Route 40 and Highway 1's climb (${[...keys]})`);
    for (const k of ['derechHaYam', 'hanassi']) assert(keys.has(k), `rails on Haifa's climb (${k})`);
    for (const g of rails) {
      const r = L.roads.find((x) => x.key === g.road), off = Math.abs(g.c - r.c);
      assert(off > r.width / 2 && off < r.width / 2 + 1.5, `rail beside ${g.road}, not on it`);
      assert(g.b - g.a >= G.minRun - 1e-6, 'no stubs');
      assert(g.border || L.terrain.some((s) => inRect(s, g.axis === 'z' ? g.c : (g.a + g.b) / 2, g.axis === 'z' ? (g.a + g.b) / 2 : g.c)), 'rails only on the hills');
    }
    const cols = L.colliders.filter((c) => c.tag === 'guardrail');
    assert(cols.length > rails.length, 'rails are solid, piece by piece');
    assert(cols.every((c) => !roads.some((r) => overlaps(r, c))), 'no rail collider on any road');
    assert(cols.every((c) => c.height > Math.max(T(c.minX, c.minZ), T(c.maxX, c.maxZ)) + 0.5), 'rail tops stand above the slope');
    // The overlook beside Route 40 keeps its way in: no rail along it.
    const O = L.ramon.overlook;
    assert(!cols.some((c) => overlaps(c, { minX: O.minX - 6, maxX: O.maxX, minZ: O.minZ, maxZ: O.maxZ })), 'gap at the Ramon overlook');
  });

  test('talus: boulders at the foot of the slopes, inside the hills, off the roads and the water', () => {
    const rocks = L.props.talus;
    const by = (k) => rocks.filter((r) => r.zone === k).length;
    assert(by('bowl') > 40 && by('ridge') > 40 && by('peak') > 10, `talus in the crater, on the ridges and the Hermon (${by('bowl')}/${by('ridge')}/${by('peak')})`);
    assert(rocks.every((r) => L.terrain.some((s) => inRect(s, r.x, r.z))), 'inside a hill zone');
    assert(rocks.every((r) => !roads.some((b) => inRect({ minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 }, r.x, r.z))), 'off the roads');
    assert(rocks.every((r) => !L.water.some((w) => inRect(w, r.x, r.z))), 'not in the water');
  });

  test('crater rocks and acacias stand on the crater, not at rim level', () => {
    const cr = L.ramon.crater;
    const inside = (p) => Math.hypot((p.x - cr.x) / cr.rx, (p.z - cr.z) / cr.rz) < 1;
    const props = [...L.props.rocks, ...L.props.acacias].filter(inside);
    assert(props.length > 20, 'props in the crater');
    assert(props.every((p) => p.y !== undefined && Math.abs(p.y - T(p.x, p.z)) < 0.01), 'each at the crater ground');
  });

  test('hill roads: ground is smooth across and along the asphalt, so the draped strips never tear', () => {
    const col = new Colliders();
    L.pads.forEach((p) => col.addPad(p));
    col.terrain = T;
    const ground = (x, z) => col.groundHeight(x, z);
    let worst = 0;
    for (const r of L.roads) {
      const hw = r.width / 2;
      for (let t = r.min + 1; t < r.max - 1; t += 2) {
        const [x, z] = r.axis === 'z' ? [r.c, t] : [t, r.c];
        if (!L.terrain.some((s) => inRect(s, x, z))) continue;
        // A step (a seam) shows as a kink: the slope changes a lot from one meter to the next. A steady slope is fine.
        const g = (l) => ground(...(r.axis === 'z' ? [r.c + l, t] : [t, r.c + l]));
        for (let l = -hw + 1.1; l < hw - 1.1; l += 1) worst = Math.max(worst, Math.abs(g(l + 1) - 2 * g(l) + g(l - 1)));
      }
    }
    assert(worst < 0.15, `no step across a hill road (worst kink ${worst.toFixed(3)} m)`);
  });
}
