// config.js — NEONVOID tuning constants: arena, player, weapons, enemies, waves.
// Every gameplay number lives here so the rest of the code reads as rules, not magic numbers.

export const ARENA = {
  width: 1280,
  height: 800,
  wallPadding: 14, // ships and enemies bounce off an inset rectangle, not the very edge
};

export const PLAYER = {
  radius: 11,
  thrust: 2600, // px/s^2 of acceleration from the movement keys
  damping: 4.2, // velocity decay per second when no key is held
  maxSpeed: 430,
  lives: 3,
  respawnDelay: 1.25, // seconds between death and respawn
  invulnerableTime: 2.6, // seconds of spawn protection after a respawn
  shockwaveRadius: 150, // respawn blast that clears nearby enemies (no score)
};

export const WEAPON = {
  bulletSpeed: 920,
  bulletRadius: 3,
  bulletLife: 0.85, // seconds before a bullet fades out
  fireInterval: 0.145, // seconds between shots
  rapidFireInterval: 0.08, // with the Rapid power-up
  spreadCount: 3, // projectiles per shot with the Spread power-up
  spreadAngle: 0.16, // radians between spread projectiles
};

export const MULTIPLIER = {
  killsPerStep: 9, // chained kills needed to raise the multiplier by one
  max: 10,
};

export const POWERUP = {
  dropChance: 0.11, // chance an enemy kill drops a power-up
  lifetime: 9, // seconds a dropped power-up drifts before fading
  magnetRadius: 110, // distance at which a power-up homes to the player
  spreadTime: 12,
  rapidTime: 10,
};

// Enemy catalogue: one entry per kind, in the order waves unlock them.
// points are multiplied by the current score multiplier when the enemy dies.
export const ENEMIES = {
  dart:     { radius: 13, hp: 1, speed: 148, points: 50,  cost: 1, color: '#ff2e88', unlockWave: 1 },
  weaver:   { radius: 14, hp: 1, speed: 128, points: 75,  cost: 2, color: '#3dff7a', unlockWave: 2 },
  pinwheel: { radius: 15, hp: 2, speed: 168, points: 100, cost: 2, color: '#ffd72e', unlockWave: 3 },
  orbiter:  { radius: 14, hp: 2, speed: 185, points: 125, cost: 3, color: '#ff8b2e', unlockWave: 4 },
  splitter: { radius: 21, hp: 3, speed: 74,  points: 150, cost: 4, color: '#b26bff', unlockWave: 5 },
  spitter:  { radius: 16, hp: 2, speed: 96,  points: 175, cost: 4, color: '#ff4545', unlockWave: 6 },
};

export const WAVE = {
  baseBudget: 5, // spawn points available on wave 1
  budgetPerWave: 3, // extra spawn points per wave
  groupDelay: 0.9, // seconds between spawn groups inside a wave
  announceTime: 1.7, // seconds the WAVE banner shows before spawning starts
  clearTime: 1.4, // calm seconds between the last kill of a wave and the next banner
};

export const PARTICLES = {
  max: 900, // hard cap so a frenzy can never stall the frame
  explosionCount: 22, // sparks per enemy explosion
  explosionSpeed: 340,
};
