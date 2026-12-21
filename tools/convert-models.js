// @ts-check
/**
 * One-time asset converter (dev tool, not part of the game): FBX model packs → compact .glb files the game loads.
 * Open http://localhost:8080/tools/convert-models.html with tools/devserver.py running and press Convert.
 * Sources (not loaded by the game): assets/models/_src/{cars,people}/*.fbx
 *
 * Every flat-colored material is baked into vertex colors, so a model is one or two draw calls instead of hundreds.
 * Cars: meters, Y up, front at +X, origin on the ground under the middle. Nodes: body (vertex colors),
 *   paint (the main body color, one material the game can recolor), wheelFL / wheelFR / wheelBack centered on their axle.
 * People: one skinned mesh on one clean skeleton, facing +X, 1 unit = 1 m; people/anims.glb holds the clips
 *   (every character in the pack shares the same bone names, so one clip file drives them all).
 */
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const SRC = '/assets/models/_src';
const CARS = ['NormalCar1', 'NormalCar2', 'SportsCar', 'SportsCar2', 'SUV', 'Taxi', 'Cop'];
const PEOPLE = ['Worker', 'Hoodie', 'Adventurer'];
/** NPCs (pedestrians, police, the King): men's pack, then women's pack (W_ = women; Soldier is from the women's pack). */
const NPC_MEN = ['M_Casual', 'M_Beach', 'M_Suit', 'M_Farmer', 'M_Punk', 'King', 'Swat'];
const NPC_WOMEN = ['W_Casual', 'W_Formal', 'W_Punk', 'W_Suit', 'W_Worker', 'W_Adventurer', 'Soldier'];
const CLIPS = ['Idle', 'Walk', 'Run', 'Idle_Gun', 'Idle_Gun_Pointing', 'Gun_Shoot', 'Run_Shoot', 'Punch_Right', 'Sword_Slash', 'HitRecieve', 'Death', 'Wave', 'Roll'];
const NOT_PAINT = /window|black|grey|gray|light|darkorange/i;
const PROPS = /backpack|sword|pistol|rifle|gun|staff|shield|crown_?prop/i;

const log = (s) => { const el = document.getElementById('log'); if (el) el.textContent += s + '\n'; console.log(s); };
const loader = new FBXLoader();
const exporter = new GLTFExporter();
const bakedMat = () => new THREE.MeshStandardMaterial({ name: 'baked', vertexColors: true, roughness: 0.75, metalness: 0.05 });

async function save(path, object, animations = []) {
  const glb = /** @type {ArrayBuffer} */ (await exporter.parseAsync(object, { binary: true, animations }));
  const r = await fetch(path, { method: 'PUT', body: glb });
  log(`${r.ok ? '✔' : '✘ ' + r.status} ${path}  ${(glb.byteLength / 1024).toFixed(0)} KB`);
}

/** Vertex ranges of a non-indexed geometry per material: [{start, count, mi}]. */
function ranges(g) {
  const n = g.attributes.position.count;
  return g.groups.length ? g.groups.map((r) => ({ start: r.start, count: Math.min(r.count, n - r.start), mi: r.materialIndex ?? 0 })) : [{ start: 0, count: n, mi: 0 }];
}

