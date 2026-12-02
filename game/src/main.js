// main.js — NEONVOID's host page logic: canvas sizing, the title / playing /
// paused / game-over state machine, the frame loop, and wiring the world's
// queued sound names to the synth. It also stages the deterministic scenes
// the screenshots are taken from: open the game with ?shot=title, ?shot=action,
// ?shot=frenzy or ?shot=gameover (plus &seed=n) and it composes that scene
// and keeps it alive with a small "director" instead of player input.

import { createAudio } from './audio.js';
import { ARENA } from './config.js';
import { createInput } from './input.js';
import { createRng } from './random.js';
import { createRenderer } from './render.js';
import {
  createWorld,
  killEnemy,
  spawnAmbient,
  spawnEnemyAt,
  spawnExplosion,
  startRun,
  updateAmbient,
  updateWorld,
} from './world.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / ARENA.width, window.innerHeight / ARENA.height);
  canvas.style.width = `${Math.floor(ARENA.width * scale)}px`;
  canvas.style.height = `${Math.floor(ARENA.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * ARENA.width,
    y: ((clientY - rect.top) / rect.height) * ARENA.height,
  };
}

const input = createInput(canvas, toLogical);
input.mouse.x = 900;
input.mouse.y = 380;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') ?? 1) || 1;

let world = createWorld(createRng(shotSeed * 7919 + 13));
let mode = 'title'; // title | playing | paused | gameover
let director = null; // non-null while a ?shot= scene is being staged
let gameOverAt = 0; // performance timestamp, for the restart lockout

spawnAmbient(world, 9);

// --- screenshot staging -------------------------------------------------------

function stageShot(name, seed) {
  world = createWorld(createRng(seed * 7919 + 13));
  director = null;
  if (name === 'title') {
    spawnAmbient(world, 9);
    mode = 'title';
    return;
  }
  if (name === 'gameover') {
    world.score = 47650;
    world.hiScore = 47650;
    world.wave = 9;
    world.kills = 231;
    world.lives = -1;
    world.multiplier = 6;
    world.chain = 47;
    world.gameOver = true;
    world.player = null;
    spawnAmbient(world, 5);
    director = { kind: 'gameover', timer: 0 };
    mode = 'gameover';
    return;
  }
  // action | frenzy: a run frozen mid-flight, kept photogenic by the director.
  const frenzy = name === 'frenzy';
  startRun(world);
  world.wave = frenzy ? 8 : 3;
  world.score = frenzy ? 86320 : 12840;
  world.hiScore = 92480;
  world.lives = frenzy ? 1 : 2;
  world.chain = frenzy ? 34 : 21;
  world.multiplier = frenzy ? 4 : 3;
  world.phase = 'active';
  world.spawnQueue = [];
  const player = world.player;
  player.x = frenzy ? 600 : 470;
  player.y = frenzy ? 430 : 480;
  player.invulnerableTimer = 0; // the director refreshes this every frame
  if (frenzy) {
    player.shield = true;
    player.spreadTimer = 30;
  }
  const kinds = frenzy
    ? ['splitter', 'spitter', 'orbiter', 'pinwheel', 'weaver', 'dart', 'dart', 'weaver', 'orbiter', 'pinwheel', 'spitter', 'dart']
    : ['weaver', 'dart', 'orbiter', 'dart', 'pinwheel', 'weaver', 'dart'];
  kinds.forEach((kind, i) => {
    const angle = (i / kinds.length) * Math.PI * 2 + 0.35;
    const dist = frenzy ? 250 + (i % 3) * 90 : 230 + (i % 3) * 80;
    const x = Math.max(50, Math.min(ARENA.width - 50, player.x + Math.cos(angle) * dist));
    const y = Math.max(50, Math.min(ARENA.height - 50, player.y + Math.sin(angle) * dist * 0.78));
    spawnEnemyAt(world, kind, x, y, { state: 'active', enterTimer: 0 });
  });
  // A burst already in the air and a volley already flying.
  spawnExplosion(world, player.x + 190, player.y - 150, '#ff2e88', 1.1);
  director = { kind: name, timer: 0, boomTimer: 0.6, tableSize: kinds.length };
  mode = 'playing';
}

// Keeps a staged scene alive: the ship auto-aims and fires, fallen enemies are
// replaced at the tableau's edge, and a fresh explosion blooms now and then.
const directorInput = {
  mouse: { x: 0, y: 0 },
  moveVector: () => ({ x: 0, y: 0 }),
  firing: () => true,
};
function runDirector(dt) {
  director.timer += dt;
  director.boomTimer -= dt;
  if (director.kind === 'gameover') {
    if (director.boomTimer <= 0) {
      director.boomTimer = 1.5;
      const spots = [[430, 330], [830, 300], [620, 470], [350, 520]];
      const [x, y] = spots[Math.floor(director.timer / 1.5) % spots.length];
      spawnExplosion(world, x, y, ['#ff2e88', '#3dff7a', '#ffd72e', '#b26bff'][Math.floor(director.timer / 1.5) % 4], 0.9);
    }
    return;
  }
  const player = world.player;
  if (!player) return;
  player.invulnerableTimer = 1;
  if (director.kind === 'frenzy') player.spreadTimer = Math.max(player.spreadTimer, 5);
  // Aim at the nearest enemy; drift in a slow circle so trails curve.
  let nearest = null;
  let nearestDist = Infinity;
  for (const enemy of world.enemies) {
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = enemy;
    }
  }
  if (nearest) {
    directorInput.mouse.x = nearest.x;
    directorInput.mouse.y = nearest.y;
  }
  updateWorld(world, directorInput, dt);
  world.phase = 'active';
  world.spawnQueue = [];
  // Replace the fallen so the tableau never empties.
  const kinds = ['dart', 'weaver', 'pinwheel', 'orbiter', 'spitter', 'splitter'];
  while (world.enemies.length < director.tableSize) {
    const angle = world.rng.angle();
    const x = Math.max(50, Math.min(ARENA.width - 50, player.x + Math.cos(angle) * 330));
    const y = Math.max(50, Math.min(ARENA.height - 50, player.y + Math.sin(angle) * 250));
    spawnEnemyAt(world, kinds[world.rng.int(0, kinds.length - 1)], x, y, { state: 'active', enterTimer: 0 });
  }
  if (director.boomTimer <= 0) {
    director.boomTimer = 1.7;
    const victim = world.enemies[world.rng.int(0, world.enemies.length - 1)];
    if (victim) killEnemy(world, victim);
  }
  world.sounds.length = 0; // a staged scene stays silent
}

if (shotName) stageShot(shotName, shotSeed);

// --- state changes --------------------------------------------------------------

function beginRun() {
  audio.unlock();
  startRun(world);
  director = null;
  mode = 'playing';
}

canvas.addEventListener('mousedown', () => {
  audio.unlock();
  if (director) return;
  if (mode === 'title') beginRun();
  else if (mode === 'gameover' && performance.now() - gameOverAt > 1000) beginRun();
});

// --- the frame loop ---------------------------------------------------------------

const SOUND_MAP = {
  shoot: () => audio.shoot(),
  hit: () => audio.enemyHit(),
  explosion: () => audio.explosion(false),
  bigExplosion: () => audio.explosion(true),
  playerDown: () => audio.playerDown(),
  powerup: () => audio.powerup(),
  wave: () => audio.waveStart(),
  gameover: () => audio.gameOver(),
  orb: () => audio.orb(),
};

let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (dt > 1 / 30) dt = 1 / 30;
  if (dt <= 0) return;

  // Global keys first.
  if (input.wasPressed('KeyM')) audio.toggleMuted();
  if (mode === 'title' && input.wasPressed('Enter')) beginRun();
  else if (mode === 'gameover' && input.wasPressed('Enter') && performance.now() - gameOverAt > 1000) beginRun();
  else if ((mode === 'playing' || mode === 'paused') && (input.wasPressed('KeyP') || input.wasPressed('Escape'))) {
    mode = mode === 'playing' ? 'paused' : 'playing';
  }

  if (director) {
    if (director.kind === 'gameover') {
      updateAmbient(world, dt);
      runDirector(dt);
    } else if (director.kind === 'title') {
      updateAmbient(world, dt);
    } else {
      runDirector(dt);
    }
  } else if (mode === 'title' || mode === 'gameover') {
    updateAmbient(world, dt);
  } else if (mode === 'playing') {
    updateWorld(world, input, dt);
    for (const name of world.sounds) SOUND_MAP[name]?.();
    world.sounds.length = 0;
    if (world.gameOver) {
      mode = 'gameover';
      gameOverAt = performance.now();
      for (const enemy of world.enemies) enemy.ambient = true; // the swarm drifts off
    }
  }

  canvas.style.cursor = mode === 'playing' || mode === 'paused' ? 'none' : 'pointer';
  renderer.draw(world, { mode, mouse: input.mouse, muted: audio.muted, time: world.time });
  input.endFrame();
}
requestAnimationFrame(frame);
