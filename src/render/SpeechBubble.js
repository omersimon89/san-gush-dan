// @ts-check
import * as THREE from 'three';
import { HEBREW_FONT } from './materials.js';

/** A comic speech bubble (RTL Hebrew) floating over someone's head. Always faces the camera. */
export class SpeechBubble {
  /** @param {THREE.Object3D} scene */
  constructor(scene, width = 2.0) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320; this.canvas.height = 128;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.sprite.scale.set(width, width * 0.4, 1);
    this.sprite.visible = false;
    this.sprite.renderOrder = 10;
    scene.add(this.sprite);
    this.time = 0;
    this.text = '';
  }

  /** @param {string} text @param {number} [seconds] */
  say(text, seconds = 1.8) {
    if (text !== this.text) { this.text = text; this.#draw(); }
    this.time = seconds;
    this.sprite.visible = true;
  }

  /** Follow a point (x, top-of-head y, z). @param {number} dt */
  update(dt, x, y, z) {
    if (this.time <= 0) return;
    this.time -= dt;
    this.sprite.position.set(x, y + 0.45, z);
    /** @type {THREE.SpriteMaterial} */ (this.sprite.material).opacity = Math.min(1, this.time * 3);
    if (this.time <= 0) this.sprite.visible = false;
  }

  #draw() {
    const g = /** @type {CanvasRenderingContext2D} */ (this.canvas.getContext('2d'));
    const w = this.canvas.width, h = this.canvas.height, r = 22, bh = h - 26;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 5;
    g.beginPath();
    g.moveTo(r, 4); g.lineTo(w - r, 4); g.quadraticCurveTo(w - 4, 4, w - 4, r);
    g.lineTo(w - 4, bh - r); g.quadraticCurveTo(w - 4, bh, w - r, bh);
    g.lineTo(w / 2 + 16, bh); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 - 12, bh);
    g.lineTo(r, bh); g.quadraticCurveTo(4, bh, 4, bh - r); g.lineTo(4, r); g.quadraticCurveTo(4, 4, r, 4);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#111111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    let size = 46;
    g.font = `800 ${size}px ${HEBREW_FONT}`;
    const tw = g.measureText(this.text).width;
    if (tw > w - 36) { size = Math.floor((size * (w - 36)) / tw); g.font = `800 ${size}px ${HEBREW_FONT}`; }
    g.fillText(this.text, w / 2, bh / 2 + 3);
    this.texture.needsUpdate = true;
  }
}
