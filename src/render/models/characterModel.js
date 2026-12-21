// @ts-check
import * as THREE from 'three';
import { lerp } from '../../core/math.js';

/**
 * Low-poly rounded person, ~1.8 m tall, facing +X, origin at the feet: capsule limbs and torso, a round head,
 * a hair style and accessories (sunglasses, chain, cap, headphones, mustache). Flat-shaded so it stays chunky.
 * Limbs hang from pivot groups so animation is just rotating the pivots; the right hand carries a `hand`
 * group where weapons go. Root uses rotation order YXZ: yaw first, then a local lean/fall.
 * Geometries are shared between characters (the crowd instancing reuses them too).
 */
const G = (() => {
  const cap = (r, len, s = 8) => new THREE.CapsuleGeometry(r, len, 2, s);
  const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
  return {
    leg: cap(0.1, 0.66).translate(0, -0.43, 0),
    shoe: sph(0.1, 8, 5).scale(1.7, 0.6, 1.1).translate(0.05, -0.87, 0),
    torso: cap(0.24, 0.22, 10).scale(0.7, 1, 1.05).translate(0, 0.35, 0),
    belt: new THREE.CylinderGeometry(0.235, 0.235, 0.09, 12).scale(0.72, 1, 1.07).translate(0, 0.06, 0),
    arm: cap(0.075, 0.46).translate(0, -0.3, 0),
    sleeve: cap(0.095, 0.14).translate(0, -0.1, 0),
    hand: sph(0.075, 8, 6).translate(0, -0.62, 0),
    neck: new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8).translate(0, 0.04, 0),
    head: sph(0.17, 12, 9).scale(0.95, 1.06, 0.92).translate(0, 0.24, 0),
    nose: sph(0.035, 6, 4).scale(1.3, 1, 0.9).translate(0.165, 0.22, 0),
    ear: sph(0.04, 6, 4).scale(0.6, 1, 1),
    hairShort: new THREE.SphereGeometry(0.18, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.98, 1.02, 0.96).translate(-0.015, 0.27, 0),
    hairBack: sph(0.175, 10, 7).scale(0.7, 0.75, 0.95).translate(-0.06, 0.22, 0),
    curl: sph(0.065, 6, 4),
    fringe: new THREE.TorusGeometry(0.15, 0.045, 5, 12, Math.PI * 1.25).rotateX(Math.PI / 2).rotateY(Math.PI * 0.375).translate(-0.02, 0.2, 0),
    lens: sph(0.05, 8, 5).scale(0.4, 0.85, 1.15),
    bridge: new THREE.CylinderGeometry(0.008, 0.008, 0.06, 4).rotateX(Math.PI / 2),
    mustache: cap(0.025, 0.1, 6).rotateX(Math.PI / 2).translate(0.155, 0.16, 0),
    chain: new THREE.TorusGeometry(0.12, 0.014, 4, 14).rotateX(Math.PI / 2).scale(0.8, 1, 1.1).translate(0.04, 0.63, 0),
    pendant: sph(0.03, 6, 4).translate(0.19, 0.55, 0),
    capTop: new THREE.SphereGeometry(0.185, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.3, 0),
    visor: new THREE.CylinderGeometry(0.14, 0.14, 0.025, 12, 1, false, -Math.PI / 2, Math.PI).translate(0.08, 0.31, 0),
    phonesBand: new THREE.TorusGeometry(0.185, 0.02, 4, 14, Math.PI).rotateY(Math.PI / 2).translate(0, 0.25, 0),
    phonesCup: new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10).rotateX(Math.PI / 2),
    belly: sph(0.22, 10, 7).scale(0.75, 0.9, 1),
    bag: new THREE.BoxGeometry(0.36, 0.44, 0.46),
  };
})();

