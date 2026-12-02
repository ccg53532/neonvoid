// world.js — NEONVOID's simulation: the player ship, bullets, geometric enemy
// hunters, particles, power-ups and the wave director. Pure state and rules;
// rendering (render.js) and sound (audio.js) only read what happens here.
// Sound requests are queued as names in world.sounds for the host to play.

import { ARENA, ENEMIES, MULTIPLIER, PARTICLES, PLAYER, POWERUP, WAVE, WEAPON } from './config.js';

const TAU = Math.PI * 2;

export function createWorld(rng) {
  const world = {
    rng,
    time: 0,
    score: 0,
    hiScore: 0,
    lives: PLAYER.lives,
    wave: 0,
    chain: 0, // kills since the last hit taken; drives the multiplier
    multiplier: 1,
    kills: 0,
    player: null,
    bullets: [],
    orbs: [], // enemy projectiles
    enemies: [],
    particles: [],
    pickups: [],
    texts: [], // floating score popups
    ripples: [], // expanding rings that warp the background grid
    stars: [],
    spawnQueue: [],
    spawnTimer: 0,
    phase: 'announce', // announce -> active -> clear -> announce ...
    phaseTimer: 0,
    shake: 0,
    freeze: 0, // hitstop: a few frozen frames sell a heavy kill
    sounds: [],
    gameOver: false,
    overAt: 0, // world.time when the run ended (for the game-over sting timing)
  };
  for (let i = 0; i < 120; i++) {
    world.stars.push({
      x: rng.range(0, ARENA.width),
      y: rng.range(0, ARENA.height),
      depth: rng.range(0.25, 1), // parallax factor and brightness
      size: rng.range(0.6, 1.9),
    });
  }
  return world;
}

export function newPlayer() {
  return {
    x: ARENA.width / 2,
    y: ARENA.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    alive: true,
    respawnTimer: 0,
    invulnerableTimer: 0,
    shield: false,
    spreadTimer: 0,
    rapidTimer: 0,
    fireCooldown: 0,
    thrusting: false,
  };
}

export function startRun(world) {
  world.score = 0;
  world.lives = PLAYER.lives;
  world.wave = 0;
  world.chain = 0;
  world.multiplier = 1;
  world.kills = 0;
  world.bullets.length = 0;
  world.orbs.length = 0;
  world.enemies.length = 0;
  world.pickups.length = 0;
  world.texts.length = 0;
  world.gameOver = false;
  world.player = newPlayer();
  world.player.invulnerableTimer = 1.2;
  nextWave(world);
}

// --- spawning ---------------------------------------------------------------

export function spawnEnemyAt(world, kind, x, y, options = {}) {
  const spec = ENEMIES[kind];
  const enemy = {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: world.rng.angle(),
    spin: world.rng.range(-2.4, 2.4),
    hp: spec.hp,
    radius: spec.radius,
    color: spec.color,
    points: spec.points,
    age: 0,
    state: 'entering', // fades in through a portal ring, harmless until active
    enterTimer: 0.55,
    fireTimer: world.rng.range(1.4, 2.8),
    burstTimer: world.rng.range(0.3, 1),
    orbitDir: world.rng.chance(0.5) ? 1 : -1,
    phase: world.rng.angle(),
    mini: false,
    ambient: false,
    ...options,
  };
  world.enemies.push(enemy);
  return enemy;
}

function spawnPointAwayFromPlayer(world) {
  const player = world.player;
  for (let tries = 0; tries < 12; tries++) {
    const edge = world.rng.int(0, 3);
    const x = edge === 0 ? 40 : edge === 1 ? ARENA.width - 40 : world.rng.range(60, ARENA.width - 60);
    const y = edge === 2 ? 40 : edge === 3 ? ARENA.height - 40 : world.rng.range(60, ARENA.height - 60);
    if (!player || Math.hypot(x - player.x, y - player.y) > 280) return { x, y };
  }
  return { x: 60, y: 60 };
}

