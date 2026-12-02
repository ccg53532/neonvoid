// render.js — everything NEONVOID draws: the warped starfield grid, the glow
// vector shapes, particles, the HUD and the title / pause / game-over screens.
// Glow is faked the cheap canvas way: each shape is stroked twice, once wide
// and faint with a shadow, once thin and bright, and particles draw additively.

import { ARENA, ENEMIES, MULTIPLIER } from './config.js';

const TAU = Math.PI * 2;
const HUD_FONT = '"Segoe UI", system-ui, sans-serif';
const NUM_FONT = '"Consolas", "SF Mono", Menlo, monospace';

function formatScore(n) {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// A closed polygon path from [x, y] points, already rotated/translated by the caller.
function tracePolygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

function rotate(points, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
}

// Stroke (and faintly fill) the current path with a two-pass neon glow.
function glowPath(ctx, color, { width = 2, fillAlpha = 0.13, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha * 0.32;
  ctx.strokeStyle = color;
  ctx.lineWidth = width + 4.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  ctx.stroke();
  if (fillAlpha > 0) {
    ctx.globalAlpha = alpha * fillAlpha;
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

function glowText(ctx, text, x, y, { size = 32, color = '#e8f6ff', alpha = 1, align = 'center', font = HUD_FONT, weight = 700, spacing = 0 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 5;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// The polygon for each enemy kind, sized by its radius. Darts point along
// their heading; the rest spin freely, so render rotates them by angleVisual.
function enemyPoints(kind, r) {
  switch (kind) {
    case 'dart':
      return [[r, 0], [-r * 0.75, r * 0.62], [-r * 0.45, 0], [-r * 0.75, -r * 0.62]];
    case 'weaver':
      return [[r, 0], [0, r * 0.66], [-r, 0], [0, -r * 0.66]];
    case 'pinwheel': {
      const points = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rad = i % 2 === 0 ? r : r * 0.4;
        points.push([Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      return points;
    }
    case 'orbiter':
      return [[r, 0], [0, r], [-r, 0], [0, -r]]; // drawn as a square via rotation below
    case 'splitter': {
      const points = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        points.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return points;
    }
    case 'spitter': {
      const points = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        points.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return points;
    }
    default:
      return [[r, 0], [0, r], [-r, 0], [0, -r]];
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBackground(world) {
    const grad = ctx.createRadialGradient(ARENA.width / 2, ARENA.height / 2, 120, ARENA.width / 2, ARENA.height / 2, 820);
    grad.addColorStop(0, '#0a0e24');
    grad.addColorStop(0.55, '#060818');
    grad.addColorStop(1, '#02020a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    // Stars.
    for (const star of world.stars) {
      ctx.globalAlpha = 0.25 + star.depth * 0.55;
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    drawGrid(world);
  }

  // The arena floor: a calm grid that ripples outward from every explosion.
  function drawGrid(world) {
    const step = 64;
    ctx.save();
    ctx.strokeStyle = '#1b3a6e';
    ctx.lineWidth = 1;
    const displace = (x, y) => {
      let dx = Math.sin(y * 0.012 + world.time * 0.5) * 1.6;
      let dy = Math.cos(x * 0.012 + world.time * 0.4) * 1.6;
      for (const ripple of world.ripples) {
        const ddx = x - ripple.x;
        const ddy = y - ripple.y;
        const dist = Math.hypot(ddx, ddy) || 1;
        const band = Math.max(0, 1 - Math.abs(dist - ripple.r) / 70);
        const strength = band * 13 * (ripple.life / ripple.maxLife);
        dx += (ddx / dist) * strength;
        dy += (ddy / dist) * strength;
      }
      return [x + dx, y + dy];
    };
    ctx.globalAlpha = 0.5;
    for (let gx = 0; gx <= ARENA.width; gx += step) {
      ctx.beginPath();
      for (let y = 0; y <= ARENA.height; y += 32) {
        const [px, py] = displace(gx, y);
        if (y === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (let gy = 0; gy <= ARENA.height; gy += step) {
      ctx.beginPath();
      for (let x = 0; x <= ARENA.width; x += 32) {
        const [px, py] = displace(x, gy);
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Arena border.
    ctx.save();
    ctx.strokeStyle = '#2b5ea8';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#2b5ea8';
    ctx.shadowBlur = 10;
    ctx.globalAlpha = 0.8;
    ctx.strokeRect(7, 7, ARENA.width - 14, ARENA.height - 14);
    ctx.restore();
  }

  function drawRipples(world) {
    for (const ripple of world.ripples) {
      ctx.save();
      ctx.globalAlpha = 0.3 * (ripple.life / ripple.maxLife);
      ctx.strokeStyle = ripple.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, ripple.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer(world) {
    const player = world.player;
    if (!player || !player.alive) return;
    const blink = player.invulnerableTimer > 0 && Math.sin(world.time * 22) > 0.25;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    const ship = [[15, 0], [-11, 10], [-6, 0], [-11, -10]];
    tracePolygon(ctx, ship);
    glowPath(ctx, '#4df3ff', { width: 2, fillAlpha: 0.16, alpha: blink ? 0.35 : 1 });
    ctx.beginPath();
    ctx.arc(2, 0, 2.6, 0, TAU);
    ctx.fillStyle = '#dffaff';
    ctx.fill();
    ctx.restore();

    if (player.shield) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(world.time * 1.8);
      ctx.strokeStyle = '#7df9ff';
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#7df9ff';
      ctx.shadowBlur = 10;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 21, (i / 3) * TAU, (i / 3) * TAU + 1.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawEnemy(world, enemy) {
    const spec = ENEMIES[enemy.kind];
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    if (enemy.state === 'entering') {
      // Portal: a shrinking ring, the shape scaling up inside it.
      const progress = 1 - enemy.enterTimer / 0.55;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = spec.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 16 * (1 - progress), 0, TAU);
      ctx.stroke();
      ctx.scale(0.4 + 0.6 * progress, 0.4 + 0.6 * progress);
      ctx.globalAlpha = 0.35 + 0.65 * progress;
    }
    const rotation = enemy.kind === 'dart' ? enemy.angle : (enemy.angleVisual ?? enemy.angle);
    let points = rotate(enemyPoints(enemy.kind, enemy.radius), rotation);
    if (enemy.kind === 'orbiter') {
      // A square, not the diamond the shared points describe.
      points = rotate([[enemy.radius * 0.8, enemy.radius * 0.8], [-enemy.radius * 0.8, enemy.radius * 0.8], [-enemy.radius * 0.8, -enemy.radius * 0.8], [enemy.radius * 0.8, -enemy.radius * 0.8]], rotation);
    }
    tracePolygon(ctx, points);
    glowPath(ctx, spec.color, { width: 2, fillAlpha: 0.13 });
    if (enemy.kind === 'spitter') {
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius * 0.38, 0, TAU);
      glowPath(ctx, spec.color, { width: 1.6, fillAlpha: 0.2 });
    }
    if (enemy.kind === 'orbiter') {
      const inner = rotate([[enemy.radius * 0.42, 0], [0, enemy.radius * 0.42], [-enemy.radius * 0.42, 0], [0, -enemy.radius * 0.42]], -rotation * 1.6);
      tracePolygon(ctx, inner);
      glowPath(ctx, spec.color, { width: 1.4, fillAlpha: 0 });
    }
    if (spec.hp > 1 && enemy.hp < spec.hp && enemy.state === 'active') {
      // Damage pips above wounded heavies.
      ctx.rotate(-rotation);
      ctx.fillStyle = spec.color;
      for (let i = 0; i < enemy.hp; i++) ctx.fillRect(-enemy.radius + i * 9, -enemy.radius - 12, 6, 3);
    }
    ctx.restore();
  }

  function drawPickup(world, pickup) {
    const palette = { spread: '#ffd72e', rapid: '#ff9f2e', shield: '#7df9ff' };
    const color = palette[pickup.type];
    const fade = pickup.life < 2 ? (Math.sin(world.time * 14) > 0 ? 1 : 0.25) : 1;
    ctx.save();
    ctx.translate(pickup.x, pickup.y);
    ctx.rotate(world.time * 2.2);
    ctx.globalAlpha = fade;
    tracePolygon(ctx, [[13, 0], [0, 13], [-13, 0], [0, -13]]);
    glowPath(ctx, color, { width: 2, fillAlpha: 0.1 });
    ctx.rotate(-world.time * 2.2);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    if (pickup.type === 'spread') {
      for (const a of [-0.5, 0, 0.5]) {
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - Math.PI / 2) * 8, Math.sin(a - Math.PI / 2) * 8);
      }
      ctx.stroke();
    } else if (pickup.type === 'rapid') {
      tracePolygon(ctx, [[2, -8], [-4, 1], [0, 1], [-2, 8], [5, -1], [1, -1]]);
      ctx.fill();
    } else {
      ctx.arc(0, 0, 6.5, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawProjectiles(world) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const bullet of world.bullets) {
      ctx.strokeStyle = '#aef7ff';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#4df3ff';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.moveTo(bullet.x - bullet.vx * 0.016, bullet.y - bullet.vy * 0.016);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
    }
    for (const orb of world.orbs) {
      const pulse = 1 + Math.sin(world.time * 10 + orb.x) * 0.15;
      ctx.fillStyle = '#ff6b6b';
      ctx.shadowColor = '#ff4545';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * pulse, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(world) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of world.particles) {
      const fade = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = p.color;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      if (p.kind === 'spark') {
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * fade + 0.4, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTexts(world) {
    for (const text of world.texts) {
      const fade = Math.max(0, text.life / text.maxLife);
      glowText(ctx, text.text, text.x, text.y, { size: 15, color: text.color, alpha: fade * 0.95, font: NUM_FONT });
    }
  }

  function drawShipIcon(x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    tracePolygon(ctx, [[15, 0], [-11, 10], [-6, 0], [-11, -10]]);
    glowPath(ctx, color, { width: 1.8, fillAlpha: 0.2 });
    ctx.restore();
  }

  function drawHud(world, ui) {
    // Lives, top-left.
    for (let i = 0; i < Math.max(0, world.lives); i++) drawShipIcon(38 + i * 34, 36, 0.95, '#4df3ff');
    if (world.player?.shield) glowText(ctx, 'SHIELD', 38, 62, { size: 12, color: '#7df9ff', align: 'left', spacing: 2 });

    // Score, top centre, with the multiplier beneath it.
    glowText(ctx, 'SCORE', ARENA.width / 2, 24, { size: 12, color: '#7d9cc9', spacing: 4 });
    glowText(ctx, formatScore(world.score), ARENA.width / 2, 52, { size: 34, color: '#ffffff', font: NUM_FONT });
    if (world.multiplier > 1) {
      const pulse = 1 + Math.sin(world.time * 6) * 0.05;
      glowText(ctx, `×${world.multiplier}`, ARENA.width / 2, 84, { size: 19 * pulse, color: '#ffd72e', font: NUM_FONT });
      const progress = (world.chain % MULTIPLIER.killsPerStep) / MULTIPLIER.killsPerStep;
      ctx.save();
      ctx.fillStyle = 'rgba(255,215,46,0.25)';
      ctx.fillRect(ARENA.width / 2 - 40, 97, 80, 3);
      ctx.fillStyle = '#ffd72e';
      ctx.fillRect(ARENA.width / 2 - 40, 97, 80 * progress, 3);
      ctx.restore();
    }

    // Wave, top-right; high score under it.
    glowText(ctx, `WAVE ${String(world.wave).padStart(2, '0')}`, ARENA.width - 30, 36, { size: 21, color: '#e8f6ff', align: 'right', font: NUM_FONT });
    if (world.hiScore > 0) {
      glowText(ctx, `BEST ${formatScore(world.hiScore)}`, ARENA.width - 30, 60, { size: 12, color: '#7d9cc9', align: 'right', font: NUM_FONT });
    }

    // Active power-up timers, bottom-left.
    const player = world.player;
    let row = 0;
    const timer = (label, seconds, color) => {
      glowText(ctx, `${label} ${seconds.toFixed(0)}s`, 26, ARENA.height - 52 + row * 20, { size: 13, color, align: 'left', font: NUM_FONT });
      row += 1;
    };
    if (player?.spreadTimer > 0) timer('TRIPLE', player.spreadTimer, '#ffd72e');
    if (player?.rapidTimer > 0) timer('RAPID', player.rapidTimer, '#ff9f2e');

    glowText(ctx, ui.muted ? 'M — SOUND OFF' : 'M — SOUND ON', ARENA.width - 26, ARENA.height - 30, {
      size: 12,
      color: '#54719e',
      align: 'right',
    });

    // Wave banner.
    if (world.phase === 'announce' && !world.gameOver) {
      const fade = Math.min(1, world.phaseTimer / 0.35);
      glowText(ctx, `WAVE ${world.wave}`, ARENA.width / 2, ARENA.height / 2 - 60, { size: 54, color: '#4df3ff', alpha: fade, spacing: 10 });
    }
  }

  function drawCrosshair(ui) {
    const { x, y } = ui.mouse;
    ctx.save();
    ctx.strokeStyle = '#4df3ff';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#4df3ff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, TAU);
    ctx.fillStyle = '#dffaff';
    ctx.fill();
    ctx.restore();
  }

  function drawTitle(world, ui) {
    ctx.fillStyle = 'rgba(2, 3, 12, 0.42)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    drawShipIcon(ARENA.width / 2, 196, 2.6, '#4df3ff');
    glowText(ctx, 'NEONVOID', ARENA.width / 2, 300, { size: 96, color: '#4df3ff', spacing: 14 });
    glowText(ctx, 'A NEON VECTOR ARENA SHOOTER', ARENA.width / 2, 356, { size: 17, color: '#ff2e88', spacing: 6 });
    glowText(ctx, 'WASD / ARROWS — MOVE        MOUSE — AIM        HOLD CLICK / SPACE — FIRE', ARENA.width / 2, 452, { size: 16, color: '#a9c6ee' });
    glowText(ctx, 'CHAIN KILLS TO RAISE THE MULTIPLIER · GRAB THE DROPPED CORES · SURVIVE THE SWARM', ARENA.width / 2, 484, { size: 13.5, color: '#7d9cc9' });
    glowText(ctx, 'P — PAUSE        M — MUTE', ARENA.width / 2, 516, { size: 13.5, color: '#7d9cc9' });
    if (Math.sin(ui.time * 3.4) > -0.25) {
      glowText(ctx, 'CLICK OR PRESS ENTER TO BEGIN', ARENA.width / 2, 592, { size: 21, color: '#ffffff', spacing: 3 });
    }
    if (world.hiScore > 0) {
      glowText(ctx, `BEST ${formatScore(world.hiScore)}`, ARENA.width / 2, 648, { size: 15, color: '#ffd72e', font: NUM_FONT });
    }
    glowText(ctx, 'AN ORIGINAL ARCADE GAME — DRAWN, CODED AND TUNED FROM SCRATCH', ARENA.width / 2, ARENA.height - 26, { size: 11, color: '#41587e', spacing: 2 });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(2, 3, 12, 0.55)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    glowText(ctx, 'PAUSED', ARENA.width / 2, ARENA.height / 2 - 16, { size: 52, color: '#e8f6ff', spacing: 12 });
    glowText(ctx, 'PRESS P OR ESC TO RESUME', ARENA.width / 2, ARENA.height / 2 + 34, { size: 15, color: '#7d9cc9', spacing: 2 });
  }

  function drawGameOver(world) {
    ctx.fillStyle = 'rgba(10, 2, 6, 0.5)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    glowText(ctx, 'GAME OVER', ARENA.width / 2, 268, { size: 72, color: '#ff4545', spacing: 12 });
    glowText(ctx, 'FINAL SCORE', ARENA.width / 2, 356, { size: 14, color: '#7d9cc9', spacing: 5 });
    glowText(ctx, formatScore(world.score), ARENA.width / 2, 398, { size: 52, color: '#ffffff', font: NUM_FONT });
    glowText(ctx, `WAVE REACHED ${world.wave} · ${world.kills} KILLS`, ARENA.width / 2, 452, { size: 17, color: '#a9c6ee', font: NUM_FONT });
    if (world.score >= world.hiScore && world.score > 0) {
      glowText(ctx, '★ NEW BEST ★', ARENA.width / 2, 492, { size: 18, color: '#ffd72e', spacing: 3 });
    }
    if (Math.sin(world.time * 3.4) > -0.25) {
      glowText(ctx, 'PRESS ENTER OR CLICK TO PLAY AGAIN', ARENA.width / 2, 566, { size: 18, color: '#ffffff', spacing: 2 });
    }
  }

  // ui: { mode, mouse, muted, time }
  function draw(world, ui) {
    ctx.save();
    if (world.shake > 0.1) {
      ctx.translate((Math.random() * 2 - 1) * world.shake, (Math.random() * 2 - 1) * world.shake);
    }
    drawBackground(world);
    drawRipples(world);
    for (const pickup of world.pickups) drawPickup(world, pickup);
    for (const enemy of world.enemies) drawEnemy(world, enemy);
    drawPlayer(world);
    drawProjectiles(world);
    drawParticles(world);
    drawTexts(world);
    ctx.restore();

    if (ui.mode !== 'title') drawHud(world, ui);
    if (ui.mode === 'title') drawTitle(world, ui);
    if (ui.mode === 'paused') drawPaused();
    if (ui.mode === 'gameover') drawGameOver(world);
    if (ui.mode === 'playing' || ui.mode === 'paused') drawCrosshair(ui);
  }

  return { draw };
}
