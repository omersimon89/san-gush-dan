// @ts-check
import { AssetRig } from './models/assetPersonModel.js';
import { buildCharacter, animateCharacter } from './models/characterModel.js';
import { hasPerson } from './assets.js';
import { NPC_MODELS, OUTFIT } from '../data/assets.js';
import { PEDESTRIANS } from '../data/police.js';

/**
 * NPC bodies from the Men / Women packs, each with its own material clone and outfit colors.
 * Falls back to the procedural low-poly character when the models didn't load.
 */

/** @param {any[]} list */
const pickOf = (list) => list[Math.floor(Math.random() * list.length)];

/** A random everyday outfit (pedestrian palettes from data/police.js). @returns {import('./models/outfitMaterial.js').Outfit} */
export function randomOutfit() {
  const P = PEDESTRIANS;
  return { skin: pickOf(P.skins), hair: pickOf(P.hair), top: pickOf(P.shirts), bottoms: pickOf(P.pants), shoes: pickOf(OUTFIT.shoes) };
}

/** Loaded models for an NPC role. @param {'pedestrians'|'officer'|'inspector'|'guard'|'king'} role @returns {string[]} */
export function npcModels(role) {
  const m = NPC_MODELS[role];
  return (Array.isArray(m) ? m : [m]).filter((n) => hasPerson(n));
}

/**
 * A rig for an NPC in uniform (officer / inspector / guard) or the King: a pack model with the role's colors,
 * or the procedural character in `look`.
 * @param {'officer'|'inspector'|'guard'|'king'} role @param {any} look procedural look (also skin / hair for the pack model)
 */
export function buildNpcRig(role, look) {
  const names = npcModels(role);
  if (!names.length) return buildCharacter(look);
  const uniform = /** @type {any} */ (OUTFIT)[role];
  const outfit = uniform ? { ...randomOutfit(), ...uniform } : {};
  return new AssetRig(pickOf(names), look, { outfit });
}

/**
 * Animate either kind of rig for an NPC moving on the ground.
 * @param {any} rig @param {number} dt @param {{phase:number, speed:number, amount:number, airborne?:boolean, down?:boolean}} s
 *   amount: the procedural rig's swing (0..1.1); down: knocked over (the pack models play their fall)
 */
export function animateNpc(rig, dt, s) {
  if (rig.isAsset) rig.animate(dt, { mode: s.down ? 'down' : 'move', speed: s.speed, grounded: !s.airborne });
  else animateCharacter(rig, s.phase, s.amount, !!s.airborne && !s.down);
}

/**
 * Lay a knocked-over NPC down: the procedural rig tips over on its side; a pack model's fall clip does it itself.
 * @param {any} rig @param {number} x @param {number} y @param {number} z @param {number} angle @param {number} fall 0..1
 */
export function placeNpc(rig, x, y, z, angle, fall) {
  const root = rig.root;
  if (rig.isAsset) { root.position.set(x, y, z); root.rotation.set(0, -angle, 0); return; }
  root.position.set(x, y + fall * 0.25, z);
  root.rotation.set(0, -angle, (fall * Math.PI) / 2);
}