function nextWave(world) {
  world.wave += 1;
  world.phase = 'announce';
  world.phaseTimer = WAVE.announceTime;
  world.sounds.push('wave');
  // Spend the wave's budget on unlocked enemy kinds, dearest first sometimes
  // so late waves field mixed squads instead of one swarm.
  let budget = WAVE.baseBudget + WAVE.budgetPerWave * (world.wave - 1);
  const kinds = Object.keys(ENEMIES).filter((kind) => ENEMIES[kind].unlockWave <= world.wave);
  const queue = [];
  while (budget > 0) {
    const affordable = kinds.filter((kind) => ENEMIES[kind].cost <= budget);
    if (affordable.length === 0) break;
    const kind = world.rng.pick(affordable);
    queue.push(kind);
    budget -= ENEMIES[kind].cost;
  }
  world.spawnQueue = queue;
  world.spawnTimer = 0.4;
}

// --- effects ----------------------------------------------------------------

export function spawnExplosion(world, x, y, color, scale = 1) {
  const count = Math.round(PARTICLES.explosionCount * scale);
  for (let i = 0; i < count; i++) {
    if (world.particles.length >= PARTICLES.max) break;
    const angle = world.rng.angle();
    const speed = world.rng.range(40, PARTICLES.explosionSpeed) * (0.6 + scale * 0.4);
    world.particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: world.rng.range(0.3, 0.8),
      maxLife: 0.8,
      color,
      size: world.rng.range(1.4, 2.6),
    });
  }
  world.ripples.push({ x, y, r: 6, vr: 340 * scale, life: 0.45, maxLife: 0.45, color });
  world.shake = Math.min(16, world.shake + 3.5 * scale);
}

function spawnThrust(world, player) {
  if (world.particles.length >= PARTICLES.max) return;
  const back = player.angle + Math.PI;
  world.particles.push({
    kind: 'dot',
    x: player.x + Math.cos(back) * player.radius,
    y: player.y + Math.sin(back) * player.radius,
    vx: Math.cos(back + world.rng.range(-0.3, 0.3)) * world.rng.range(90, 170),
    vy: Math.sin(back + world.rng.range(-0.3, 0.3)) * world.rng.range(90, 170),
    life: world.rng.range(0.16, 0.34),
    maxLife: 0.34,
    color: '#39c6ff',
    size: world.rng.range(1.2, 2.4),
  });
}

function addScoreText(world, x, y, text, color = '#e8f6ff') {
  world.texts.push({ x, y, vy: -46, life: 0.85, maxLife: 0.85, text, color });
}

// --- combat -----------------------------------------------------------------

function fireBullets(world, player) {
  const spread = player.spreadTimer > 0;
  const count = spread ? WEAPON.spreadCount : 1;
  for (let i = 0; i < count; i++) {
    const offset = spread ? (i - (count - 1) / 2) * WEAPON.spreadAngle : 0;
    const angle = player.angle + offset;
    world.bullets.push({
      x: player.x + Math.cos(player.angle) * (player.radius + 6),
      y: player.y + Math.sin(player.angle) * (player.radius + 6),
      vx: Math.cos(angle) * WEAPON.bulletSpeed,
      vy: Math.sin(angle) * WEAPON.bulletSpeed,
      radius: WEAPON.bulletRadius,
      life: WEAPON.bulletLife,
    });
  }
  player.fireCooldown = player.rapidTimer > 0 ? WEAPON.rapidFireInterval : WEAPON.fireInterval;
  world.sounds.push('shoot');
}