/** @param {import('../../characters/protagonists.js').Look} look */
export function buildCharacter(look) {
  const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const m = { skin: lam(look.skin), hair: lam(look.hair), shirt: lam(look.shirt), pants: lam(look.pants), shoes: lam(look.shoes), accent: lam(look.accent), black: lam('#111111'), bag: lam('#00a6d6'), gold: lam('#e0b43a') };
  /** @param {THREE.Object3D} parent */
  const part = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const hips = pivot(root, 0, 0.92, 0);

  const legs = [-1, 1].map((side) => {
    const p = pivot(hips, 0, 0, side * 0.12);
    part(p, G.leg, m.pants);
    part(p, G.shoe, m.shoes);
    return p;
  });

  part(hips, G.torso, m.shirt);
  if (look.belly > 0) part(hips, G.belly, m.shirt, 0.06 + look.belly, 0.22, 0);
  part(hips, G.belt, m.pants);
  if (look.chain) { part(hips, G.chain, m.gold); part(hips, G.pendant, m.gold); }
  // The blue delivery cube on the back (shown while Courier Stealth is on).
  const bag = part(hips, G.bag, m.bag, -0.36, 0.4, 0);
  bag.visible = false;

  const arms = [-1, 1].map((side) => {
    const p = pivot(hips, 0, 0.6, side * 0.3);
    part(p, G.arm, m.skin);
    part(p, G.hand, m.skin);
    if (look.sleeves) part(p, G.sleeve, m.shirt);
    return p;
  });
  // Where held weapons go: at the right hand, turned so a weapon's +X runs down the arm.
  const hand = pivot(arms[1], 0, -0.6, 0);
  hand.rotation.z = -Math.PI / 2;

  const head = pivot(hips, 0, 0.66, 0);
  part(head, G.neck, m.skin);
  part(head, G.head, m.skin);
  part(head, G.nose, m.skin);
  for (const s of [-1, 1]) part(head, G.ear, m.skin, -0.01, 0.23, s * 0.16);
  const style = look.hairStyle ?? 'short';
  if (style === 'short' && !look.cap) part(head, G.hairShort, m.hair);
  if (style !== 'bald') part(head, G.hairBack, m.hair);
  if (style === 'bald') part(head, G.fringe, m.hair);
  if (style === 'curly') for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2, r = 0.13;
    part(head, G.curl, m.hair, Math.cos(a) * r * 0.8 - 0.02, 0.36 + (k % 2) * 0.03, Math.sin(a) * r);
  }
  if (look.sunglasses) {
    for (const s of [-1, 1]) part(head, G.lens, m.black, 0.155, 0.255, s * 0.06);
    part(head, G.bridge, m.black, 0.165, 0.265, 0);
  }
  if (look.mustache) part(head, G.mustache, m.hair);
  if (look.cap) { part(head, G.capTop, m.accent); part(head, G.visor, m.accent); }
  if (look.headphones) {
    part(head, G.phonesBand, m.black);
    for (const s of [-1, 1]) part(head, G.phonesCup, m.accent, 0, 0.24, s * 0.18);
  }

  return { root, hips, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], head, bag, hand, mats: m };
}

/** @typedef {ReturnType<typeof buildCharacter>} CharacterRig */

/**
 * @param {CharacterRig} rig
 * @param {number} phase walk cycle phase @param {number} amount 0 idle … 1 sprint @param {boolean} airborne
 * @param {{sitting?: boolean, throwT?: number, aim?: {pitch:number, two:boolean} | null, carry?: boolean}} [opts]
 *   throwT: 0..1 progress of a throw / swing; aim: arms up pointing the weapon; carry: weapon held still at the side
 */
export function animateCharacter(rig, phase, amount, airborne, opts = {}) {
  rig.armL.rotation.set(0, 0, 0); rig.armR.rotation.set(0, 0, 0);
  rig.head.rotation.y = 0;
  rig.hips.position.y = 0.92;
  if (opts.sitting) {
    rig.legL.rotation.z = rig.legR.rotation.z = 1.2;
    rig.armL.rotation.z = rig.armR.rotation.z = 1.05;
    return;
  }
  if (airborne) {
    rig.legL.rotation.z = 0.55; rig.legR.rotation.z = -0.35;
    rig.armL.rotation.x = -0.9; rig.armR.rotation.x = 0.9;
  } else {
    const sw = Math.sin(phase) * 0.85 * amount;
    rig.legL.rotation.z = sw;
    rig.legR.rotation.z = -sw;
    rig.armL.rotation.z = -sw * 0.8;
    rig.armR.rotation.z = opts.carry ? 0.15 : sw * 0.8;
    rig.hips.position.y = 0.92 + Math.abs(Math.cos(phase)) * 0.05 * amount;
    rig.head.rotation.y = Math.sin(phase * 0.5) * 0.04 * amount;
  }
  if (opts.aim) {
    // Right arm points the weapon forward (a little inward); two-handed weapons bring the left hand to the front.
    rig.armR.rotation.set(0, 0.22, Math.PI / 2 + opts.aim.pitch);
    if (opts.aim.two) rig.armL.rotation.set(0, -0.55, Math.PI / 2 - 0.25 + opts.aim.pitch);
  }
  const t = opts.throwT ?? 0;
  if (t > 0) {
    // Wind up behind the head, then whip forward.
    rig.armR.rotation.set(0, 0, t < 0.35 ? lerp(0, -2.8, t / 0.35) : lerp(-2.8, 1.4, (t - 0.35) / 0.65));
  }
}
