// @ts-check
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ASSETS, clipsFor } from '../assets.js';
import { PERSON_ANIM as A } from '../../data/assets.js';
import { clamp } from '../../core/math.js';
import { outfitMaterial, setOutfit as setOutfitTints } from './outfitMaterial.js';

/**
 * A person wearing an imported skinned model (protagonists and NPCs), driven by animation clips.
 * Same parts the Player uses on the procedural rig: root (feet on the ground, facing +X), hand (weapons; +X runs
 * along the forearm, +Y is the top of the weapon), bag (the courier bag).
 *
 * Locomotion: idle / walk / run with hysteresis at the switch points, playback rate = ground speed / the clip's
 * stride speed (no foot sliding), walk ↔ run keep the step phase, one-shots (punch, swing) fade in and back out.
 * @typedef {{ mode: 'move'|'sit'|'float'|'down'|'gesture', speed: number, grounded?: boolean, clip?: string,
 *   aim?: {pitch:number, two:boolean} | null, carry?: boolean, throwT?: number, weapon?: string | null }} PoseState
 */
const LOOPS = new Set([A.walk, A.run, A.aimMove]);
/** Templates whose bounding sphere was already widened (clones copy it). */
const sized = new WeakSet();

export class AssetRig {
  /**
   * @param {string} name a model in ASSETS.people
   * @param {{accent: string}} look
   * @param {{outfit?: import('./outfitMaterial.js').Outfit}} [opts] outfit: per-NPC colors (own material clone)
   */
  constructor(name, look, opts = {}) {
    this.isAsset = true;
    this.root = new THREE.Group();
    const template = /** @type {THREE.Object3D} */ (ASSETS.people.get(name));
    widenBounds(template);
    this.model = cloneSkinned(template);
    this.root.add(this.model);
    /** @type {Record<string, THREE.Bone>} */
    this.bones = {};
    /** @type {THREE.SkinnedMesh | null} */
    this.mesh = null;
    this.model.traverse((o) => {
      const m = /** @type {THREE.SkinnedMesh} */ (o);
      if (m.isSkinnedMesh) {
        m.castShadow = true;
        this.mesh = m;
        if (opts.outfit) m.material = outfitMaterial(/** @type {THREE.Material} */ (m.material), opts.outfit);
      }
      if (/** @type {any} */ (o).isBone) this.bones[o.name] = /** @type {THREE.Bone} */ (o);
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    /** @type {Map<string, THREE.AnimationAction>} */
    this.actions = new Map(clipsFor(name).map((c) => [c.name, this.mixer.clipAction(c)]));
    /** @type {THREE.AnimationAction | null} */
    this.current = null;
    /** Weight of every clip still in the blend (they always sum to 1). @type {Map<THREE.AnimationAction, number>} */
    this.weights = new Map();
    this.fadeRate = 1 / A.fade;
    /** @type {'idle'|'walk'|'run'} */
    this.gait = 'idle';
    this.oneShot = false;
    this.wasDown = false;
    /** The rig's own look (a protagonist's default tints): outfits from the store go on top of it. */
    this.defaultOutfit = opts.outfit ?? null;
    /** Daniel's courier box is the bag, worn all the time (see protagonistGear.js). */
    this.courierBox = false;

    this.hand = new THREE.Group();
    this.hand.rotation.set(A.handRot[0], A.handRot[1], A.handRot[2]);
    const wrist = this.bones.WristR ?? this.model;
    wrist.add(this.hand);
    this.root.updateMatrixWorld(true);
    const s = wrist.getWorldScale(new THREE.Vector3());
    this.hand.scale.setScalar(1 / s.x);

    const B = A.bag;
    this.bag = new THREE.Mesh(new THREE.BoxGeometry(B.w, B.h, B.d), new THREE.MeshLambertMaterial({ color: look.accent }));
    this.bag.position.set(B.x, B.y, B.z);
    this.bag.castShadow = true;
    this.bag.visible = false;
    this.root.add(this.bag);
  }

  /**
   * Blend to a clip. The weights of all playing clips always add up to exactly 1 (see #blend): three.js fills
   * any missing weight with the bind pose, which is the T-pose flash you get from stacked cross-fades.
   * @param {string} name @param {number} [rate]
   * @param {{once?: boolean, fade?: number}} [o] once: play one time and hold the last frame
   */
  play(name, rate = 1, o = {}) {
    const a = this.actions.get(name);
    if (!a) return;
    a.timeScale = rate;
    const prev = this.current;
    if (prev === a) return;
    const blending = this.weights.has(a);
    if (!blending || o.once) {
      a.reset();
      a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = !!o.once;
      // Walk ↔ run: start the new loop at the same point of the stride, so the feet don't skip.
      if (prev && LOOPS.has(name) && LOOPS.has(prev.getClip().name)) a.time = (prev.time / prev.getClip().duration) * a.getClip().duration;
      a.play();
    }
    // The very first clip starts at full weight: there is nothing to blend from but the T-pose.
    this.weights.set(a, this.weights.get(a) ?? (prev ? 0 : 1));
    this.fadeRate = 1 / Math.max(0.01, o.fade ?? A.fade);
    this.current = a;
  }

  /** Move weight to the current clip; the others share what's left in proportion, and stop when they reach 0. @param {number} dt */
  #blend(dt) {
    const cur = this.current;
    if (!cur) return;
    let others = 0;
    for (const [a, w] of this.weights) if (a !== cur) others += w;
    const w = others > 0 ? Math.min(1, (this.weights.get(cur) ?? 0) + dt * this.fadeRate) : 1;
    for (const [a, aw] of this.weights) {
      if (a === cur) continue;
      const nw = w >= 1 ? 0 : (aw / others) * (1 - w);
      if (nw < 1e-3) { a.stop(); this.weights.delete(a); } else { this.weights.set(a, nw); a.setEffectiveWeight(nw); }
    }
    this.weights.set(cur, w);
    cur.setEffectiveWeight(w);
  }

  /** Pick the clip for this frame and advance it. @param {number} dt @param {PoseState} s */
  animate(dt, s) {
    dt = Math.min(dt, A.maxDt);
    if (s.mode === 'down') {
      if (!this.wasDown) this.play(A.down, 1.3, { once: true, fade: A.oneShotFade });
      this.wasDown = true; this.oneShot = false; this.gait = 'idle';
    } else if (s.mode === 'gesture' && s.clip) {
      this.oneShot = false; this.gait = 'idle';
      this.play(s.clip, 1, { once: true });
    } else if (s.mode === 'sit' || s.mode === 'float') {
      this.oneShot = false; this.gait = 'idle';
      this.play(A.idle);
    } else if ((s.throwT ?? 0) > 0) {
      if (!this.oneShot) { this.oneShot = true; this.play(s.weapon === 'chair' ? A.swing : A.punch, 1.6, { once: true, fade: A.oneShotFade }); }
    } else {
      this.#move(s);
    }
    if (s.mode !== 'down') this.wasDown = false;
    this.#blend(dt);
    this.mixer.update(dt);
    if (s.mode === 'sit') this.#sit();
    if (s.aim && s.mode === 'move') this.#pitch(s.aim.pitch);
  }

  /** Idle / walk / run (or the aiming versions), with hysteresis and stride-matched playback. @param {PoseState} s */
  #move(s) {
    const v = s.speed, wasOneShot = this.oneShot;
    this.oneShot = false;
    const fade = wasOneShot ? A.oneShotFade : this.wasDown ? A.getUpFade : A.fade;
    if (this.gait === 'idle') { if (v > A.moveOn) this.gait = v > A.runOn ? 'run' : 'walk'; }
    else if (v < A.moveOff) this.gait = 'idle';
    else if (this.gait === 'walk' && v > A.runOn) this.gait = 'run';
    else if (this.gait === 'run' && v < A.runOff) this.gait = 'walk';
    const air = s.grounded === false;
    if (this.gait === 'idle') {
      this.play(s.aim ? A.aim : s.carry ? A.carry : A.idle, 1, { fade });
      return;
    }
    const run = this.gait === 'run' || !!s.aim; // the only aiming-on-the-move clip is a run
    const stride = run ? A.runStride : A.walkStride;
    const rate = air ? A.airRate : clamp(v / stride, A.minRate, run ? A.maxRate : A.maxWalkRate);
    this.play(s.aim ? A.aimMove : run ? A.run : A.walk, rate, { fade });
  }