export function killEnemy(world, enemy, awardScore = true) {
  enemy.dead = true;
  spawnExplosion(world, enemy.x, enemy.y, enemy.color, enemy.kind === 'splitter' ? 1.5 : 1);
  world.sounds.push(enemy.kind === 'splitter' ? 'bigExplosion' : 'explosion');
  if (enemy.kind === 'splitter') world.freeze = Math.max(world.freeze, 0.045);
  if (!awardScore) return;
  world.kills += 1;
  world.chain += 1;
  world.multiplier = 1 + Math.min(MULTIPLIER.max - 1, Math.floor(world.chain / MULTIPLIER.killsPerStep));
  const gained = enemy.points * world.multiplier;
  world.score += gained;
  addScoreText(world, enemy.x, enemy.y - 10, `+${gained}`, enemy.color);
  if (enemy.kind === 'splitter') {
    for (let i = 0; i < 3; i++) {
      const mini = spawnEnemyAt(world, 'dart', enemy.x + world.rng.range(-14, 14), enemy.y + world.rng.range(-14, 14), {
        state: 'active',
        enterTimer: 0,
        mini: true,
        radius: 9,
        points: 25,
      });
      const angle = (i / 3) * TAU + world.rng.angle();
      mini.vx = Math.cos(angle) * 190;
      mini.vy = Math.sin(angle) * 190;
    }
  }
  if (!enemy.mini && world.rng.chance(POWERUP.dropChance)) {
    const type = world.rng.pick(['spread', 'rapid', 'shield']);
    world.pickups.push({
      type,
      x: enemy.x,
      y: enemy.y,
      vx: world.rng.range(-26, 26),
      vy: world.rng.range(-26, 26),
      radius: 13,
      life: POWERUP.lifetime,
      age: 0,
    });
  }
}

function damagePlayer(world) {
  const player = world.player;
  if (!player || !player.alive || player.invulnerableTimer > 0) return false;
  if (player.shield) {
    player.shield = false;
    player.invulnerableTimer = 1.4;
    world.sounds.push('bigExplosion');
    world.shake = Math.min(18, world.shake + 7);
    addScoreText(world, player.x, player.y - 22, 'SHIELD DOWN', '#7df9ff');
    return true; // the hit landed but the shield ate it
  }
  player.alive = false;
  player.respawnTimer = PLAYER.respawnDelay;
  spawnExplosion(world, player.x, player.y, '#4df3ff', 2.1);
  world.sounds.push('playerDown');
  world.freeze = Math.max(world.freeze, 0.12);
  world.shake = 20;
  world.chain = 0;
  world.multiplier = 1;
  world.lives -= 1;
  if (world.lives < 0) {
    world.gameOver = true;
    world.overAt = world.time;
    world.hiScore = Math.max(world.hiScore, world.score);
    world.sounds.push('gameover');
  }
  return true;
}

function respawnPlayer(world) {
  const player = newPlayer();
  player.invulnerableTimer = PLAYER.invulnerableTimer;
  world.player = player;
  // The respawn shockwave clears a safe pocket, but scores nothing.
  for (const enemy of world.enemies) {
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < PLAYER.shockwaveRadius) killEnemy(world, enemy, false);
  }
  world.ripples.push({ x: player.x, y: player.y, r: 10, vr: 620, life: 0.5, maxLife: 0.5, color: '#4df3ff' });
}

// --- per-kind enemy behaviour -------------------------------------------------

function steer(enemy, targetAngle, speed, turnRate, dt) {
  let diff = targetAngle - enemy.angle;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  enemy.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
  enemy.vx = Math.cos(enemy.angle) * speed;
  enemy.vy = Math.sin(enemy.angle) * speed;
}

