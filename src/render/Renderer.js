// @ts-check
import * as THREE from 'three';
import { GRAPHICS, loadQuality, saveQuality, nextQuality, duskLevel } from '../data/graphics.js';
import { Sky } from './Sky.js';
import { PostFx } from './PostFx.js';
import { tickTextures } from './textures.js';
import { setDusk } from './dusk.js';

/**
 * WebGL renderer, scene, Israeli-noon lighting: ACES filmic tone mapping, sRGB output, a hemisphere fill,
 * a PCF-soft-shadowed sun whose shadow box is fitted around the player (pushed ahead of the camera and snapped to
 * shadow texels), FogExp2, a gradient sky dome with clouds and a sun disc, an environment map made from that sky,
 * and optional bloom. Quality levels (low / medium / high) live in data/graphics.js; `cycleQuality` switches them.
 */

const CONFIG = {
  sunIntensity: 2.6, hemiSky: '#d9eeff', hemiGround: '#cdb995', hemi: 1.0,
  sunOffset: new THREE.Vector3(-55, 95, 70),   // sun in the south-west-ish sky (+Z is south)
  /** Moods for world events: sunset (Yom Kippur ending) and rain (the flood). */
  sunset: { skyTop: '#2f4a8f', skyHorizon: '#ff9a5a', fog: '#e8a77a', sun: '#ff8a4a', sunIntensity: 1.5, hemi: 0.7, cloud: '#ffb48a', cover: 0.5 },
  rain: { skyTop: '#5a6875', skyHorizon: '#a9b4bd', fog: '#9eaab3', sun: '#dfe6ee', sunIntensity: 0.7, hemi: 0.85, cloud: '#8d969f', cover: 0.95, fog2: 1.7 },
  /** Inside Petah Tikva: a dark toxic-green sky, green light, thick green fog. */
  toxic: { skyTop: '#0b2410', skyHorizon: '#4c8a2c', fog: '#3a6b2a', sun: '#b6ff7a', sunIntensity: 1.1, hemi: 0.6, hemiSky: '#7dff6a', cloud: '#5f8f3a', cover: 0.8, fog2: 2 },
};
const C = (c) => new THREE.Color(c);
const lerp = (a, b, t) => a + (b - a) * t;
const _dir = new THREE.Vector3(), _p = new THREE.Vector3(), _lv = new THREE.Matrix4(), _inv = new THREE.Matrix4();

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = GRAPHICS.exposure;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl = gl;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(GRAPHICS.fog.color, GRAPHICS.fog.density);
    this.sky = new Sky(scene);
    this.hemi = new THREE.HemisphereLight(CONFIG.hemiSky, CONFIG.hemiGround, CONFIG.hemi);
    scene.add(this.hemi);
    this.mood = { sunset: 0, rain: 0, toxic: 0 };

    const sun = new THREE.DirectionalLight(GRAPHICS.sky.sunColor, CONFIG.sunIntensity);
    sun.castShadow = true;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.035;
    scene.add(sun, sun.target);
    this.sun = sun;
    this.sky.setSunDir(CONFIG.sunOffset);
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(gl);
    /** @type {THREE.WebGLRenderTarget|null} */ this.envRT = null;
    this.envDirty = true; this.envClock = 0;

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 950);
    /** @type {PostFx|null} */ this.post = null;
    this.quality = '';
    this.setQuality(loadQuality());
    window.addEventListener('resize', () => this.resize());
  }

  /** Apply a quality level (pixel ratio, shadow map, bloom, MSAA, clouds). @param {string} q */
  setQuality(q) {
    const Q = GRAPHICS.quality[q] ?? GRAPHICS.quality[GRAPHICS.defaultQuality];
    this.quality = q in GRAPHICS.quality ? q : GRAPHICS.defaultQuality;
    this.q = Q;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, Q.pixelRatio);
    this.gl.setPixelRatio(this.pixelRatio);
    const sh = this.sun.shadow, sc = sh.camera, s = Q.shadowSize;
    if (sh.mapSize.x !== Q.shadowMap) { sh.mapSize.set(Q.shadowMap, Q.shadowMap); sh.map?.dispose(); /** @type {any} */ (sh).map = null; }
    sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 1; sc.far = GRAPHICS.shadowFar;
    sc.updateProjectionMatrix();
    this.sky.setClouds(Q.clouds);
    this.post?.dispose();
    this.post = Q.bloom ? new PostFx(this.gl, this.scene, this.camera, Q.msaa) : null;
    this.scene.environment = Q.envMap ? (this.envRT?.texture ?? null) : null;
    this.envDirty = true;
    this.resize();
  }

  /** O: the next quality level (saved). Returns its key. */
  cycleQuality() {
    const q = nextQuality(this.quality);
    this.setQuality(q);
    saveQuality(q);
    return q;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gl.setSize(w, h, false);
    this.post?.setSize(w, h, this.pixelRatio);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Fit the shadow box around the action: centered a little ahead of the camera's view, snapped to whole shadow
   * texels in the light's own space so edges don't shimmer as you move.
   * @param {number} x @param {number} z
   */
  followSun(x, z) {
    const s = this.q.shadowSize, texel = (s * 2) / this.q.shadowMap;
    this.camera.getWorldDirection(_dir);
    const len = Math.hypot(_dir.x, _dir.z) || 1, ahead = s * GRAPHICS.shadowAhead;
    _p.set(x + (_dir.x / len) * ahead, 0, z + (_dir.z / len) * ahead);
    const o = CONFIG.sunOffset, k = GRAPHICS.sunDistance / o.length();
    _lv.lookAt(o, new THREE.Vector3(0, 0, 0), THREE.Object3D.DEFAULT_UP);  // light orientation (rotation only)
    _inv.copy(_lv).invert();
    _p.applyMatrix4(_inv);
    _p.x = Math.round(_p.x / texel) * texel; _p.y = Math.round(_p.y / texel) * texel;
    _p.applyMatrix4(_lv);
    this.sun.position.set(_p.x + o.x * k, _p.y + o.y * k, _p.z + o.z * k);
    this.sun.target.position.copy(_p);
    this.sun.target.updateMatrixWorld();
  }

  /**
   * Blend the lighting toward sunset, rain and Petah Tikva's toxic green (all 0 = Israeli noon; toxic wins last).
   * Cheap when nothing changed.
   * @param {number} sunset 0..1 @param {number} rain 0..1 @param {number} [toxic] 0..1
   */
  setMood(sunset, rain, toxic = 0) {
    const m = this.mood, c01 = (v) => Math.min(1, Math.max(0, v || 0)); // colors extrapolated past 1 go out of gamut
    sunset = c01(sunset); rain = c01(rain); toxic = c01(toxic);
    if (Math.abs(sunset - m.sunset) < 0.01 && Math.abs(rain - m.rain) < 0.01 && Math.abs(toxic - (m.toxic ?? 0)) < 0.01 && !(toxic === 0 && m.toxic > 0)) return;
    this.mood = { sunset, rain, toxic };
    const S = CONFIG.sunset, Rn = CONFIG.rain, X = CONFIG.toxic, G = GRAPHICS.sky, U = this.sky.uniforms;
    const mix = (base, a, b, c) => C(base).lerp(C(a), sunset).lerp(C(b), rain).lerp(C(c), toxic);
    const mixN = (base, a, b, c) => lerp(lerp(lerp(base, a, sunset), b, rain), c, toxic);
    U.uTop.value.copy(mix(G.top, S.skyTop, Rn.skyTop, X.skyTop));
    U.uHorizon.value.copy(mix(G.horizon, S.skyHorizon, Rn.skyHorizon, X.skyHorizon));
    const fog = mix(GRAPHICS.fog.color, S.fog, Rn.fog, X.fog);
    /** @type {THREE.FogExp2} */ (this.scene.fog).color.copy(fog);
    U.uFog.value.copy(fog);
    U.uGround.value.copy(C(G.ground).lerp(fog, Math.max(rain, toxic)));
    U.uCloudColor.value.copy(mix(G.cloudColor, S.cloud, Rn.cloud, X.cloud));
    U.uCloud.value = mixN(G.cloudCover, S.cover, Rn.cover, X.cover);
    this.sun.color = mix(G.sunColor, S.sun, Rn.sun, X.sun);
    U.uSunColor.value.copy(this.sun.color);
    this.hemi.color = C(CONFIG.hemiSky).lerp(C(X.hemiSky), toxic);
    this.sun.intensity = mixN(CONFIG.sunIntensity, S.sunIntensity, Rn.sunIntensity, X.sunIntensity);
    this.hemi.intensity = mixN(CONFIG.hemi, S.hemi, Rn.hemi, X.hemi);
    /** @type {THREE.FogExp2} */ (this.scene.fog).density = GRAPHICS.fog.density * lerp(1, Rn.fog2, rain) * lerp(1, X.fog2, toxic);
    setDusk(duskLevel(sunset, rain, toxic));
    this.envDirty = true;
  }

  /** Rebuild the environment map from the sky (throttled while a mood fades). */
  #updateEnv(dt) {
    this.envClock -= dt;
    if (!this.envDirty || this.envClock > 0 || !this.q.envMap) return;
    this.envDirty = false; this.envClock = GRAPHICS.sky.envEvery;
    const rt = this.pmrem.fromScene(/** @type {any} */ (this.sky.envScene), 0.02, 0.1, 1000);
    this.envRT?.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }

  /** @param {number} [dt] real frame time */
  render(dt = 0) {
    this.sky.update(this.camera, dt);
    tickTextures(dt);
    this.#updateEnv(dt);
    if (this.post) this.post.render(dt);
    else this.gl.render(this.scene, this.camera);
  }
}
