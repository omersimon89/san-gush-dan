// @ts-check
/** Dynamic world events and map hazards. Units: meters, seconds. */

export const EVENTS = {
  /** First event after this long, then one every `gap` seconds (random in range). Debug keys 7 / 8 / 9 start one now. */
  firstDelay: 140,
  gap: [180, 300],
  order: ['pastry', 'flood', 'yomKippur'],

  yomKippur: {
    duration: 150,
    cyclists: 36,
    cyclistSpeed: [3.5, 7],
    /** Disapproval per second while driving a car faster than `minSpeed` (bikes and kayaks are fine). */
    rate: 7, minSpeed: 3, decay: 4, max: 100,
    throwAt: 30, throwEvery: 4.5, throwDamage: 3,
    blockAt: 70, blockEvery: 14,
    spawnRadius: [20, 90], recycleFar: 110,
    sunsetAt: 0.75,          // fraction of the event where the sky turns orange
  },

  flood: {
    duration: 140,
    rise: 14, fall: 18,      // seconds to fill / drain
    kayaks: 3,               // spawned in the sunken Ayalon, nearest the player
    kayakZ: [-75, 80],       // the flat trench floor (where the water stands)
    rainDrops: 1400, rainArea: 60, rainSpeed: 26,
  },

  pastry: {
    duration: 160,
    crowd: 64,
    spacing: 0.75, rows: 4,  // meters between people along the queue; rows from the sidewalk into the street
    /** Hidden while on foot this close to the queue line; heat cools this much faster. */
    hideDist: 2.2, hideDecay: 3,
    chatterEvery: 2.2,
    /** Real animated people (pack models): how many, the line (pairs), how often the front is served, how they move. */
    people: 30, line: { rows: 2, spacing: 0.85, rowStep: 0.8, serveEvery: 7 },
    walk: 1.1, shuffle: 0.7, arrive: 0.12, leaveDist: 14, animRange: 110,
    /** Pushing through: how close, how hard, how long they stay annoyed; knocked over (weapons): how long they're down. */
    pushR: 0.6, pushMove: 0.35, pushCd: 1.5, downTime: 4, fidget: [3, 9],
  },
};

export const HAZARDS = {
  sinkhole: { trigger: 0.7, damage: 30, carDamage: 40 },  // trigger = fraction of the radius
  crater: { hideSight: 12, hideDecay: 2.5 },              // police see you down there only this close
  toastCooldown: 45,
  /** Route 90: a hidden sinkhole opens when you come this close, and closes again once you're closeDist away. */
  sudden: { openDist: 22, closeDist: 260 },
  /** Mud pool: slows you down; the Taba gate turns you back. */
  mudSlow: 1.2,
};

/**
 * שרשר המלך — a rare street "royal" who strolls the sidewalks near you for a while. Greet him (F) for Kombina.
 * Times in seconds; he only shows up when nobody's chasing you, on a sidewalk out of sight.
 */
export const KING = {
  firstAfter: 150, every: [240, 480], chance: 0.5,
  life: 100, spawnMin: 22, spawnMax: 45, despawnFar: 140,
  walk: 1.1, talkRange: 3.2, reward: 40, lineEvery: 7, leaveAfterGreet: 6,
  hitSpeed: 4, downTime: 3.5,
};