function updateEnemy(world, enemy, dt) {
  const spec = ENEMIES[enemy.kind];
  const player = world.player;
  enemy.age += dt;
  enemy.angleVisual = (enemy.angleVisual ?? enemy.angle) + enemy.spin * dt;

  if (enemy.state === 'entering') {
    enemy.enterTimer -= dt;
    if (enemy.enterTimer <= 0) enemy.state = 'active';
    return;
  }
  if (enemy.ambient || !player) {
    // Title-screen drifters: straight lines, soft bounces, no malice.
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    if (enemy.x < 30 || enemy.x > ARENA.width - 30) enemy.vx *= -1;
    if (enemy.y < 30 || enemy.y > ARENA.height - 30) enemy.vy *= -1;
    return;
  }

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toPlayer = Math.atan2(dy, dx);

  switch (enemy.kind) {
    case 'dart':
      steer(enemy, toPlayer, spec.speed * (enemy.mini ? 1.3 : 1), 3.4, dt);
      break;
    case 'weaver': {
      const sway = Math.sin(enemy.age * 5.2 + enemy.phase) * 0.85;
      steer(enemy, toPlayer + sway, spec.speed, 4.2, dt);
      break;
    }
    case 'pinwheel': {
      enemy.burstTimer -= dt;
      if (enemy.burstTimer <= 0) {
        enemy.dashing = !enemy.dashing;
        enemy.burstTimer = enemy.dashing ? 0.5 : 0.75;
      }
      steer(enemy, toPlayer, enemy.dashing ? spec.speed * 1.7 : spec.speed * 0.4, 2.6, dt);
      enemy.spin = enemy.dashing ? 11 : 5;
      break;
    }
    case 'orbiter': {
      enemy.burstTimer -= dt;
      if (enemy.burstTimer <= 0) {
        enemy.lunging = !enemy.lunging;
        enemy.burstTimer = enemy.lunging ? 0.45 : world.rng.range(1.6, 2.6);
      }
      if (enemy.lunging || dist > 235) steer(enemy, toPlayer, spec.speed, 3.6, dt);
      else {
        const tangent = toPlayer + (Math.PI / 2) * enemy.orbitDir;
        steer(enemy, tangent, spec.speed * 0.82, 4.4, dt);
      }
      break;
    }
    case 'splitter':
      steer(enemy, toPlayer + Math.sin(enemy.age * 1.7 + enemy.phase) * 0.3, spec.speed, 1.8, dt);
      break;
    case 'spitter': {
      const desired = dist > 330 ? toPlayer : dist < 250 ? toPlayer + Math.PI : toPlayer + (Math.PI / 2) * enemy.orbitDir;
      steer(enemy, desired, spec.speed, 2.6, dt);
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0 && dist < 560) {
        enemy.fireTimer = world.rng.range(2.1, 2.9);
        world.orbs.push({
          x: enemy.x,
          y: enemy.y,
          vx: Math.cos(toPlayer) * 245,
          vy: Math.sin(toPlayer) * 245,
          radius: 6,
          life: 4.2,
        });
        world.sounds.push('orb');
      }
      break;
    }
  }
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  enemy.x = Math.max(enemy.radius, Math.min(ARENA.width - enemy.radius, enemy.x));
  enemy.y = Math.max(enemy.radius, Math.min(ARENA.height - enemy.radius, enemy.y));
}

// --- the frame update ---------------------------------------------------------

export function updateWorld(world, input, dt) {
  world.time += dt;
  if (world.freeze > 0) {
    world.freeze -= dt;
    return;
  }

  // Stars drift slowly toward the lower left; depth sets the speed.
  for (const star of world.stars) {
    star.x -= star.depth * 7 * dt;
    star.y += star.depth * 3 * dt;
    if (star.x < 0) star.x += ARENA.width;
    if (star.y > ARENA.height) star.y -= ARENA.height;
  }

  updateWaveDirector(world, dt);
  updatePlayer(world, input, dt);

  for (const bullet of world.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (bullet.x < -20 || bullet.x > ARENA.width + 20 || bullet.y < -20 || bullet.y > ARENA.height + 20) bullet.life = 0;
  }
  for (const orb of world.orbs) {
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    orb.life -= dt;
  }
  for (const enemy of world.enemies) updateEnemy(world, enemy, dt);
  updateParticles(world, dt);
  resolveCollisions(world);

  world.bullets = world.bullets.filter((b) => b.life > 0);
  world.orbs = world.orbs.filter((o) => o.life > 0);
  world.enemies = world.enemies.filter((e) => !e.dead);
  world.shake *= Math.exp(-6.5 * dt);
  if (world.shake < 0.05) world.shake = 0;
}

