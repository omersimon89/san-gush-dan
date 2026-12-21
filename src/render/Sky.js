// @ts-check
import * as THREE from 'three';
import { GRAPHICS } from '../data/graphics.js';

/**
 * The sky dome: a gradient from the zenith to a hazy horizon that melts into the fog, a sun disc with a glow,
 * and drifting fbm clouds. One shader, drawn behind everything and centered on the camera.
 * The same uniforms feed a second copy in `envScene`, which the renderer turns into the PBR environment map.
 */

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww * vec4(1.0, 1.0, 0.99995, 1.0);
}`;

const FRAG = /* glsl */`
uniform vec3 uTop, uHorizon, uGround, uFog, uSunDir, uSunColor, uCloudColor;
uniform float uTime, uCloud, uSunDisc, uClouds, uSunBoost;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
  col = mix(col, uGround, clamp(-h * 5.0, 0.0, 1.0));
  col = mix(col, uFog, pow(1.0 - clamp(abs(h) * 1.6, 0.0, 1.0), 6.0) * 0.9);   // horizon haze = fog color
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 12.0) * 0.18 + pow(s, 220.0) * 0.6) * uSunBoost;  // glow
  col += uSunColor * smoothstep(uSunDisc, uSunDisc + 0.0003, s) * 8.0 * uSunBoost; // disc (HDR: blooms)
  if (h > 0.0 && uClouds > 0.5) {
    vec2 uv = d.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.6, uTime * 0.25);
    float n = fbm(uv);
    float c = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.32, n) * smoothstep(0.0, 0.22, h);
    vec3 cc = mix(uCloudColor, uCloudColor * 0.68, smoothstep(0.55, 1.0, n));
    cc += uSunColor * pow(s, 6.0) * 0.35;
    col = mix(col, cc, c * 0.92);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    const S = GRAPHICS.sky;
    this.uniforms = {
      uTop: { value: new THREE.Color(S.top) }, uHorizon: { value: new THREE.Color(S.horizon) },
      uGround: { value: new THREE.Color(S.ground) }, uFog: { value: new THREE.Color(GRAPHICS.fog.color) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(S.sunColor) },
      uCloudColor: { value: new THREE.Color(S.cloudColor) }, uCloud: { value: S.cloudCover },
      uTime: { value: 0 }, uSunDisc: { value: S.sunDisc }, uClouds: { value: 1 }, uSunBoost: { value: 1 },
    };
    const mat = (boost) => new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uSunBoost: { value: boost } }, vertexShader: VERT, fragmentShader: FRAG,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    const geo = new THREE.SphereGeometry(400, 32, 16);
    this.mesh = new THREE.Mesh(geo, mat(1));
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'sky';
    scene.add(this.mesh);
    /** A copy for the environment map (softer sun so reflections don't blow out). */
    this.envScene = new THREE.Scene();
    const envMesh = new THREE.Mesh(geo, mat(0.25));
    envMesh.frustumCulled = false;
    this.envScene.add(envMesh);
  }

  /** @param {THREE.Vector3} dir toward the sun */
  setSunDir(dir) { this.uniforms.uSunDir.value.copy(dir).normalize(); }

  /** @param {boolean} on */
  setClouds(on) { this.uniforms.uClouds.value = on ? 1 : 0; }

  /** Follow the camera and drift the clouds. @param {THREE.Camera} camera @param {number} dt */
  update(camera, dt) {
    this.mesh.position.copy(camera.position);
    this.uniforms.uTime.value += dt * GRAPHICS.sky.cloudSpeed;
  }
}
