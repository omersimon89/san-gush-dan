// @ts-check
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GRAPHICS } from '../data/graphics.js';

/**
 * Post-processing: RenderPass into an HDR (half-float, multisampled) target → a subtle UnrealBloomPass on what is
 * brighter than white (lamps, neon, headlights, lava, UFOs, the sun) → OutputPass (ACES tone mapping + sRGB).
 * Built only for quality levels with bloom; the renderer draws straight to the screen otherwise.
 */
export class PostFx {
  /** @param {THREE.WebGLRenderer} gl @param {THREE.Scene} scene @param {THREE.Camera} camera @param {number} msaa */
  constructor(gl, scene, camera, msaa) {
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: msaa });
    this.composer = new EffectComposer(gl, target);
    this.composer.addPass(new RenderPass(scene, camera));
    const B = GRAPHICS.bloom;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x * B.scale, size.y * B.scale), B.strength, B.radius, B.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.gl = gl;
  }

  /** @param {number} w CSS pixels @param {number} h @param {number} pixelRatio */
  setSize(w, h, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    const s = GRAPHICS.bloom.scale;
    this.bloom.setSize(w * pixelRatio * s, h * pixelRatio * s);
  }

  /** @param {number} dt */
  render(dt) { this.composer.render(dt); }

  dispose() {
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.bloom.dispose();
  }
}
