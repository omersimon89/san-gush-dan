// @ts-check
import { PlaneBody } from '../physics/PlaneBody.js';
import { buildPropPlane, buildJet, posePlane } from '../render/models/planeModels.js';
import { drawPose } from '../core/math.js';

/**
 * A flyable plane: PlaneBody + model. Shaped like a Vehicle where the crew code needs it (body, spec, driver,
 * reach, respawn), so a crew member "in" a plane is simply `p.vehicle === plane`.
 */
export class Plane {
  /** @param {any} spec data/vehicles.js PLANES @param {{x:number, z:number, angle:number}} spot @param {import('three').Scene} scene */
  constructor(spec, spot, scene) {
    this.spec = spec;
    this.spot = spot;
    this.plane = true;
    this.role = 'plane';
    this.reach = spec.reach;
    /** @type {any} */ this.driver = null;
    this.body = new PlaneBody(spec, spot.x, spot.z, spot.angle);
    /** @type {any} */ (this.body).vehicle = this;
    const m = spec.model === 'jet' ? buildJet(spec) : buildPropPlane(spec);
    this.root = m.root; this.prop = m.prop;
    scene.add(this.root);
    this._p = { x: 0, y: 0, z: 0, angle: 0 };
    this.wreckT = 0;
  }

  respawn() { this.body.reset(this.spot.x, this.spot.z, this.spot.angle); this.wreckT = 0; }

  /** @param {number} dt @param {number} t render interpolation */
  sync(dt, t) {
    const b = this.body, p = drawPose(b, t, this._p);
    posePlane(this.root, p.x, p.y, p.z, p.angle, b.pitch, b.roll);
    if (this.prop) this.prop.rotation.x += dt * (b.alive ? 6 + b.throttle * 60 : 0);
    // A wreck lies on its side until it's towed back.
    if (!b.alive) this.root.rotation.x = 0.5;
  }
}
