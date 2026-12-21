// @ts-check
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSETS_CONFIG as C, WOMEN_MODELS } from '../data/assets.js';

/**
 * Loaded model templates. Filled once at startup by loadAssets(); empty if the files are missing,
 * in which case every builder falls back to its procedural model.
 */
export const ASSETS = {
  /** @type {Map<string, import('three').Object3D>} */
  cars: new Map(),
  /** @type {Map<string, import('three').Object3D>} */
  people: new Map(),
  /** Clips for the men's skeleton (also the protagonists). @type {import('three').AnimationClip[]} */
  clips: [],
  /** Clips for the women's skeleton. @type {import('three').AnimationClip[]} */
  clipsWomen: [],
};

/** The clip set that fits a person model ([] = no clips: use the procedural character). @param {string} name */
export function clipsFor(name) {
  return WOMEN_MODELS.has(name) ? ASSETS.clipsWomen : ASSETS.clips;
}

/** Is this person model loaded and animatable? @param {string | undefined} name */
export function hasPerson(name) {
  return !!name && ASSETS.people.has(name) && clipsFor(name).length > 0;
}

/**
 * Load every model in data/assets.js in parallel. Never throws: a failed file is skipped (and logged).
 * Files that arrive after the timeout are ignored, so the game never switches models mid-play.
 * @returns {Promise<{loaded:number, failed:number}>}
 */
export async function loadAssets() {
  const loader = new GLTFLoader();
  let loaded = 0, failed = 0, closed = false;
  const one = async (path, onLoad) => {
    try {
      const g = await loader.loadAsync(C.base + path);
      if (!closed) { onLoad(g); loaded++; }
    } catch (e) { failed++; console.warn('model not loaded:', path, e); }
  };
  const all = Promise.all([
    ...C.cars.map((n) => one(`cars/${n}.glb`, (g) => ASSETS.cars.set(n, g.scene))),
    ...C.people.map((n) => one(`people/${n}.glb`, (g) => ASSETS.people.set(n, g.scene))),
    one(C.clips, (g) => { ASSETS.clips = g.animations; }),
    one(C.clipsWomen, (g) => { ASSETS.clipsWomen = g.animations; }),
  ]);
  const timeout = new Promise((resolve) => setTimeout(resolve, C.timeout));
  await Promise.race([all, timeout]);
  closed = true;
  return { loaded, failed };
}
