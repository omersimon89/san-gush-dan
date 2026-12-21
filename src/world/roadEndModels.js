// @ts-check
import * as THREE from 'three';
import { canvasTexture, HEBREW_FONT } from '../render/materials.js';
import { HE } from '../ui/strings.he.js';

/**
 * Permanent dead ends (layout/roadEnds.js): a red-white striped end board across the road on two posts, and the blue
 * "no through road" sign (a white T with a red bar) with an "אין מוצא" plate, standing on the shoulder before it.
 * @param {any} chunks @param {any} layout @param {(x:number, z:number) => number} ground
 */
export function buildRoadEndModels(chunks, layout, ground) {
  const ends = layout.props.deadEnds ?? [], signs = layout.props.deadEndSigns ?? [];
  if (!ends.length && !signs.length) return;
  const stripes = canvasTexture(256, 32, (g, w, h) => {
    for (let i = -2; i < 18; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#d11f1f';
      g.beginPath(); g.moveTo(i * 16, h); g.lineTo(i * 16 + 16, h); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill();
    }
  });
  stripes.wrapS = THREE.RepeatWrapping;
  const plate = canvasTexture(128, 160, (g, w) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, 160);
    g.fillStyle = '#1452a8'; g.fillRect(6, 6, w - 12, 116);
    g.fillStyle = '#ffffff'; g.fillRect(w / 2 - 9, 44, 18, 70);
    g.fillStyle = '#d11f1f'; g.fillRect(22, 26, w - 44, 20);
    g.fillStyle = '#111111'; g.font = `800 28px ${HEBREW_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText(HE.world.deadEnd, w / 2, 142);
  });
  const post = new THREE.MeshLambertMaterial({ color: '#9aa0a6' });
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6);
  for (const e of ends) {
    const g = chunks.get(e.x, e.z), y = ground(e.x, e.z), mat = new THREE.MeshLambertMaterial({ map: stripes.clone() });
    mat.map.repeat.set(e.len / 4, 1); mat.map.needsUpdate = true;
    // Box faces: ±x (the broad striped faces, across the road), ±y, ±z.
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, e.len - 0.4), [mat, mat, post, post, post, post]);
    board.position.set(e.x, y + 0.85, e.z);
    board.rotation.y = -e.angle;
    board.castShadow = true;
    g.add(board);
    const sx = -Math.sin(e.angle), sz = Math.cos(e.angle);
    for (const o of [-(e.len / 2 - 0.5), e.len / 2 - 0.5]) {
      const p = new THREE.Mesh(postGeo, post);
      p.position.set(e.x + sx * o, ground(e.x + sx * o, e.z + sz * o) + 0.55, e.z + sz * o);
      p.scale.y = 1.1;
      g.add(p);
    }
  }
  const face = new THREE.MeshLambertMaterial({ map: plate, side: THREE.DoubleSide });
  const faceGeo = new THREE.PlaneGeometry(0.62, 0.78);
  for (const s of signs) {
    const g = chunks.get(s.x, s.z), y = ground(s.x, s.z);
    const p = new THREE.Mesh(postGeo, post);
    p.position.set(s.x, y + 1.15, s.z); p.scale.y = 2.3;
    g.add(p);
    const f = new THREE.Mesh(faceGeo, face);
    f.position.set(s.x + Math.cos(s.angle) * 0.07, y + 2.25, s.z + Math.sin(s.angle) * 0.07);
    f.rotation.y = Math.atan2(Math.cos(s.angle), Math.sin(s.angle));
    g.add(f);
  }
}
