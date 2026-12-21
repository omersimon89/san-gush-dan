// @ts-check
/** Vehicle tuning. Units: meters, seconds, radians. */

/**
 * @typedef {{
 *   id:string, model:string, mass?:number, length:number, width:number, height:number,
 *   maxSpeed:number, maxReverse:number, accel:number, brake:number, reverseAccel:number,
 *   rolling:number, handbrakeDecel:number, drag:number, grip:number, driftGrip:number,
 *   turnRate:number, steerFullSpeed:number, steerSpeed:number, handbrakeTurnBoost:number,
 *   parkedFriction:number, restitution:number, damageThreshold:number, damageScale:number,
 *   maxHealth:number, maxStep:number, wheelRadius:number, color:string,
 *   roll:{factor:number, max:number, parked:number},
 *   riderVisible:boolean, seat:{x:number, y:number},
 *   driverDamageThreshold:number, driverDamageScale:number,
 *   smokeOffset:{x:number, y:number},
 *   surfaceSpeed?: Record<string, number>, surfaceGrip?: Record<string, number>,
 *   floats?: boolean, landSpeed?: number,
 *   design?: string, livery?: string
 * }} VehicleSpec
 */
import { DESIGNS } from './vehicleDesigns.js';

/** @type {Record<string, VehicleSpec>} */
export const VEHICLES = {
  mazda3: {
    id: 'mazda3', model: 'mazda3', design: 'mazda',
    length: 4.5, width: 1.75, height: 1.47,
    maxSpeed: 32,          // ≈115 km/h — it's a 2008 Mazda, relax
    maxReverse: 9,
    accel: 11,
    brake: 26,
    reverseAccel: 7,
    rolling: 2.5,
    handbrakeDecel: 9,
    drag: 0.12,
    grip: 8,
    driftGrip: 1.3,
    turnRate: 2.2,
    steerFullSpeed: 6,
    steerSpeed: 5,
    handbrakeTurnBoost: 1.45,
    parkedFriction: 14,
    restitution: 0.2,
    damageThreshold: 5,
    damageScale: 3.2,
    maxHealth: 100,
    maxStep: 0.3,
    wheelRadius: 0.32,
    color: '#9a9fa5',      // tired silver-gray
    roll: { factor: 0.006, max: 0.09, parked: 0 },   // body leans out of the turn
    riderVisible: false, seat: { x: 0, y: 0 },
    driverDamageThreshold: 12, driverDamageScale: 1.2,
    smokeOffset: { x: 1.7, y: 1.05 },
  },
  ebike: {
    id: 'ebike', model: 'ebike',
    length: 1.8, width: 0.6, height: 1.1,
    maxSpeed: 15,          // ≈54 km/h. The sticker says 25.
    maxReverse: 1.5,
    accel: 7.5,
    brake: 14,
    reverseAccel: 2,
    rolling: 1.5,
    handbrakeDecel: 8,
    drag: 0.15,
    grip: 12,
    driftGrip: 3,
    turnRate: 3.4,
    steerFullSpeed: 3,
    steerSpeed: 7,
    handbrakeTurnBoost: 1.3,
    parkedFriction: 12,
    restitution: 0.3,
    damageThreshold: 6,
    damageScale: 2,
    maxHealth: 60,
    maxStep: 0.35,
    wheelRadius: 0.33,
    color: '#262626',
    roll: { factor: -0.03, max: 0.45, parked: -0.14 }, // a bike leans INTO the turn; parked on its kickstand
    riderVisible: true, seat: { x: -0.2, y: 0.82 },
    driverDamageThreshold: 7, driverDamageScale: 3,
    smokeOffset: { x: 0.2, y: 0.5 },
    surfaceSpeed: { road: 1, sidewalk: 1, plaza: 0.95, grass: 0.7 }, // couriers own the sidewalk
    mass: 110,
  },
};
VEHICLES.mazda3.mass = 1300;

/** Shared base for the AI-driven cars. */
const CAR = { ...VEHICLES.mazda3, design: undefined, riderVisible: false, mass: 1300 };