  /** Thighs forward, shins down: sitting on a saddle (on top of the idle pose). */
  #sit() {
    for (const side of ['L', 'R']) {
      this.bones['UpperLeg' + side]?.rotateX(A.sit.upperLeg);
      this.bones['LowerLeg' + side]?.rotateX(A.sit.lowerLeg);
    }
  }

  /** Tip the chest up / down with the aim. @param {number} pitch */
  #pitch(pitch) {
    this.bones.Chest?.rotateX(-pitch);
  }

  /**
   * Re-dress a rig (the clothing store): the first call swaps in its own outfit material; null = back to the
   * rig's own look (its default tints, or the model's colors). Parts the outfit leaves out keep the default
   * (Hezi's silver hair stays under any outfit). @param {import('./outfitMaterial.js').Outfit | null} outfit
   */
  setOutfit(outfit) {
    const m = this.mesh;
    if (!m) return;
    const want = outfit ? { ...(this.defaultOutfit ?? {}), ...outfit } : this.defaultOutfit;
    const mat = /** @type {any} */ (m.material);
    if (!mat.userData.outfit) {
      if (!want) return;
      this.baseMaterial = mat;
      m.material = outfitMaterial(mat, want);
    } else setOutfitTints(mat, want ?? {});
  }

  /** Free the per-NPC material (the geometry is shared with the template). */
  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    if (this.mesh?.material && /** @type {any} */ (this.mesh.material).userData.outfit) /** @type {THREE.Material} */ (this.mesh.material).dispose();
    /** @type {THREE.Material} */ (this.bag.material).dispose();
    this.bag.geometry.dispose();
  }
}

/**
 * Skinned meshes can be culled against a fixed sphere when it covers every pose: the bind-pose sphere,
 * widened (arms out, lying down). Done once per template; clones copy it.
 * @param {THREE.Object3D} template
 */
function widenBounds(template) {
  if (sized.has(template)) return;
  sized.add(template);
  template.traverse((o) => {
    const m = /** @type {THREE.SkinnedMesh} */ (o);
    if (!m.isSkinnedMesh) return;
    m.computeBoundingSphere();
    if (m.boundingSphere) m.boundingSphere.radius *= 1.8;
    m.frustumCulled = true;
  });
}