function updateWaveDirector(world, dt) {
  if (world.gameOver) return;
  if (world.phase === 'announce') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) world.phase = 'active';
    return;
  }
  if (world.phase === 'clear') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) nextWave(world);
    return;
  }
  // active
  if (world.spawnQueue.length > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      world.spawnTimer = WAVE.groupDelay * world.rng.range(0.75, 1.25);
      const groupSize = Math.min(world.spawnQueue.length, world.rng.int(2, 4));
      for (let i = 0; i < groupSize; i++) {
        const kind = world.spawnQueue.shift();
        const point = spawnPointAwayFromPlayer(world);
        spawnEnemyAt(world, kind, point.x, point.y);
      }
    }
  } else if (world.enemies.length === 0) {
    world.phase = 'clear';
    world.phaseTimer = WAVE.clearTime;
  }
}

function updatePlayer(world, input, dt) {
  const player = world.player;
  if (!player) return;
  if (!player.alive) {
    player.respawnTimer -= dt;
    if (player.respawnTimer <= 0 && !world.gameOver) respawnPlayer(world);
    return;
  }
  player.invulnerableTimer = Math.max(0, player.invulnerableTimer - dt);
  player.spreadTimer = Math.max(0, player.spreadTimer - dt);
  player.rapidTimer = Math.max(0, player.rapidTimer - dt);
  player.fireCooldown -= dt;

  const move = input.moveVector();
  const length = Math.hypot(move.x, move.y);
  player.thrusting = length > 0;
  if (length > 0) {
    const nx = move.x / length;
    const ny = move.y / length;
    player.vx += nx * PLAYER.thrust * dt;
    player.vy += ny * PLAYER.thrust * dt;
  }
  const damp = Math.exp(-PLAYER.damping * dt);
  player.vx *= damp;
  player.vy *= damp;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > PLAYER.maxSpeed) {
    player.vx = (player.vx / speed) * PLAYER.maxSpeed;
    player.vy = (player.vy / speed) * PLAYER.maxSpeed;
  }
  player.x = Math.max(PLAYER.radius + ARENA.wallPadding, Math.min(ARENA.width - PLAYER.radius - ARENA.wallPadding, player.x + player.vx * dt));
  player.y = Math.max(PLAYER.radius + ARENA.wallPadding, Math.min(ARENA.height - PLAYER.radius - ARENA.wallPadding, player.y + player.vy * dt));
  player.angle = Math.atan2(input.mouse.y - player.y, input.mouse.x - player.x);
  if (player.thrusting && world.rng.chance(0.75)) spawnThrust(world, player);

  if (input.firing() && player.fireCooldown <= 0) fireBullets(world, player);
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const drag = Math.exp(-2.6 * dt);
    p.vx *= drag;
    p.vy *= drag;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const ripple of world.ripples) {
    ripple.life -= dt;
    ripple.r += ripple.vr * dt;
  }
  world.ripples = world.ripples.filter((r) => r.life > 0);
  for (const text of world.texts) {
    text.life -= dt;
    text.y += text.vy * dt;
  }
  world.texts = world.texts.filter((t) => t.life > 0);
  for (const pickup of world.pickups) {
    pickup.age += dt;
    pickup.life -= dt;
    const player = world.player;
    if (player && player.alive) {
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      const dist = Math.hypot(dx, dy);
      if (dist < POWERUP.magnetRadius && dist > 1) {
        const pull = 340 * (1 - dist / POWERUP.magnetRadius) + 60;
        pickup.vx += (dx / dist) * pull * dt * 3;
        pickup.vy += (dy / dist) * pull * dt * 3;
      }
    }
    pickup.vx *= Math.exp(-1.6 * dt);
    pickup.vy *= Math.exp(-1.6 * dt);
    pickup.x += pickup.vx * dt;
    pickup.y += pickup.vy * dt;
  }
  world.pickups = world.pickups.filter((p) => p.life > 0);
}