/** Ambient traffic: the family sedan, in assorted colors. */
VEHICLES.sedan = {
  ...CAR, id: 'sedan', model: 'sedan', design: 'sedan',
  maxSpeed: 24, accel: 8, maxHealth: 90, color: '#c9ccd1', smokeOffset: { x: 1.7, y: 1.0 },
};
/** Police patrol car (the liftback cruiser). A bit slower than the Mazda flat out, so escaping is possible. */
VEHICLES.police = {
  ...CAR, id: 'police', model: 'police', design: 'cruiser', livery: 'police',
  maxSpeed: 29, accel: 12, grip: 9, turnRate: 2.3, maxHealth: 140, mass: 1500, color: '#f4f6f8', smokeOffset: { x: 1.7, y: 1.05 },
};
/** Special-unit van: slow, heavy, rams hard. */
VEHICLES.van = {
  ...CAR, id: 'van', model: 'van', design: 'van', livery: 'policeVan',
  maxSpeed: 26, accel: 9, grip: 7, turnRate: 1.9, maxHealth: 240, mass: 2600, color: '#2c3440', smokeOffset: { x: 2.0, y: 1.9 },
};
/** More traffic: the small hatch, the crossover, the taxi, the coupe, the delivery van, the city bus. */
VEHICLES.hatch = { ...VEHICLES.sedan, id: 'hatch', design: 'hatch', maxSpeed: 23, mass: 1150, maxHealth: 80 };
VEHICLES.suv = { ...VEHICLES.sedan, id: 'suv', design: 'suv', maxSpeed: 24, mass: 1600, maxHealth: 115, grip: 7.5, maxStep: 0.4 };
VEHICLES.taxi = { ...VEHICLES.sedan, id: 'taxi', design: 'taxi', livery: 'taxi', maxSpeed: 26, color: '#f1f1ee', mass: 1500 };
VEHICLES.sports = { ...VEHICLES.sedan, id: 'sports', design: 'sports', maxSpeed: 38, accel: 15, grip: 9.5, turnRate: 2.4, mass: 1400, maxHealth: 85, color: '#c1121f' };
VEHICLES.delivery = { ...VEHICLES.van, id: 'delivery', livery: 'delivery', maxSpeed: 24, color: '#f4f4f2', maxHealth: 160, mass: 2300 };
VEHICLES.bus = {
  ...CAR, id: 'bus', model: 'bus', design: 'bus', livery: 'bus', maxSpeed: 19, accel: 5, brake: 14, grip: 6, turnRate: 1.3, steerFullSpeed: 5,
  maxHealth: 400, mass: 11000, color: '#f3f4f1', smokeOffset: { x: -5.2, y: 2.6 }, maxStep: 0.4,
};
/** Every car that has a design takes its size and wheel size from it (physics and the model always agree). */
for (const s of Object.values(VEHICLES)) {
  const D = s.design && DESIGNS[s.design];
  if (D) Object.assign(s, { length: D.L, width: D.W, height: D.H, wheelRadius: D.wr });
}
/** Riot-unit motorcycle: fast, nimble, fragile. */
VEHICLES.moto = {
  ...VEHICLES.ebike, id: 'moto', model: 'moto', length: 2.1, width: 0.7, height: 1.2,
  maxSpeed: 31, accel: 13, brake: 18, turnRate: 3.0, maxHealth: 55, mass: 250, color: '#1d2a44',
  surfaceSpeed: { road: 1, sidewalk: 0.95, plaza: 0.9, grass: 0.7 }, riderVisible: false,
  roll: { factor: -0.03, max: 0.45, parked: -0.14 },
};
/** A civilian scooter in traffic, rider included. */
VEHICLES.scooter = { ...VEHICLES.moto, id: 'scooter', model: 'scooter', maxSpeed: 22, accel: 9, color: '#e9ecef' };
/** A plain bicycle (Yom Kippur): pedal power only, but it goes anywhere a person can. */
VEHICLES.bicycle = {
  ...VEHICLES.ebike, id: 'bicycle', model: 'bicycle', length: 1.75, width: 0.55, maxSpeed: 9, accel: 4.5, brake: 10, maxHealth: 40, mass: 14,
  wheelRadius: 0.34, color: '#e63946', seat: { x: -0.18, y: 0.86 }, surfaceSpeed: { road: 1, sidewalk: 1, plaza: 1, grass: 0.75, sand: 0.5, dirt: 0.8 },
};

