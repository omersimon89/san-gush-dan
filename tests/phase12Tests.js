// @ts-check
// The graphics upgrade: building styles per region (deterministic, varied, footprints unchanged), setback penthouses,
// street details (traffic lights, bus stops, bollards) on sidewalks and off the lanes, and the quality / dusk settings.
import { buildMap } from '../src/world/mapLayout.js';
import { styleFor, penthouseRect, lotHash, styleRegion, BUILDING_STYLE } from '../src/world/buildingStyles.js';
import { GRAPHICS, nextQuality, duskLevel } from '../src/data/graphics.js';
import { LAYOUT } from '../src/world/mapLayout.js';
import { HE } from '../src/ui/strings.he.js';

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase12Tests(test, assert) {
  const L = buildMap();
  const fH = LAYOUT.floorH;
  const all = L.buildings.filter((b) => !b.swap).map((b) => ({ b, s: styleFor(b, fH) }));
  const at = (key) => all.filter(({ b }) => styleRegion((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) === key);

  test('building styles follow the region: Bauhaus / 70s / modern in Tel Aviv, stone + brick in Haifa, ochre + Brutalist in Be\'er Sheva', () => {
    const tlv = at('telAviv'), haifa = [...at('haifaLower'), ...at('carmel')], bs = at('beersheva');
    assert(tlv.length > 50 && haifa.length > 20 && bs.length > 10, 'every region has buildings');
    assert(tlv.every(({ s }) => ['bauhaus', 'block70s', 'modern'].includes(s.style)), 'Tel Aviv styles only in Tel Aviv');
    assert(tlv.filter(({ s }) => s.style === 'bauhaus').length > tlv.length * 0.3, 'the White City is mostly Bauhaus');
    assert(haifa.every(({ s }) => ['haifaStone', 'brick', 'block70s'].includes(s.style)) && haifa.some(({ s }) => s.style === 'brick'), 'Haifa: stone, the port in brick');
    assert(bs.filter(({ b }) => b.color === 6).every(({ s }) => s.style === 'brutalist'), 'the campus is Brutalist concrete');
    assert(bs.some(({ s }) => s.style === 'ochre' && (s.arcade || s.pergola)), 'the old city has arcades / pergolas');
    assert(tlv.some(({ s }) => s.pilotis) && tlv.some(({ s }) => s.balcony === 'curved') && tlv.some(({ s }) => s.shop), 'pilotis, curved balconies and shops exist');
  });

  test('styles are deterministic and neighbors are not clones', () => {
    const again = buildMap().buildings.filter((b) => !b.swap).map((b) => JSON.stringify(styleFor(b, fH)));
    assert(all.every(({ s }, i) => JSON.stringify(s) === again[i]), 'same seed, same styles');
    const sig = ({ s }) => [s.style, s.tint, s.balcony, s.pilotis, s.shop, s.penthouse, s.uShift, s.vShift].join('|');
    const tlv = at('telAviv').sort((a, c) => a.b.minX - c.b.minX || a.b.minZ - c.b.minZ);
    let same = 0;
    for (let i = 1; i < tlv.length; i++) if (sig(tlv[i]) === sig(tlv[i - 1])) same++;
    assert(same < tlv.length * 0.05, `neighbors identical: ${same}`);
    assert(new Set(tlv.map(sig)).size > tlv.length * 0.6, 'plenty of distinct combinations');
    const h = [lotHash(1, 2), lotHash(1, 2, 1), lotHash(3.5, -7)];
    assert(h.every((v) => v >= 0 && v < 1) && h[0] === lotHash(1, 2) && h[0] !== h[1], 'lotHash is a stable 0..1 hash');
  });

  test('penthouses sit inside the footprint; ground-floor features only on flat lots', () => {
    for (const { b, s } of all) {
      const p = penthouseRect(b, s);
      if (p) assert(p.minX >= b.minX && p.maxX <= b.maxX && p.minZ >= b.minZ && p.maxZ <= b.maxZ && p.maxX - p.minX > 3, 'penthouse inside');
      if (s.pilotis || s.shop || s.arcade) assert(s.slope < BUILDING_STYLE.slopeLimit, 'no shopfront buried in a hillside');
      if (s.pitched) assert(!s.penthouse && s.tanks === 0, 'tile roofs carry no roof gear');
    }
  });

  test('street details: traffic lights, bus stops and bollards stand on sidewalks, off every road', () => {
    const P = L.props;
    assert(P.trafficLights.length > 20 && P.busStops.length > 5 && P.bollards.length > 40, 'details placed');
    const onRoad = (x, z) => L.roads.some((r) => {
      const across = r.axis === 'z' ? x : z, along = r.axis === 'z' ? z : x;
      return Math.abs(across - r.c) < r.width / 2 && along > r.min && along < r.max;
    });
    for (const it of [...P.trafficLights, ...P.busStops, ...P.bollards]) assert(!onRoad(it.x, it.z), `detail on a road at ${it.x},${it.z}`);
    const tags = new Set(L.colliders.map((c) => c.tag));
    assert(tags.has('trafficLight') && tags.has('busStop') && tags.has('bollard'), 'details are solid');
  });

  test('graphics settings: quality levels scale up, O cycles them, dusk lights follow the mood', () => {
    const Q = GRAPHICS.levels.map((k) => GRAPHICS.quality[k]);
    for (let i = 1; i < Q.length; i++) assert(Q[i].shadowMap >= Q[i - 1].shadowMap && Q[i].pixelRatio >= Q[i - 1].pixelRatio, 'levels grow');
    assert(!Q[0].bloom && Q[Q.length - 1].bloom, 'low has no bloom, high has it');
    let q = GRAPHICS.defaultQuality; const seen = new Set();
    for (let i = 0; i < 3; i++) { q = nextQuality(q); seen.add(q); }
    assert(seen.size === 3 && q === GRAPHICS.defaultQuality, 'O visits every level and wraps');
    assert(duskLevel(0, 0, 0) === 0 && duskLevel(1, 0, 0) === 1 && duskLevel(0, 1, 0) > 0 && duskLevel(0, 0, 1) > 0, 'dusk level');
    for (const k of GRAPHICS.levels) assert(typeof HE.toasts.quality[k] === 'string', `toast for ${k}`);
    assert(HE.world.shopSigns.length >= BUILDING_STYLE.signs, 'a Hebrew sign for every atlas row');
  });
}
