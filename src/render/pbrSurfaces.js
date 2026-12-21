// @ts-check
import * as THREE from 'three';
import { SURFACES, MANIFEST, parseManifest, isColorSlot } from '../data/surfaces.js';
import { SURFACE_GENERATORS } from './surfaceTextures.js';
import { asphaltSet, paverSet, plazaSet, macroVariation } from './textures.js';

/**
 * One cached MeshStandardMaterial per world surface (data/surfaces.js): asphalt, pavers, plaza stone, Jerusalem stone,
 * grass, soil, sand and Negev gravel. Every chunk, road and building shares these, so each texture lives on the GPU once.
 * Maps are procedural canvases first; `loadTextureOverrides(renderer)` then swaps in any local images listed in
 * assets/textures/manifest.json (a missing / broken file keeps the procedural map, so the game never depends on them).
 */

/** Procedural sets drawn by textures.js (the rest come from surfaceTextures.js). @type {Record<string, () => any>} */
const BUILTIN = { asphalt: asphaltSet, pavers: paverSet, plaza: plazaSet };

/** @type {Record<string, THREE.MeshStandardMaterial>} */
const cache = {};
/** Materials cloned from a surface (double-sided ramps, polygon-offset decals) that must follow its overrides too. */
const followers = new Map();

/** The shared material for a surface. @param {keyof typeof SURFACES} key @returns {THREE.MeshStandardMaterial} */
export function surface(key) {
  if (cache[key]) return cache[key];
  const S = SURFACES[key];
  if (!S) throw new Error(`unknown surface ${key}`);
  const set = BUILTIN[S.generator] ? BUILTIN[S.generator]() : SURFACE_GENERATORS[S.generator](S.palette ?? {});
  const mat = new THREE.MeshStandardMaterial({
    ...set, color: S.color ?? '#ffffff', roughness: S.roughness, metalness: S.metalness, bumpScale: S.bumpScale, envMapIntensity: S.env,
  });
  mat.name = `surface-${key}`;
  if (S.macro) macroVariation(mat, S.macro);
  cache[key] = mat;
  return mat;
}

/** Register a clone of a surface material so overrides reach it as well. @param {string} key @param {THREE.Material} clone */
export function followSurface(key, clone) {
  if (!followers.has(key)) followers.set(key, []);
  followers.get(key).push(clone);
  return clone;
}

/**
 * Clone a material; if it is a surface material, the clone keeps its macro variation and follows its overrides.
 * @template {THREE.Material} M @param {M} mat @returns {M}
 */
export function cloneSurface(mat) {
  const c = /** @type {any} */ (mat.clone());
  c.onBeforeCompile = mat.onBeforeCompile; c.customProgramCacheKey = mat.customProgramCacheKey;
  if (mat.name.startsWith('surface-')) followSurface(mat.name.slice(8), c);
  return c;
}

/** How many surface materials / textures exist (debug, and proof they are shared). */
export function surfaceStats() {
  const tex = new Set();
  for (const m of Object.values(cache)) for (const s of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) if (m[s]) tex.add(m[s]);
  return { materials: Object.keys(cache).length, textures: tex.size };
}

/** Raise every surface texture's anisotropy to what the GPU allows (capped), once the renderer exists. @param {THREE.WebGLRenderer} gl */
export function tuneAnisotropy(gl, cap = 8) {
  const a = Math.min(cap, gl.capabilities.getMaxAnisotropy());
  for (const m of Object.values(cache)) for (const s of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) if (m[s]) { m[s].anisotropy = a; m[s].needsUpdate = true; }
}

/**
 * Load the local overrides listed in the manifest (if any) and swap them into the cached materials.
 * Never throws; resolves with the number of maps replaced. @param {THREE.WebGLRenderer} [gl]
 */
export async function loadTextureOverrides(gl) {
  let entries;
  try {
    const res = await fetch(MANIFEST, { cache: 'no-store' });
    if (!res.ok) return 0;
    entries = parseManifest(await res.json());
  } catch { return 0; }
  const loader = new THREE.TextureLoader(), aniso = gl ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 8;
  let n = 0;
  await Promise.all(Object.entries(entries).flatMap(([key, slots]) => Object.entries(slots).map(async ([slot, url]) => {
    try {
      const tex = await loader.loadAsync(url);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = aniso;
      if (isColorSlot(slot)) tex.colorSpace = THREE.SRGBColorSpace;
      for (const m of [surface(/** @type {any} */ (key)), ...(followers.get(key) ?? [])]) { m[slot] = tex; m.needsUpdate = true; }
      n++;
    } catch { console.warn(`texture override not loaded: ${url}`); }
  })));
  return n;
}
