// Sunset Strikers — everything drawn: the stadium, the pitch, the players,
// the ball, the scoreboard, and the title / pause / goal / full-time screens.
// The renderer reads the world and the input; it never changes either.
import { AWAY, CANVAS, HOME, MATCH_SECONDS, PHYSICS, PITCH } from './config.js';
import { makeRandom, range } from './random.js';
import {
  SCREEN_END, SCREEN_GOAL, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE,
} from './world.js';

const STRIPES = ['#37a657', '#2f9a4e'];
const LINE = 'rgba(255,255,255,0.92)';

// The crowd: one seeded scatter of dots in the stands, drawn every frame
// with a bounce that grows with the crowd's excitement.
const crowdDots = (() => {
  const rnd = makeRandom(20261207);
  const palette = ['#f4d35e', '#ee964b', '#f95738', '#e8e8e8', '#8ecae6', '#ffb703', '#ff8fa3', '#90be6d', '#f9c74f'];
  const dots = [];
  const bands = [
    { x0: 16, y0: 18, x1: 1264, y1: 96 },
    { x0: 16, y0: 624, x1: 1264, y1: 702 },
    { x0: 12, y0: 110, x1: 72, y1: 610 },
    { x0: 1208, y0: 110, x1: 1268, y1: 610 },
  ];
  for (const b of bands) {
    const count = Math.floor(((b.x1 - b.x0) * (b.y1 - b.y0)) / 260);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: range(rnd, b.x0, b.x1),
        y: range(rnd, b.y0, b.y1),
        r: range(rnd, 2.2, 3.6),
        color: palette[Math.floor(rnd() * palette.length)],
        phase: rnd() * Math.PI * 2,
        speed: range(rnd, 5, 9),
      });
    }
  }
  return dots;
})();

// Confetti burst on a goal, kept in module state and drawn until it lands.
const confetti = [];
export function spawnConfetti(x, y) {
  const rnd = makeRandom((Math.random() * 1e9) | 0);
  const colors = ['#ff7a1a', '#ffd166', '#ffffff', '#2f6df6', '#06d6a0'];
  for (let i = 0; i < 160; i += 1) {
    confetti.push({
      x,
      y,
      vx: range(rnd, -260, 260),
      vy: range(rnd, -420, -60),
      size: range(rnd, 4, 9),
      color: colors[Math.floor(rnd() * colors.length)],
      rot: rnd() * Math.PI,
      vr: range(rnd, -8, 8),
      life: range(rnd, 1.2, 2.2),
    });
  }
}

