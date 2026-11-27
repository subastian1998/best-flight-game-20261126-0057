// Sky Courier 3D — shared tuning numbers for the whole game.
// One place holds every constant so the physics, the missions, the
// terrain and the renderer always agree about the world they live in.

/** Terrain extents in metres: x across, z along the flight path. */
export const WORLD = {
  width: 1400,
  depth: 1800,
  /** Sea level. Terrain below this is water. */
  seaLevel: 0,
};

/** The runway: a flat strip the missions end on, along +z at x = 0. */
export const RUNWAY = {
  /** Height of the flat strip above sea level. */
  height: 8,
  /** Centre line x. */
  x: 0,
  /** Half width of the strip. */
  halfWidth: 18,
  /** Where the strip starts and ends along z. */
  zStart: 470,
  zEnd: 730,
};

/** Hand-tuned arcade flight model (no physics library). */
export const PHYSICS = {
  /** Thrust acceleration at full throttle, m/s^2. */
  thrust: 42,
  /** Drag coefficient; terminal speed at full throttle is ~195 m/s. */
  drag: 0.0011,
  /** Below this speed the wing stops lifting and the plane sinks. */
  stallSpeed: 55,
  /** Extra drag while the airbrake (Space) is held. */
  brakeDrag: 0.004,
  /** Flaps: lower stall speed, more drag everywhere. */
  flapStall: 40,
  flapDrag: 0.0016,
  /** How fast the nose follows the pitch keys, rad/s at full authority. */
  pitchRate: 1.25,
  /** Steepest climb / dive the pilot can command, radians. */
  maxPitch: 0.55,
  /** How far the wings can bank, radians. */
  maxRoll: 0.95,
  /** How fast the wings roll, rad/s. */
  rollRate: 2.2,
  /** Turn rate per radian of bank at full speed, rad/s. */
  turnRate: 0.55,
};

/** Fuel: start amounts per mission live in rings.js; these are the rates. */
export const FUEL = {
  /** Burn per second at idle throttle. */
  idleBurn: 0.22,
  /** Extra burn per second at full throttle. */
  throttleBurn: 1.05,
  /** Fuel handed back for each ring flown through. */
  ringBonus: 6,
};

/** Scoring. */
export const SCORE = {
  ring: 100,
  ringSpeedBonus: 1,
  landing: 200,
  smoothLanding: 150,
  fuelLeftPerUnit: 2,
};

/** Landing windows: what counts as a landing instead of a crash. */
export const LANDING = {
  /** Touchdown sink rate allowed, m/s. */
  maxSink: 6,
  /** Nose angle allowed at touchdown, radians. */
  maxPitch: 0.22,
  /** Ground speed allowed at touchdown, m/s. */
  maxSpeed: 120,
  /** Sink rate below this is a "butter" landing. */
  smoothSink: 2.8,
};

/** Palette: one warm dusk style for sky, sea and hills. */
export const COLORS = {
  sky: 0x2c3e6e,
  fog: 0xdd9160,
  sun: 0xffd98a,
  hemiSky: 0xffe0b3,
  hemiGround: 0x3a5a3a,
  sea: 0x2e6f8e,
  grass: 0x5d7a52,
  grassDark: 0x47603a,
  sand: 0xc2a878,
  rock: 0x8a7f74,
  runway: 0x3a3f4a,
  runwayLine: 0xf2e9c9,
  ring: 0xffd94d,
  ringEmissive: 0xcc8a00,
  planeBody: 0xe8543f,
  planeWing: 0xf4f0e4,
  planeGlass: 0x9fd4e8,
  trunk: 0x6b4a2f,
  canopy: 0x3f6b34,
  cloud: 0xfff2dd,
};
