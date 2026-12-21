// @ts-check
/**
 * Imported 3D models (assets/models/*.glb, converted from the FBX packs by tools/convert-models.html).
 * Anything not listed here, or any file that fails to load, falls back to the procedural model.
 * Cars: "Realistic Car Pack" by Quaternius (CC0). People: "Ultimate Modular Men / Women Pack" (Quaternius, CC0).
 */

/** NPC models from the packs (W_ = women's pack; Soldier is the women's soldier, Swat the men's). */
export const NPC_MODELS = {
  /** Pedestrians: every one gets its own outfit colors on top of the model's own shading. */
  pedestrians: ['M_Casual', 'W_Casual', 'M_Beach', 'W_Formal', 'M_Suit', 'W_Punk', 'M_Farmer', 'W_Suit', 'M_Punk', 'W_Worker', 'W_Adventurer'],
  officer: ['Swat', 'Soldier'],
  inspector: ['M_Casual', 'W_Worker'],
  guard: ['M_Suit'],
  king: 'King',
};

/** Models whose skeleton is the women's pack (they play the women's clips: same names, other proportions). */
export const WOMEN_MODELS = new Set(['W_Casual', 'W_Formal', 'W_Punk', 'W_Suit', 'W_Worker', 'W_Adventurer', 'Soldier']);

export const ASSETS_CONFIG = {
  base: 'assets/models/',
  /** Give up on the models after this long and play with the procedural ones (ms). */
  timeout: 25000,
  cars: ['NormalCar1', 'NormalCar2', 'SportsCar', 'SportsCar2', 'SUV', 'Taxi', 'Cop'],
  people: ['Worker', 'Hoodie', 'Adventurer', ...new Set([...NPC_MODELS.pedestrians, ...NPC_MODELS.officer, ...NPC_MODELS.inspector, ...NPC_MODELS.guard, NPC_MODELS.king])],
  clips: 'people/anims.glb',
  clipsWomen: 'people/anims_w.glb',
};

/**
 * Which car model a vehicle spec uses. A list = traffic picks one per car (in turn).
 * `paint` forces a body color (Israeli taxis are white); the Mazda keeps its spec color.
 * @type {Record<string, {models: string[], paint?: Record<string, string>}>}
 */
export const CAR_ASSETS = {
  mazda3: { models: ['NormalCar1'] },
  sedan: { models: ['NormalCar2', 'SUV', 'SportsCar', 'NormalCar1', 'Taxi', 'SportsCar2'], paint: { Taxi: '#f1f1ee' } },
  police: { models: ['Cop'], paint: { Cop: '#f4f6f8' } },
};

/** Which person model each protagonist wears (the contractor in a hi-vis vest, the courier in a hoodie, the pilot with the beard). */
export const PEOPLE_ASSETS = { avi: 'Worker', daniel: 'Hoodie', hezi: 'Adventurer' };

/**
 * The protagonists' own look on their pack models: outfit tints (the clothing store's outfits go on top; parts an
 * outfit doesn't set, like Hezi's hair, stay) and extra gear on the bones.
 * Daniel: a bright cyan courier jacket, dark pants, white sneakers and a cyan thermal delivery box on his back
 * (generic courier: no company name, no logo). Hezi: older — silver hair and beard, a gray mustache, gold aviators.
 */
export const PROTAGONIST_LOOKS = {
  daniel: { outfit: { top: '#00c2e8', bottoms: '#24313a', shoes: '#f4f4f4' }, gear: ['courierBox'] },
  hezi: { outfit: { hair: '#c8c8c3' }, gear: ['aviators', 'mustache'] },
};
/** Gear sizes and places in the model's own frame (meters, facing +x, bind pose); face pieces ride the Head bone. */
export const GEAR = {
  aviators: { x: 0.262, y: 1.685, lens: [0.03, 0.06, 0.075], gap: 0.045, frame: '#c9a227', glass: '#1d2733' },
  mustache: { x: 0.252, y: 1.592, size: [0.035, 0.032, 0.12], color: '#d6d6d1' },
  courierBox: { x: -0.29, y: 1.15, size: [0.38, 0.46, 0.46], color: '#00c2e8', band: '#f4f4f4', glowStealth: '#0b5566' },
};

/** Animation clip per state, and tuning for the skinned characters. */
export const PERSON_ANIM = {
  idle: 'Idle', walk: 'Walk', run: 'Run', aim: 'Idle_Gun_Pointing', aimMove: 'Run_Shoot', carry: 'Idle_Gun',
  swing: 'Sword_Slash', punch: 'Punch_Right', down: 'Death', hit: 'HitRecieve', wave: 'Wave',
  /** Cross-fade between loops / into and out of one-shots (s). */
  fade: 0.18, oneShotFade: 0.08, getUpFade: 0.6,
  /**
   * Ground speed of a planted foot at playback rate 1 (m/s), measured from the clips: playing a clip at
   * speed / stride keeps the feet from sliding. The clips' two feet differ (walk 1.27 / 1.41, run 3.02 / 3.50):
   * the average splits the leftover slip evenly between them instead of putting it all on the right foot.
   */
  walkStride: 1.34, runStride: 3.26,
  /** Playback rate limits (beyond them the feet slide a little instead of the legs blurring). */
  minRate: 0.6, maxWalkRate: 1.9, maxRate: 2.85,
  /** Idle ↔ moving and walk ↔ run switch points with hysteresis, so the clip doesn't flip every frame at the border (m/s). */
  moveOn: 0.45, moveOff: 0.25, runOn: 2.6, runOff: 2.2,
  /** In the air the current clip slows to this rate (no jump clip in the pack). */
  airRate: 0.3,
  /** Longest step the mixer takes at once (s): a stalled tab doesn't jump a whole clip ahead (LOD'd NPCs step up to ~4 frames). */
  maxDt: 0.1,
  /** Weapon mount on the right wrist bone (Euler xyz). */
  handRot: [0, 0, Math.PI / 2],
  /** Courier bag on the back, in the character's own frame (m). */
  bag: { x: -0.24, y: 1.2, z: 0, w: 0.34, h: 0.42, d: 0.42 },
  /** Sitting on a bike / kayak: thighs forward, shins down (radians, added to the bone's pose). */
  sit: { upperLeg: 1.45, lowerLeg: -1.5 },
};

/**
 * NPC outfits. The converter tags every vertex with a part: 0 keep, 1 skin, 2 hair, 3 top, 4 bottoms, 5 shoes, 6 hat / extras.
 * A tinted part keeps the model's own light/dark detail (a white shirt under a dark suit stays lighter).
 */
export const OUTFIT = {
  /** How much of each part the tint replaces (0 = the model's own colors). */
  mix: [0, 1, 1, 0.9, 0.9, 0.7, 0],
  /** Shade = base + gain × the baked color's brightness. */
  shadeBase: 0.45, shadeGain: 0.8,
  shoes: ['#1f1f1f', '#f2f2f2', '#6b4a2f', '#30343b', '#b33a3a'],
  /** Police (Swat / Soldier): navy uniform, light-blue shirt; inspectors: hi-vis yellow over navy; the guard: all black. */
  officer: { top: '#2b4a7d', bottoms: '#1c2a48', shoes: '#111111' },
  inspector: { top: '#f2c200', bottoms: '#2f3b52', shoes: '#1a1a1a' },
  guard: { top: '#1c1f24', bottoms: '#1c1f24', shoes: '#0d0d0d' },
  /** NPC animation level of detail: past this distance from the camera's focus, mixers update every `farEvery` frames. */
  lodNear: 45, farEvery: 4,
};
