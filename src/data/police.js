// @ts-check
/** Wanted level, police response per star, traffic and pedestrians. Units: meters, seconds. */

export const WANTED = {
  /** Heat needed for ★1…★5. */
  thresholds: [20, 70, 150, 260, 400],
  max: 480,
  /** Unseen for this long (+ per star) before the heat starts to cool. */
  searchDelay: 4,
  searchPerStar: 1.2,
  /** Heat lost per second while searching; below ★1, heat cools on its own. */
  decay: 16,
  calmDecay: 6,
  /** Kombina per star when you shake them off. */
  escapeReward: 12,
  /** Minor crimes with no stars: the first is a warning (heat up to warnCap × the ★1 threshold); a second within warnWindow s counts. */
  warnWindow: 30, warnCap: 0.7,
  /** The same crime counts at most once per this many seconds (a bump lasts several physics steps). */
  repeatCooldown: 1.5,
  /** One crime raises at most one star (heat stops this far past the next threshold); stars go up at most once per starUpEvery s. */
  overshoot: 4, starUpEvery: 6,
  crimes: {
    pedHit: { heat: 22, minor: true },
    carjack: { heat: 22, minor: true },
    copHit: { heat: 60 },
    policeCarHit: { heat: 24, minor: true },
    recklessCrash: { heat: 8, needsWitness: true, minor: true },
    droneDown: { heat: 20 },
    policeDroneDown: { heat: 40 },
    guardStun: { heat: 15 },
    gunfire: { heat: 14, needsWitness: true },
    explosion: { heat: 30, needsWitness: true },
    heliHit: { heat: 60 },
    boarHit: { heat: 0 },
    /** Highway checkpoints (systems/Highway.js): blowing through one; being recognized at one while wanted. */
    checkpointRun: { heat: 22, minor: true },
    checkpointSpotted: { heat: 18 },
    /** Knocking someone down in the pastry queue (everyone's filming). */
    queueHit: { heat: 14, needsWitness: true, minor: true },
  },
};

/** Who comes after you at each star level (index = stars). */
export const RESPONSE = [
  { inspectors: 0, officers: 0, cars: 0, motos: 0, vans: 0, drones: 0, heli: false, roadblocks: false },
  { inspectors: 2, officers: 0, cars: 0, motos: 0, vans: 0, drones: 0, heli: false, roadblocks: false },
  { inspectors: 1, officers: 0, cars: 2, motos: 0, vans: 0, drones: 0, heli: false, roadblocks: false },
  { inspectors: 0, officers: 0, cars: 2, motos: 2, vans: 0, drones: 0, heli: false, roadblocks: false },
  { inspectors: 0, officers: 0, cars: 3, motos: 2, vans: 0, drones: 2, heli: false, roadblocks: true },
  { inspectors: 0, officers: 0, cars: 2, motos: 2, vans: 2, drones: 2, heli: true, roadblocks: true },
];

export const POLICE = {
  sight: 50,              // line-of-sight range for units on the ground
  droneSight: 40,
  spawnMin: 55, spawnMax: 100, footSpawnMin: 35, footSpawnMax: 60,
  despawn: 150,
  spawnEvery: 2.4,        // at most one new unit per this many seconds
  /** Seconds after reaching each star level before its first new unit shows up (index = stars). */
  responseDelay: [0, 6, 5, 4, 3, 3],
  /** Pursuit cars cruise at this share of their top speed. */
  pursuitSpeed: 0.84,
  bustRange: 1.5, bustTime: 2.6, carBustTime: 3.4, carBustSpeed: 1.2, bustRecover: 0.9,
  bustFine: 0.3, minFine: 10, bustOverlay: 2.6,
  deployRange: 16, pinRange: 5,        // a patrol car this close to you on foot stops and an officer jumps out
  ticket: { every: 4, damage: 3, fine: 2, range: 1.6 },
  roadblockEvery: 22, roadblockLife: 45, roadblockMin: 40, roadblockMax: 110,
  heli: { alt: 28, speed: 16, spot: 7 },
  officerMove: { walkSpeed: 4.0, sprintSpeed: 5.9, accel: 16, airAccel: 6, turnRate: 9, jumpSpeed: 6, radius: 0.35, stepDown: 0.35 },
  inspectorMove: { walkSpeed: 3.2, sprintSpeed: 4.6, accel: 14, airAccel: 6, turnRate: 8, jumpSpeed: 5, radius: 0.38, stepDown: 0.35 },
};

/**
 * Municipal inspector drones (fines from the sky): they warn first, then ticket on a cooldown,
 * and lose interest after a few tickets. Police drones (★4+) are stricter.
 */
export const DRONES = {
  municipal: { patrolSpeed: 8, chaseSpeed: 10, spot: 16, lose: 34, fireRange: 12, fireEvery: 7, warnTime: 3.5, maxTickets: 2, bored: 30 },
  police: { spot: 70, lose: 120, fireEvery: 3.5, warnTime: 2, maxTickets: 99, chaseSpeed: 13 },
  /** No two tickets (from any drones) closer together than this (s). */
  ticketGap: 6,
};

export const TRAFFIC = {
  laneOffset: 3,
  maxCars: 10,
  spawnMin: 50, spawnMax: 110, despawn: 135,
  cruise: 11, turnSpeed: 6, slowZone: 18, lookahead: 9,
  gap: 6, gapPerSpeed: 1.1, laneHalfWidth: 2.2,
  honkAfter: 1.5,
  stuckDespawn: 8,
  colors: ['#f4f4f0', '#c9ccd1', '#2b2d31', '#b3261e', '#1f4e9c', '#e0c341', '#5d7d5a', '#7a4b2a'],
  /** The jam: the northbound Ayalon, which never moves. Ever. */
  jam: { road: 'ayalon', dir: -1, from: 112, to: -40, spacing: 8, speed: 1.4 },
};

export const PEDESTRIANS = {
  count: 34, curbOffset: 2.3, turnChance: 0.35,
  /** Walkers this far from the player are moved to a sidewalk near them, out of sight. */
  recycleFar: 110, recycleMin: 45, recycleMax: 90,
  walk: 1.4, run: 5.5, fleeTime: 4, fleeRadius: 14, downTime: 4, radius: 0.35,
  hitSpeed: 4, chatterChance: 0.004,
  /** How fast walkers turn to face their new heading (1/s; drawing only). */
  turnRate: 9,
  shirts: ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#ffb703', '#8ac926', '#ff99c8', '#6a4c93', '#f4a261', '#2a9d8f'],
  pants: ['#1d3557', '#2b2b2b', '#6b705c', '#a5a58d', '#3d405b', '#b5838d'],
  skins: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'],
  hair: ['#1b1b1b', '#4a2c17', '#8c6a43', '#d8c08a', '#9b9b9b'],
};
