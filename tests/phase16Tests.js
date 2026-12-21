// @ts-check
// Visual realism: the PBR surface data (tiles, roughness, palettes), the local-texture manifest (only known surfaces /
// slots / safe file names), the desert → gravel biome line, Jerusalem's stone city, the fog's depth (gameplay clear,
// mountains hazy), and the reference-photo palette sampler (tools/paletteSample.js). The three.js side (render/pbrSurfaces.js)
// is checked in the game: window.__game + surfaceStats().
import { SURFACES, SLOTS, BIOMES, PALETTE_SOURCES, parseManifest, isColorSlot, TEXTURE_DIR, MANIFEST } from '../src/data/surfaces.js';
import { GRAPHICS } from '../src/data/graphics.js';
import { styleFor, styleRegion } from '../src/world/buildingStyles.js';
import { buildMap } from '../src/world/mapLayout.js';
import { dominantColors, paletteFor, lum } from '../tools/paletteSample.js';

const HEX = /^#[0-9a-f]{6}$/i;
/** Generators each surface may name: textures.js (asphalt / pavers / plaza) or surfaceTextures.js (the rest). */
const GENERATORS = ['asphalt', 'pavers', 'plaza', 'jerusalemStone', 'grass', 'soil', 'sand', 'gravel'];

/** @param {(name:string, fn:() => void | Promise<void>) => void} test @param {(c:any, m:string) => void} assert */
export function phase16Tests(test, assert) {
  test('PBR surfaces: every core surface is specified, physically sane and drawable', () => {
    for (const k of ['asphalt', 'sidewalk', 'plaza', 'jerusalemStone', 'grass', 'soil', 'sand', 'gravel']) assert(SURFACES[k], `surface ${k} exists`);
    for (const [k, s] of Object.entries(SURFACES)) {
      assert(s.tile > 0 && s.tile <= 20, `${k}: tile in meters`);
      assert(s.roughness >= 0 && s.roughness <= 1 && s.metalness >= 0 && s.metalness <= 1, `${k}: roughness / metalness in 0..1`);
      assert(s.metalness === 0, `${k}: ground and stone are dielectric`);
      assert(s.env >= 0 && s.env <= 0.3, `${k}: matte surfaces reflect the sky only faintly`);
      assert(s.bumpScale > 0 && s.bumpScale < 3, `${k}: bump depth`);
      assert(GENERATORS.includes(s.generator), `${k}: known generator`);
      if (s.palette) for (const [p, c] of Object.entries(s.palette)) assert(HEX.test(c), `${k}.${p} is a hex color`);
    }
    for (const k of Object.keys(PALETTE_SOURCES)) assert(SURFACES[k]?.palette, `palette source for a surface with a palette (${k})`);
    const L = (c) => { const n = parseInt(c.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
    const J = SURFACES.jerusalemStone.palette;
    assert(L(J.light) > L(J.base) && L(J.base) > L(J.dark), 'Jerusalem stone: light > base > dark');
    const G = SURFACES.gravel.palette;
    assert(L(G.pebble) < L(G.base) - 60, 'Negev gravel: dark varnished pebbles on pale grit');
  });

  test('Texture overrides: the manifest keeps only known surfaces, slots and safe files', () => {
    assert(MANIFEST.startsWith(TEXTURE_DIR) && TEXTURE_DIR === 'assets/textures/', 'overrides live in assets/textures/');
    const m = parseManifest({
      asphalt: { map: 'asphalt_color.jpg', roughnessMap: 'sub/asphalt_rough.png', bogus: 'x.png' },
      jerusalemStone: { normalMap: 'stone_n.webp', bumpMap: '../secret.png' },
      sand: { map: 'http://evil.example/x.jpg' },
      lava: { map: 'lava.jpg' },
      grass: 'not-an-object',
    });
    assert(m.asphalt.map === 'assets/textures/asphalt_color.jpg' && m.asphalt.roughnessMap === 'assets/textures/sub/asphalt_rough.png', 'listed files resolve inside the folder');
    assert(!('bogus' in m.asphalt), 'unknown slots dropped');
    assert(m.jerusalemStone.normalMap && !m.jerusalemStone.bumpMap, 'no path traversal');
    assert(!m.sand && !m.lava && !m.grass, 'no URLs, unknown surfaces or bad entries');
    assert(Object.keys(parseManifest(null)).length === 0 && Object.keys(parseManifest([])).length === 0, 'empty / junk manifests are harmless');
    assert(isColorSlot('map') && SLOTS.filter(isColorSlot).length === 1, 'only the color map is sRGB');
  });

  test('Texture overrides: the shipped manifest parses and names only files that exist', async () => {
    const res = await fetch('../' + MANIFEST, { cache: 'no-store' });
    assert(res.ok, 'assets/textures/manifest.json is served');
    const entries = parseManifest(await res.json());
    for (const slots of Object.values(entries)) for (const url of Object.values(slots)) {
      const r = await fetch('../' + url, { method: 'HEAD', cache: 'no-store' });
      assert(r.ok, `listed texture exists: ${url}`);
    }
  });

  test('Biomes and Jerusalem stone: gravel in the far south, a stone city on the ridge', () => {
    const L = buildMap();
    assert(BIOMES.gravelFromZ > 470 && BIOMES.gravelFromZ < L.bounds.maxZ, 'the gravel line lies between Be\'er Sheva and the map edge');
    assert(styleRegion(416, 0) === 'jerusalem' && styleRegion(0, 0) === 'telAviv', 'Jerusalem is its own style region');
    const J = L.buildings.filter((b) => styleRegion((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) === 'jerusalem' && !b.military);
    assert(J.length >= 6, `the old city has buildings (${J.length})`);
    const s = J.map((b) => styleFor(b, 3));
    assert(s.every((d) => d.style === 'jerusalemStone'), 'every Jerusalem building is faced in stone');
    assert(s.some((d) => d.arcade || d.shop), 'Jaffa Road has arcades / shops');
    assert(JSON.stringify(s) === JSON.stringify(J.map((b) => styleFor(b, 3))), 'deterministic');
    assert(L.jerusalem?.wall?.length >= 2, 'the old wall is there to wear the stone');
  });

  test('Atmosphere: fog clear at gameplay range, mountains hazy but visible; calibrated exposure', () => {
    const vis = (d) => Math.exp(-((GRAPHICS.fog.density * d) ** 2)); // FogExp2: share of the true color left
    assert(vis(120) > 0.88, `cars / cops at 120 m stay clear (${vis(120).toFixed(2)})`);
    assert(vis(400) > 0.25 && vis(400) < 0.75, `a ridge 400 m off is hazy, not gone (${vis(400).toFixed(2)})`);
    assert(vis(900) < 0.05, 'the far edge melts into the horizon haze');
    assert(GRAPHICS.exposure >= 0.8 && GRAPHICS.exposure <= 1.3, 'ACES exposure in the daylight range');
    assert(GRAPHICS.env.water > GRAPHICS.env.road && GRAPHICS.env.glass > GRAPHICS.env.facade, 'water and glass reflect the sky more than roads and walls');
    for (const q of Object.values(GRAPHICS.quality)) assert(q.envMap, 'every quality level keeps sky reflections');
  });

  test('Reference photos: palette sampling finds the main tones and fills a surface palette', () => {
    // A synthetic "photo": 70% warm limestone, 20% light, 10% dark mortar.
    const px = [];
    const push = (c, n) => { for (let i = 0; i < n; i++) px.push(c[0], c[1], c[2], 255); };
    push([226, 207, 164], 700); push([245, 232, 200], 200); push([150, 130, 100], 100); push([0, 0, 0], 0);
    px.push(9, 9, 9, 0); // a transparent pixel is ignored
    const cl = dominantColors(px, 3, 1);
    assert(cl.length === 3 && Math.abs(cl[0].share - 0.7) < 0.02, 'the biggest cluster is the base tone');
    assert(Math.abs(cl[0].color[0] - 226) < 3 && Math.abs(cl[0].color[2] - 164) < 3, 'its color is the limestone');
    const pal = paletteFor(cl, SURFACES.jerusalemStone.palette);
    assert(JSON.stringify(Object.keys(pal)) === JSON.stringify(Object.keys(SURFACES.jerusalemStone.palette)), 'same keys as the surface palette');
    assert(Object.values(pal).every((c) => HEX.test(c)), 'hex colors');
    const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    assert(lum(n(pal.light)) > lum(n(pal.base)) && lum(n(pal.dark)) < lum(n(pal.base)), 'light slot brighter, dark slot darker than base');
    assert(JSON.stringify(dominantColors(px, 3, 1)) === JSON.stringify(cl), 'deterministic');
    assert(dominantColors([], 4).length === 0 && paletteFor([], { base: '#123456' }).base === '#123456', 'empty photo keeps the palette');
  });
}