function updateConfetti(dt) {
  for (let i = confetti.length - 1; i >= 0; i -= 1) {
    const c = confetti[i];
    c.life -= dt;
    if (c.life <= 0) {
      confetti.splice(i, 1);
      continue;
    }
    c.vy += 520 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
}

function drawCrowd(ctx, world, now) {
  const excitement = world.crowdExcitement;
  for (const d of crowdDots) {
    const bounce = Math.abs(Math.sin(now * d.speed + d.phase)) * (2 + excitement * 9);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStands(ctx) {
  ctx.fillStyle = '#123524';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  // Floodlight glow in the corners.
  const glow = ctx.createRadialGradient(60, 40, 10, 60, 40, 260);
  glow.addColorStop(0, 'rgba(255,244,180,0.20)');
  glow.addColorStop(1, 'rgba(255,244,180,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 320, 300);
  const glow2 = ctx.createRadialGradient(1220, 40, 10, 1220, 40, 260);
  glow2.addColorStop(0, 'rgba(255,244,180,0.20)');
  glow2.addColorStop(1, 'rgba(255,244,180,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(960, 0, 320, 300);
}

function drawPitch(ctx) {
  const stripeW = (PITCH.right - PITCH.left) / 11;
  for (let i = 0; i < 11; i += 1) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.centreX, PITCH.top);
  ctx.lineTo(PITCH.centreX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes and arcs, both ends.
  for (const side of [1, -1]) {
    const gx = side === 1 ? PITCH.right : PITCH.left;
    const dir = -side;
    const boxW = 165;
    const boxH = 300;
    ctx.strokeRect(
      side === 1 ? gx - boxW : gx,
      PITCH.centreY - boxH / 2,
      boxW,
      boxH,
    );
    ctx.strokeRect(
      side === 1 ? gx - 68 : gx,
      PITCH.centreY - 105,
      68,
      210,
    );
    ctx.beginPath();
    ctx.arc(gx + dir * 118, PITCH.centreY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 118, PITCH.centreY, 62, side === 1 ? Math.PI * 0.62 : -Math.PI * 0.38, side === 1 ? Math.PI * 1.38 : Math.PI * 0.38);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const gx = side === 1 ? PITCH.right : PITCH.left;
  const dir = side === 1 ? 1 : -1;
  const x0 = gx;
  const x1 = gx + dir * PITCH.goalDepth;
  const y0 = PITCH.centreY - PITCH.goalHalf;
  const y1 = PITCH.centreY + PITCH.goalHalf;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(Math.min(x0, x1), y0, PITCH.goalDepth, y1 - y0);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.stroke();
  }
  for (let y = y0; y <= y1; y += 8) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x0, x1), y);
    ctx.lineTo(Math.max(x0, x1), y);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y1);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0, y0, 5, 0, Math.PI * 2);
  ctx.arc(x0, y1, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, world, player, now) {
  const controlled = world.players[world.controlled] === player;
  const team = player.team === 'home' ? HOME : AWAY;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + 9, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled marker.
  if (controlled && world.screen === SCREEN_PLAY) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(now * 6) * 2;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 30 + bob);
    ctx.lineTo(player.x - 7, player.y - 40 + bob);
    ctx.lineTo(player.x + 7, player.y - 40 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(player.x + Math.cos(player.facing) * 12, player.y + Math.sin(player.facing) * 12);
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.num), player.x, player.y + 0.5);
  // Stamina bar under the controlled player.
  if (controlled && world.screen === SCREEN_PLAY) {
    const w = 40;
    const frac = player.stamina / PHYSICS.staminaMax;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(player.x - w / 2, player.y + 20, w, 5);
    ctx.fillStyle = frac > 0.25 ? '#7CFC98' : '#ff5d5d';
    ctx.fillRect(player.x - w / 2, player.y + 20, w * frac, 5);
  }
  // Sprint puff.
  if (player.sprinting && Math.hypot(player.vx, player.vy) > 200) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(player.x - Math.cos(player.facing) * 16, player.y - Math.sin(player.facing) * 16, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, world, now) {
  const ball = world.ball;
  // Trail: the ball reads at speed.
  for (let i = 0; i < world.trail.length; i += 1) {
    const t = world.trail[i];
    const a = (i / world.trail.length) * 0.22;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 8 * (i / world.trail.length) + 2, 0, Math.PI * 2);
    ctx.fill();
  }
  const lift = ball.z;
  const groundY = ball.y;
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = Math.max(0.4, 1 - lift / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + 6, 9 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = groundY - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Pentagon spots, rotating with the roll.
  ctx.fillStyle = '#222222';
  const spin = now * 3 + ball.x * 0.02;
  for (let i = 0; i < 5; i += 1) {
    const a = spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4.5, by + Math.sin(a) * 4.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, by, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function drawScoreboard(ctx, world, muted) {
  const w = 420;
  const h = 52;
  const x = (CANVAS.width - w) / 2;
  const y = 18;
  ctx.fillStyle = 'rgba(10,20,14,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = HOME.kit;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(HOME.short, x + 52, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${world.scoreHome}  –  ${world.scoreAway}`, x + w / 2, y + h / 2);
  ctx.fillStyle = AWAY.kit;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(AWAY.short, x + w - 52, y + h / 2);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(formatClock(world.timeLeft), x + w / 2, y + h - 4);
  // Side pills, backed dark so they read over the crowd.
  ctx.fillStyle = 'rgba(10,20,14,0.88)';
  roundRect(ctx, 14, y, 190, h, 10);
  ctx.fill();
  roundRect(ctx, CANVAS.width - 204, y, 190, h, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2:00 MATCH', 14 + 95, y + 17);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('First to the whistle', 14 + 95, y + 36);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(world.diff.label, CANVAS.width - 204 + 95, y + 17);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(muted ? 'MUTED  (M)' : 'SOUND ON  (M)', CANVAS.width - 204 + 95, y + 36);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawButton(ctx, b, selected) {
  ctx.fillStyle = selected ? '#ffd166' : 'rgba(10,20,14,0.85)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = selected ? 2.5 : 1.5;
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.stroke();
  ctx.fillStyle = selected ? '#1a1a1a' : '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

/** Buttons on screen right now, for click hit-testing (same rects as drawn). */
export function buttonsFor(world) {
  if (world.screen === SCREEN_TITLE) {
    const diffs = ['amateur', 'pro', 'legend'];
    const list = diffs.map((key, i) => ({
      id: `diff-${key}`,
      label: world.diff && key === world.difficulty ? `★ ${key.toUpperCase()} ★` : key.toUpperCase(),
      x: 340 + i * 210,
      y: 430,
      w: 190,
      h: 52,
    }));
    list.push({ id: 'start', label: '▶  KICK OFF', x: 490, y: 510, w: 300, h: 60 });
    return list;
  }
  if (world.screen === SCREEN_PAUSE) {
    return [
      { id: 'resume', label: '▶  RESUME', x: 490, y: 380, w: 300, h: 56 },
      { id: 'restart', label: '↻  RESTART MATCH', x: 490, y: 452, w: 300, h: 56 },
      { id: 'totitle', label: 'CHANGE DIFFICULTY', x: 490, y: 524, w: 300, h: 56 },
    ];
  }
  if (world.screen === SCREEN_END) {
    return [
      { id: 'again', label: '↻  PLAY AGAIN', x: 440, y: 560, w: 200, h: 56 },
      { id: 'totitle', label: 'CHANGE DIFFICULTY', x: 660, y: 560, w: 220, h: 56 },
    ];
  }
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_GOAL) {
    return [
      { id: 'pass', label: 'PASS  (X)', x: 1050, y: 640, w: 96, h: 56 },
      { id: 'shoot', label: 'SHOOT  (SPACE)', x: 1160, y: 640, w: 110, h: 56 },
    ];
  }
  return [];
}

function drawChargeBar(ctx, world, input) {
  if (!input.charging) return;
  const player = world.players[world.controlled];
  if (!player || world.ball.owner !== player) return;
  const w = 120;
  const x = player.x - w / 2;
  const y = player.y - 52;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 4, y - 4, w + 8, 18, 6);
  ctx.fill();
  const frac = input.charge;
  ctx.fillStyle = frac > 0.66 ? '#ff5d5d' : frac > 0.33 ? '#ffd166' : '#7CFC98';
  ctx.fillRect(x, y, w * frac, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(frac > 0.66 ? 'POWER SHOT!' : 'CHARGING…', player.x, y - 10);
}

function drawJoystick(ctx, input) {
  if (!input.joyActive) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(input.joyOriginX, input.joyOriginY, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(input.joyX, input.joyY, 24, 0, Math.PI * 2);
  ctx.fill();
}

function drawHint(ctx, world) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const hasBall = world.ball.owner && world.ball.owner.team === 'home';
  ctx.fillText(
    hasBall
      ? 'WASD / arrows move · SPACE hold to charge a shot · X pass · SHIFT sprint · Q switch player'
      : 'WASD / arrows move · click the pitch to run there · SHIFT sprint · Q switch player · P pause',
    16,
    706,
  );
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,18,10,0.72)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS', CANVAS.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('A five-a-side sunset showdown', CANVAS.width / 2, 196);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('You are the Sunset Strikers (orange) against the Harbor Hawks (blue).', CANVAS.width / 2, 250);
  ctx.fillText('Two minutes on the clock. Most goals when the whistle blows wins.', CANVAS.width / 2, 276);
  ctx.fillText('Pass to shape the move, sprint to beat a man, charge a shot and watch it rise.', CANVAS.width / 2, 302);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('PICK YOUR OPPOSITION', CANVAS.width / 2, 400);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '15px system-ui, sans-serif';
  const blurb = {
    amateur: 'AMATEUR — a gentle first match.',
    pro: 'PRO — quick pressing, a keeper who dives.',
    legend: 'LEGEND — relentless pressing, a wall in goal.',
  }[world.difficulty];
  ctx.fillText(blurb, CANVAS.width / 2, 500 - 8);
  for (const b of buttonsFor(world)) {
    drawButton(ctx, b, b.id === `diff-${world.difficulty}`);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · SPACE shoot (hold to charge) · X pass · SHIFT sprint · P pause · M mute', CANVAS.width / 2, 620);
  ctx.fillText('Mouse: click the pitch to run there, or the PASS / SHOOT pads. Touch: left joystick, right pads.', CANVAS.width / 2, 644);
  ctx.fillText('An original game — no network, no accounts, just football at sunset.', CANVAS.width / 2, 668);
}

function drawPause(ctx, world) {
  ctx.fillStyle = 'rgba(6,18,10,0.66)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', CANVAS.width / 2, 300);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`${HOME.short} ${world.scoreHome} – ${world.scoreAway} ${AWAY.short}   ·   ${formatClock(world.timeLeft)} left`, CANVAS.width / 2, 340);
  for (const b of buttonsFor(world)) drawButton(ctx, b, false);
}

function drawGoalBanner(ctx, world) {
  const banner = world.goalBanner;
  if (!banner) return;
  const team = banner.team === 'home' ? HOME : AWAY;
  const pop = Math.min(1, (2.4 - banner.timer) * 4);
  const scale = 0.7 + 0.3 * pop;
  ctx.save();
  ctx.translate(CANVAS.width / 2, 250);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(6,18,10,0.75)';
  roundRect(ctx, -300, -70, 600, 140, 18);
  ctx.fill();
  ctx.strokeStyle = team.kit;
  ctx.lineWidth = 4;
  roundRect(ctx, -300, -70, 600, 140, 18);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('GOAL!', 0, 8);
  ctx.fillStyle = team.kit;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(team.name, 0, 48);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${HOME.short} ${world.scoreHome} – ${world.scoreAway} ${AWAY.short}`, CANVAS.width / 2, 380);
}

function drawEnd(ctx, world) {
  ctx.fillStyle = 'rgba(6,18,10,0.78)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.textAlign = 'center';
  const win = world.scoreHome > world.scoreAway;
  const draw = world.scoreHome === world.scoreAway;
  ctx.fillStyle = win ? '#ffd166' : draw ? '#ffffff' : '#ff8fa3';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS.width / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(
    win ? 'The Strikers take it at sunset!' : draw ? 'Honours even under the lights.' : 'The Hawks steal it. Run it back!',
    CANVAS.width / 2,
    178,
  );
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText(`${HOME.short}  ${world.scoreHome} – ${world.scoreAway}  ${AWAY.short}`, CANVAS.width / 2, 268);
  // Stats.
  const totalPoss = world.stats.possHome + world.stats.possAway || 1;
  const possHome = Math.round((world.stats.possHome / totalPoss) * 100);
  const rows = [
    ['Shots', world.stats.shotsHome, world.stats.shotsAway],
    ['Passes', world.stats.passesHome, world.stats.passesAway],
    ['Possession', `${possHome}%`, `${100 - possHome}%`],
  ];
  ctx.font = 'bold 20px system-ui, sans-serif';
  let y = 330;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('MATCH STATS', CANVAS.width / 2, y);
  y += 44;
  for (const [label, h, a] of rows) {
    ctx.fillStyle = HOME.kit;
    ctx.textAlign = 'right';
    ctx.fillText(String(h), CANVAS.width / 2 - 110, y);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, CANVAS.width / 2, y);
    ctx.fillStyle = AWAY.kit;
    ctx.textAlign = 'left';
    ctx.fillText(String(a), CANVAS.width / 2 + 110, y);
    y += 34;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Opposition: ${world.diff.label}  ·  Press R or PLAY AGAIN for another match`, CANVAS.width / 2, y + 30);
  for (const b of buttonsFor(world)) drawButton(ctx, b, false);
}

/** Draw one frame. `now` is seconds (for animation), `dt` seconds since last frame. */
export function drawWorld(ctx, world, input, now, dt) {
  updateConfetti(dt);
  drawStands(ctx);
  drawCrowd(ctx, world, now);
  drawPitch(ctx);
  drawGoal(ctx, 1);
  drawGoal(ctx, -1);
  for (const player of world.players) drawPlayer(ctx, world, player, now);
  drawBall(ctx, world, now);
  // Confetti over the pitch.
  for (const c of confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  if (world.screen !== SCREEN_TITLE) drawScoreboard(ctx, world, input.mutedFlag);
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_GOAL) {
    drawChargeBar(ctx, world, input);
    for (const b of buttonsFor(world)) drawButton(ctx, b, false);
    drawJoystick(ctx, input);
    drawHint(ctx, world);
    if (world.phase === 'kickoff' && world.screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KICK OFF', CANVAS.width / 2, 150);
    }
  }
  if (world.screen === SCREEN_GOAL) drawGoalBanner(ctx, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (world.screen === SCREEN_PAUSE) drawPause(ctx, world);
  if (world.screen === SCREEN_END) drawEnd(ctx, world);
}

export { MATCH_SECONDS };
