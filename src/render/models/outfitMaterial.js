// @ts-check
import * as THREE from 'three';
import { OUTFIT } from '../../data/assets.js';

/**
 * Per-NPC outfit colors on a pack model. The converter bakes the model's colors into vertex colors and tags each
 * vertex with an outfit part (`_part`: 0 keep, 1 skin, 2 hair, 3 top, 4 bottoms, 5 shoes, 6 hat / extras).
 * Every NPC gets its own clone of the material with its own tint per part; all clones share one shader program.
 *
 * @typedef {{skin?:string, hair?:string, top?:string, bottoms?:string, shoes?:string}} Outfit
 */
const PARTS = ['', 'skin', 'hair', 'top', 'bottoms', 'shoes', ''];

/**
 * A tinted clone of a pack model's baked material.
 * @param {THREE.Material} base @param {Outfit} outfit
 * @returns {THREE.Material}
 */
export function outfitMaterial(base, outfit) {
  const mat = /** @type {THREE.MeshStandardMaterial} */ (base.clone());
  const tints = PARTS.map((p) => new THREE.Color(outfit[p] ?? '#ffffff'));
  const mix = OUTFIT.mix.map((m, i) => (PARTS[i] && outfit[PARTS[i]] ? m : 0));
  mat.userData.outfit = { tints, mix };
  mat.customProgramCacheKey = () => 'outfit';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTint = { value: tints };
    shader.uniforms.uMix = { value: mix };
    shader.uniforms.uShade = { value: new THREE.Vector2(OUTFIT.shadeBase, OUTFIT.shadeGain) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _part;\nvarying float vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = _part;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint[7];\nuniform float uMix[7];\nuniform vec2 uShade;\nvarying float vPart;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        int partIdx = int(vPart + 0.5);
        float shade = uShade.x + uShade.y * dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 tinted = partIdx <= 2 ? uTint[partIdx] : uTint[partIdx] * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, tinted, uMix[partIdx]);`);
  };
  return mat;
}

/** Change the tints of an outfit material in place. @param {THREE.Material} mat @param {Outfit} outfit */
export function setOutfit(mat, outfit) {
  const o = mat.userData.outfit;
  if (!o) return;
  PARTS.forEach((p, i) => {
    if (!p) return;
    if (outfit[p]) { o.tints[i].set(outfit[p]); o.mix[i] = OUTFIT.mix[i]; } else o.mix[i] = 0;
  });
}