function resolveCollisions(world) {
  const player = world.player;
  // Bullets vs enemies.
  for (const bullet of world.bullets) {
    if (bullet.life <= 0) continue;
    for (const enemy of world.enemies) {
      if (enemy.dead || enemy.state !== 'active' || enemy.ambient) continue;
      const rr = enemy.radius + bullet.radius;
      if (Math.abs(enemy.x - bullet.x) < rr && Math.abs(enemy.y - bullet.y) < rr) {
        if (Math.hypot(enemy.x - bullet.x, enemy.y - bullet.y) < rr) {
          bullet.life = 0;
          enemy.hp -= 1;
          if (enemy.hp <= 0) killEnemy(world, enemy);
          else world.sounds.push('hit');
          break;
        }
      }
    }
  }
  if (!player || !player.alive) return;
  // Enemy orbs vs player.
  for (const orb of world.orbs) {
    if (orb.life <= 0) continue;
    if (Math.hypot(orb.x - player.x, orb.y - player.y) < orb.radius + player.radius) {
      orb.life = 0;
      damagePlayer(world);
      if (!player.alive) return;
    }
  }
  // Enemies vs player.
  for (const enemy of world.enemies) {
    if (enemy.dead || enemy.state !== 'active' || enemy.ambient) continue;
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < enemy.radius + player.radius - 2) {
      const wasShielded = player.shield;
      if (damagePlayer(world)) {
        killEnemy(world, enemy, wasShielded); // a shield kill still scores; a death does not
        if (!player.alive) return;
      }
    }
  }
  // Pickups vs player.
  for (const pickup of world.pickups) {
    if (pickup.life <= 0) continue;
    if (Math.hypot(pickup.x - player.x, pickup.y - player.y) < pickup.radius + player.radius + 4) {
      pickup.life = 0;
      applyPickup(world, pickup.type);
    }
  }
}

function applyPickup(world, type) {
  const player = world.player;
  if (!player) return;
  if (type === 'spread') player.spreadTimer = POWERUP.spreadTime;
  if (type === 'rapid') player.rapidTimer = POWERUP.rapidTime;
  if (type === 'shield') player.shield = true;
  world.sounds.push('powerup');
  const label = { spread: 'TRIPLE SHOT', rapid: 'RAPID FIRE', shield: 'SHIELD UP' }[type];
  addScoreText(world, player.x, player.y - 24, label, '#ffe95e');
}

// --- title-screen ambience ----------------------------------------------------

export function spawnAmbient(world, count) {
  const kinds = Object.keys(ENEMIES);
  for (let i = 0; i < count; i++) {
    const kind = kinds[i % kinds.length];
    const enemy = spawnEnemyAt(world, kind, world.rng.range(80, ARENA.width - 80), world.rng.range(80, ARENA.height - 80), {
      state: 'active',
      enterTimer: 0,
      ambient: true,
    });
    const angle = world.rng.angle();
    const speed = world.rng.range(28, 66);
    enemy.vx = Math.cos(angle) * speed;
    enemy.vy = Math.sin(angle) * speed;
  }
}

export function updateAmbient(world, dt) {
  world.time += dt;
  for (const star of world.stars) {
    star.x -= star.depth * 7 * dt;
    if (star.x < 0) star.x += ARENA.width;
  }
  for (const enemy of world.enemies) updateEnemy(world, enemy, dt);
  updateParticles(world, dt);
  // Occasional distant fireworks keep the title screen alive.
  if (world.rng.chance(dt * 0.7) && world.enemies.length > 0) {
    const e = world.rng.pick(world.enemies);
    spawnExplosion(world, e.x + world.rng.range(-90, 90), e.y + world.rng.range(-90, 90), e.color, 0.8);
  }
}
