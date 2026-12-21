// @ts-check
/**
 * PBR surfaces for the world (pure data + helpers, no three.js): how each core surface is drawn — its tile size in
 * meters, roughness / bump / metalness / env-map strength — and which optional local image files may replace the
 * procedural canvas maps. render/pbrSurfaces.js turns these into one cached MeshStandardMaterial per surface.
 *
 * Local overrides: put images in assets/textures/ and list them in assets/textures/manifest.json, e.g.
 *   { "asphalt": { "map": "asphalt_color.jpg", "roughnessMap": "asphalt_rough.jpg", "bumpMap": "asphalt_height.png" } }
 * Only listed files are fetched (no 404s for missing ones). Each image should tile seamlessly over the surface's `tile`.
 */
export const TEXTURE_DIR = 'assets/textures/';
export const MANIFEST = `${TEXTURE_DIR}manifest.json`;

/** The map slots a manifest entry may fill. `map` is color (sRGB); the others are data (linear). */
export const SLOTS = ['map', 'roughnessMap', 'bumpMap', 'normalMap'];

/**
 * @typedef {{ tile:number, roughness:number, metalness:number, bumpScale:number, env:number, color?:string, macro?:number,
 *   generator:string, note:string, palette?:Record<string, string> }} SurfaceSpec
 * tile: meters one repeat covers (world UVs are divided by it). generator: the procedural set in render/surfaceTextures.js / textures.js.
 * macro: ± brightness of the broad anti-tiling noise (0 = none).
 */
/** @type {Record<string, SurfaceSpec>} */
export const SURFACES = {
  asphalt: { tile: 8, roughness: 1, metalness: 0, bumpScale: 0.8, env: 0.08, macro: 0.14, generator: 'asphalt', note: 'granular dark asphalt, patches, cracks, tar snakes, oil' },
  sidewalk: { tile: 2, roughness: 1, metalness: 0, bumpScale: 0.8, env: 0.08, generator: 'pavers', note: 'interlocking concrete pavers with grout lines' },
  plaza: { tile: 4, roughness: 1, metalness: 0, bumpScale: 0.8, env: 0.08, generator: 'plaza', note: 'pale stone plaza tiles' },
  jerusalemStone: { tile: 6, roughness: 1, metalness: 0, bumpScale: 1.4, env: 0.12, generator: 'jerusalemStone', note: 'warm chiseled limestone blocks, deep mortar grooves',
    palette: { base: '#e5d7b8', light: '#f4ead3', dark: '#c8b089', mortar: '#bfae8e' } },
  grass: { tile: 9, roughness: 1, metalness: 0, bumpScale: 0.6, env: 0.04, macro: 0.12, generator: 'grass', note: 'grass with clover, dry patches and bare soil',
    palette: { base: '#4f7e30', lush: '#3a6322', dry: '#9c9450', soil: '#715337' } }, // grass albedo is low; the noon sun brightens it
  soil: { tile: 6, roughness: 1, metalness: 0, bumpScale: 0.9, env: 0.03, generator: 'soil', note: 'red-brown terra rossa with clods and stones',
    palette: { base: '#9a5e3c', dark: '#6e3f26', light: '#b98260' } },
  sand: { tile: 9, roughness: 1, metalness: 0, bumpScale: 0.7, env: 0.05, macro: 0.1, generator: 'sand', note: 'rippled dune sand with a few pebbles',
    palette: { base: '#e2c68f', dark: '#c9a66c', light: '#f0dcae' } },
  gravel: { tile: 7, roughness: 1, metalness: 0, bumpScale: 1.1, env: 0.04, macro: 0.12, generator: 'gravel', note: 'Negev hamada: dark desert pebbles on pale grit',
    palette: { base: '#a2845f', dust: '#b39572', pebble: '#3e3127', light: '#735a47' } }, // low albedo: hamada is darker than dune sand
};

/** Where a palette came from: 'procedural' (hand-picked) or a reference photo under references/ it was sampled from. */
export const PALETTE_SOURCES = { jerusalemStone: 'procedural', grass: 'procedural', soil: 'procedural', sand: 'procedural', gravel: 'procedural' };

/** Ground biomes for the flat background: the desert turns to rocky gravel south of this z (the Negev and the Arava). */
export const BIOMES = { gravelFromZ: 560 };

/**
 * Validate a parsed manifest: keep only known surfaces and slots with plain relative file names.
 * @param {any} json @returns {Record<string, Record<string, string>>}
 */
export function parseManifest(json) {
  /** @type {Record<string, Record<string, string>>} */ const out = {};
  if (!json || typeof json !== 'object') return out;
  for (const [key, entry] of Object.entries(json)) {
    if (!SURFACES[key] || !entry || typeof entry !== 'object') continue;
    for (const [slot, file] of Object.entries(entry)) {
      if (!SLOTS.includes(slot) || typeof file !== 'string' || !/^[\w./-]+\.(png|jpe?g|webp)$/i.test(file) || file.includes('..')) continue;
      (out[key] ??= {})[slot] = TEXTURE_DIR + file;
    }
  }
  return out;
}

/** Is a map slot color data (sRGB) rather than data (linear)? */
export const isColorSlot = (slot) => slot === 'map';