/** Copy vertex ranges of non-indexed geometries into one geometry; colorOf(part, mi) bakes colors; remapSkin(part, index) renumbers bones. */
function gather(parts, colorOf, remapSkin, partOf) {
  const n = parts.reduce((s, p) => s + p.ranges.reduce((t, r) => t + r.count, 0), 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) {
    const a0 = parts[0].g.attributes[name];
    if (!a0) continue;
    const arr = new (name === 'skinIndex' ? Uint16Array : Float32Array)(n * a0.itemSize);
    let o = 0;
    parts.forEach((p, pi) => {
      const a = p.g.attributes[name];
      for (const r of p.ranges) {
        for (let v = r.start; v < r.start + r.count; v++) {
          for (let k = 0; k < a.itemSize; k++) {
            const val = a.getComponent(v, k);
            arr[o++] = name === 'skinIndex' && remapSkin ? remapSkin(pi, val) : val;
          }
        }
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a0.itemSize));
  }
  if (colorOf) {
    const c = new Float32Array(n * 3);
    let o = 0;
    parts.forEach((p, pi) => { for (const r of p.ranges) { const col = colorOf(pi, r.mi); for (let i = 0; i < r.count; i++) { c[o++] = col.r; c[o++] = col.g; c[o++] = col.b; } } });
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  if (partOf) {
    // Which outfit part each vertex belongs to (see PART), exported as the custom attribute _PART.
    const a = new Float32Array(n);
    let o = 0;
    parts.forEach((p, pi) => { for (const r of p.ranges) { const k = partOf(pi, r.mi); for (let i = 0; i < r.count; i++) a[o++] = k; } });
    out.setAttribute('part', new THREE.BufferAttribute(a, 1));
  }
  return out;
}

/** Outfit parts (the game recolors them per NPC): 0 keep (eyes, mouth), 1 skin, 2 hair, 3 top, 4 bottoms, 5 shoes, 6 hat / extras. */
function partOfMaterial(meshName, matName) {
  if (/skin/i.test(matName)) return 1;
  if (/hair|eyebrow|beard|moustache|mustache/i.test(matName)) return 2;
  if (/eye|mouth|teeth|lip|tongue/i.test(matName)) return 0;
  // On the head, plain browns / blacks / blonds are hair; anything else (helmet, crown, earrings) is a hat / extra.
  if (/_Head$/i.test(meshName)) return /brown|blond|black/i.test(matName) && !/swat/i.test(matName) ? 2 : 6;
  if (/_Body$/i.test(meshName)) return 3;
  if (/_(Legs|Pants)$/i.test(meshName)) return 4;
  if (/_Feet$/i.test(meshName)) return 5;
  return 6;
}

const matList = (m) => (Array.isArray(m) ? m : [m]);
const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);

/** The car's paint: the material (not glass, tyre, trim or light) covering the most triangles. */
function paintIndex(g, mats) {
  const tri = new Map();
  for (const r of ranges(g)) if (!NOT_PAINT.test(mats[r.mi]?.name ?? '')) tri.set(r.mi, (tri.get(r.mi) ?? 0) + r.count);
  let best = -1, most = 0;
  for (const [mi, c] of tri) if (c > most) { most = c; best = mi; }
  return best;
}

async function convertCar(name) {
  const src = await loader.loadAsync(`${SRC}/cars/${name}.fbx`);
  src.updateMatrixWorld(true);
  /** @type {{name: string, g: THREE.BufferGeometry, mats: any[]}[]} */
  const parts = [];
  src.traverse((o) => {
    const m = /** @type {THREE.Mesh} */ (o);
    if (m.isMesh) { const g = nonIndexed(m.geometry).clone(); g.applyMatrix4(m.matrixWorld); parts.push({ name: m.name, g, mats: matList(m.material) }); }
  });
  const all = new THREE.Box3();
  for (const p of parts) { p.g.computeBoundingBox(); all.union(/** @type {THREE.Box3} */ (p.g.boundingBox)); }
  const size = all.getSize(new THREE.Vector3());
  const up = size.z < size.y ? 'z' : 'y';
  const horiz = up === 'z' ? ['x', 'y'] : ['x', 'z'];
  const len = size[horiz[0]] >= size[horiz[1]] ? horiz[0] : horiz[1];
  const body = /** @type {typeof parts[0]} */ (parts.find((p) => !/wheel/i.test(p.name)));
  const front = headlightSide(body, len, all);
  const c = all.getCenter(new THREE.Vector3());
  const axis = (k) => new THREE.Vector3(k === 'x' ? 1 : 0, k === 'y' ? 1 : 0, k === 'z' ? 1 : 0);
  const X = axis(len).multiplyScalar(front), Y = axis(up), Z = new THREE.Vector3().crossVectors(X, Y);
  const M = new THREE.Matrix4().makeScale(0.01, 0.01, 0.01)
    .multiply(new THREE.Matrix4().makeBasis(X, Y, Z).transpose())
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  let minY = Infinity;
  for (const p of parts) { p.g.applyMatrix4(M); p.g.computeBoundingBox(); minY = Math.min(minY, /** @type {THREE.Box3} */ (p.g.boundingBox).min.y); }
  const root = new THREE.Group();
  root.name = name;
  const mat = bakedMat();
  for (const p of parts) {
    p.g.translate(0, -minY, 0);
    const color = (_, mi) => (p.mats[mi] ?? p.mats[0]).color;
    const w = /FrontLeft/i.test(p.name) ? 'wheelFL' : /FrontRight/i.test(p.name) ? 'wheelFR' : /Back/i.test(p.name) ? 'wheelBack' : null;
    if (!w) {
      const pi = paintIndex(p.g, p.mats);
      const rs = ranges(p.g);
      const base = new THREE.Mesh(gather([{ g: p.g, ranges: rs.filter((r) => r.mi !== pi) }], color), mat);
      base.name = 'body';
      root.add(base);
      if (pi >= 0) {
        const paintMat = new THREE.MeshStandardMaterial({ name: 'paint', color: p.mats[pi].color.clone(), roughness: 0.45, metalness: 0.25 });
        const paint = new THREE.Mesh(gather([{ g: p.g, ranges: rs.filter((r) => r.mi === pi) }], null), paintMat);
        paint.name = 'paint';
        root.add(paint);
      }
      continue;
    }
    const g = gather([{ g: p.g, ranges: ranges(p.g) }], color);
    g.computeBoundingBox();
    const wc = /** @type {THREE.Box3} */ (g.boundingBox).getCenter(new THREE.Vector3());
    g.translate(-wc.x, -wc.y, -wc.z);
    const wheel = new THREE.Mesh(g, mat);
    wheel.name = w;
    wheel.position.copy(wc);
    root.add(wheel);
  }
  await save(`/assets/models/cars/${name}.glb`, root);
}

/** +1 if the headlights sit on the + side of the length axis, else −1. */
function headlightSide(body, len, box) {
  const hl = body.mats.findIndex((m) => /headlight/i.test(m.name));
  const pos = body.g.attributes.position;
  let sum = 0, n = 0;
  for (const r of ranges(body.g)) {
    if (r.mi !== hl) continue;
    for (let v = r.start; v < r.start + r.count; v++) { sum += len === 'x' ? pos.getX(v) : len === 'y' ? pos.getY(v) : pos.getZ(v); n++; }
  }
  return n && sum / n < (box.min[len] + box.max[len]) / 2 ? -1 : 1;
}

/** FBXLoader nests a copy of a bone inside it for every extra mesh that uses it: the outermost copy is the real one. */
function canon(b) { while (b.parent && b.parent.isBone && b.parent.name === b.name) b = b.parent; return b; }

/** People: merge the body-part meshes into one skinned mesh with baked colors on one clean skeleton. */
async function convertPerson(name, clipsFile) {
  const src = await loader.loadAsync(`${SRC}/people/${name}.fbx`);
  src.updateMatrixWorld(true);
  /** @type {any[]} */
  const skinned = [];
  src.traverse((o) => { if (/** @type {any} */ (o).isSkinnedMesh) skinned.push(o); });
  // Props in the pack (backpack, sword, pistol) have their own bind pose: drop them, the game puts its own items in the hand.
  const props = skinned.filter((m) => PROPS.test(m.name));
  props.forEach((m) => { m.removeFromParent(); skinned.splice(skinned.indexOf(m), 1); });
  /** @type {any[]} */
  const bones = [];
  src.traverse((o) => { if (/** @type {any} */ (o).isBone && canon(o) === o) bones.push(o); });
  const inverses = bones.map((b) => b.matrixWorld.clone().invert());
  const seen = new Set();
  for (const m of skinned) m.skeleton.bones.forEach((b, i) => { const k = bones.indexOf(canon(b)); if (!seen.has(k)) { seen.add(k); inverses[k] = m.skeleton.boneInverses[i].clone(); } });
  const first = skinned[0];
  const parts = skinned.map((m) => { const g = nonIndexed(m.geometry); return { g, ranges: ranges(g), mats: matList(m.material), m }; });
  // Resolve bone indices before the nested copies are removed.
  const boneMap = parts.map((p) => p.m.skeleton.bones.map((b) => bones.indexOf(canon(b))));
  const dupes = [];
  src.traverse((o) => { if (/** @type {any} */ (o).isBone && canon(o) !== o) dupes.push(o); });
  dupes.forEach((d) => d.removeFromParent());
  if (!clipsFile) {
    const matOf = (pi, mi) => parts[pi].mats[mi] ?? parts[pi].mats[0];
    const partOf = (pi, mi) => partOfMaterial(parts[pi].m.name, matOf(pi, mi).name);
    const used = new Set(); parts.forEach((p, pi) => p.ranges.forEach((r) => used.add(`${p.m.name}/${matOf(pi, r.mi).name}=${partOf(pi, r.mi)}`)));
    log(`  ${name}: ${[...used].join('  ')}`);
    const geom = gather(parts, (pi, mi) => matOf(pi, mi).color, (pi, idx) => boneMap[pi][idx], partOf);
    const mesh = new THREE.SkinnedMesh(geom, bakedMat());
    mesh.name = 'person';
    mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
    first.parent.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones, inverses), first.bindMatrix.clone());
  }
  skinned.forEach((m) => m.removeFromParent());
  // Loose props hung on bones (a backpack, a sword) are dropped: the game puts its own items in the hand.
  const loose = [];
  src.traverse((o) => { if (/** @type {any} */ (o).isMesh && !(/** @type {any} */ (o).isSkinnedMesh)) loose.push(o); });
  loose.forEach((m) => m.removeFromParent());
  const wrap = new THREE.Group();
  wrap.name = clipsFile ? 'anims' : name;
  src.name = 'model';
  src.scale.setScalar(0.01);
  src.rotation.y = Math.PI / 2; // the pack faces +Z; the game faces +X
  wrap.add(src);
  if (!clipsFile) return save(`/assets/models/people/${name}.glb`, wrap);
  const clips = src.animations
    .map((a) => { const c = a.clone(); c.name = a.name.split('|').pop() ?? a.name; return c; })
    .filter((c) => CLIPS.includes(c.name));
  log(`clips (${clipsFile}): ${clips.map((c) => c.name).join(', ')}`);
  return save(`/assets/models/people/${clipsFile}.glb`, wrap, clips);
}

/** @param {{cars?: boolean}} [opts] cars: false converts only people */
export async function convertAll(opts = {}) {
  if (opts.cars !== false) for (const c of CARS) await convertCar(c);
  for (const p of [...PEOPLE, ...NPC_MEN, ...NPC_WOMEN]) await convertPerson(p, null);
  // Clips: one file per pack (the women's skeleton has its own proportions).
  await convertPerson(PEOPLE[0], 'anims');
  await convertPerson(NPC_WOMEN[0], 'anims_w');
  log('done');
}