/** The RZR buggy: king of the sand, embarrassing in the city. */
VEHICLES.rzr = {
  ...CAR, id: 'rzr', model: 'rzr', length: 3.2, width: 1.7, height: 1.8,
  maxSpeed: 27, accel: 13, brake: 22, grip: 9, turnRate: 2.6, maxHealth: 85, mass: 700, maxStep: 0.45,
  wheelRadius: 0.42, color: '#e85d04', smokeOffset: { x: -1.2, y: 1.0 },
  surfaceSpeed: { road: 0.78, sidewalk: 0.72, plaza: 0.7, grass: 0.9, sand: 1, salt: 1, dirt: 1, seabed: 0.5 },
  surfaceGrip: { salt: 0.7, sand: 1, dirt: 1 },
  riderVisible: true, seat: { x: -0.2, y: 1.08 }, roll: { factor: 0.008, max: 0.1, parked: 0 },
  driverDamageThreshold: 10,
};
/** A plastic kayak. Useless on land; the fastest thing around in a flood. */
VEHICLES.kayak = {
  ...CAR, id: 'kayak', model: 'kayak', length: 3.4, width: 0.8, height: 0.5,
  maxSpeed: 13, maxReverse: 3, accel: 6, brake: 8, reverseAccel: 3, grip: 5, driftGrip: 2, turnRate: 2.4, steerFullSpeed: 1.5,
  maxHealth: 50, mass: 25, maxStep: 0.6, wheelRadius: 0.3, color: '#ffd400',
  roll: { factor: -0.012, max: 0.18, parked: 0 }, riderVisible: true, seat: { x: 0, y: 0.18 },
  smokeOffset: { x: 0, y: 0.4 }, floats: true, landSpeed: 0.06, driverDamageThreshold: 30,
};

/** A rental jet-ski at Eilat's pier. Like the kayak it only goes on water — but fast. */
VEHICLES.jetski = {
  ...VEHICLES.kayak, id: 'jetski', model: 'jetski', length: 3.0, width: 1.15, height: 0.9,
  maxSpeed: 24, accel: 11, brake: 10, grip: 4, driftGrip: 1.6, turnRate: 2.2, steerFullSpeed: 3, maxHealth: 70, mass: 300,
  color: '#ff6b35', seat: { x: -0.2, y: 0.55 }, roll: { factor: -0.02, max: 0.3, parked: 0 }, landSpeed: 0.04,
};

export const MS_TO_KMH = 3.6;

/**
 * Flyable planes (physics/PlaneBody.js). Speeds in m/s: vStall = needs this much to fly, vFull = full control,
 * thrust = m/s² at full throttle, drag × speed² slows you, sinkMax = how fast you drop without lift,
 * landSink = the hardest touchdown (m/s down) that still counts as a landing, rotate = nose-up angle on the takeoff roll.
 */
const PLANE = {
  driverDamageThreshold: 18, driverDamageScale: 0.6,
  rollFriction: 0.6, brake: 9, throttleRate: 0.6, maxPitch: 0.6, maxRoll: 1.1, ceiling: 380, pitchTrim: 0.3,
  crashDamage: 45, rotate: 0.18, reach: 6,
};
/** A little high-wing prop plane: slow, forgiving, short takeoff. */
export const PLANES = {
  cessna: {
    ...PLANE, id: 'cessna', model: 'cessna', length: 8, span: 11, width: 2.6, height: 2.7, maxHealth: 120, color: '#f4f4f2', stripe: '#c1121f',
    vStall: 20, vFull: 30, vMax: 58, thrust: 5, drag: 0.0015, pitchRate: 0.85, rollRate: 1.7, turnRate: 0.75, taxiTurn: 1.3, landSink: 5, sinkMax: 9,
  },
  /** A business jet: fast, heavy, needs the whole runway. */
  jet: {
    ...PLANE, id: 'jet', model: 'jet', length: 15, span: 13, width: 3.2, height: 4.2, maxHealth: 160, color: '#e9eef2', stripe: '#1d3557',
    vStall: 36, vFull: 52, vMax: 115, thrust: 8.5, drag: 0.00064, pitchRate: 0.6, rollRate: 1.5, turnRate: 0.55, taxiTurn: 0.9, landSink: 4.5, sinkMax: 12,
    reach: 8,
  },
};
