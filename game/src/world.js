// Sunset Strikers — the match itself: state, physics, AI, rules and stamina.
// The world knows nothing about the canvas or the keyboard: it reads the
// unified input state, steps at a fixed rate, and reports events (goals,
// saves, whistles) for the shell to turn into sound and banners.
import {
  AWAY, BALL_RADIUS, CANVAS, DIFFICULTY, FORMATION, HOME, MATCH_SECONDS,
  PHYSICS, PITCH, PLAYER_RADIUS,
} from './config.js';
import { makeRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_END = 'end';

const STEP = 1 / 60;
const CONTROL_RECHECK = 0.3;

/** A fresh match. `difficulty` is a key of DIFFICULTY. */
export function createWorld(seed, difficulty) {
  const world = {
    seed,
    difficulty,
    diff: DIFFICULTY[difficulty] ?? DIFFICULTY.pro,
    random: makeRandom(seed),
    screen: SCREEN_TITLE,
    phase: 'kickoff', // 'kickoff' | 'play' — a short settle after each restart
    phaseTimer: 0,
    timeLeft: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    players: [],
    ball: null,
    controlled: 4, // index into players: the home forward at kickoff
    kickoffTeam: 'home',
    goalBanner: null, // { team, timer }
    bannerText: null, // transient centre text, { text, sub, timer }
    crowdExcitement: 0.25,
    stats: { shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0, passesHome: 0, passesAway: 0 },
    controlTimer: 0,
    decideTimer: 0,
    events: [],
    trail: [],
  };
  resetPlayers(world);
  resetBall(world);
  return world;
}

function makePlayer(team, slot, formation) {
  const mirror = team === 'away';
  const x = mirror ? PITCH.centreX * 2 - formation.x : formation.x;
  const y = formation.y;
  return {
    team,
    role: formation.role,
    num: slot + 1,
    x,
    y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: y,
    facing: mirror ? Math.PI : 0,
    stamina: PHYSICS.staminaMax,
    sprinting: false,
    pressTime: 0,
    reactTimer: 0,
    holdTimer: 0, // goalkeeper holding the ball before distributing
    decideAt: 0, // next AI decision time for a carrier
    targetX: x,
    targetY: y,
  };
}

function resetPlayers(world) {
  world.players = [];
  for (let i = 0; i < FORMATION.length; i += 1) {
    world.players.push(makePlayer('home', i, FORMATION[i]));
    world.players.push(makePlayer('away', i, FORMATION[i]));
  }
}

function resetBall(world) {
  world.ball = {
    x: PITCH.centreX,
    y: PITCH.centreY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    noPickup: null,
    noPickupTimer: 0,
    lastTouch: 'home',
  };
  world.trail = [];
}

/** Put everyone on their kickoff spots; `team` takes the kickoff. */
export function resetKickoff(world, team) {
  world.kickoffTeam = team;
  resetPlayers(world);
  resetBall(world);
  const fw = world.players.find((p) => p.team === team && p.role === 'FW');
  world.ball.owner = fw;
  world.ball.x = fw.x + (team === 'home' ? 22 : -22);
  world.ball.y = fw.y;
  world.controlled = world.players.indexOf(world.players.find((p) => p.team === 'home' && p.role === 'FW'));
  world.phase = 'kickoff';
  world.phaseTimer = 0.9;
  world.goalBanner = null;
}

export function resetMatch(world, difficulty) {
  world.difficulty = difficulty;
  world.diff = DIFFICULTY[difficulty] ?? DIFFICULTY.pro;
  world.timeLeft = MATCH_SECONDS;
  world.scoreHome = 0;
  world.scoreAway = 0;
  world.stats = { shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0, passesHome: 0, passesAway: 0 };
  world.crowdExcitement = 0.25;
  world.events = [];
  resetKickoff(world, 'home');
}

export function ballOwnerTeam(world) {
  return world.ball.owner ? world.ball.owner.team : null;
}

export function goalXFor(team) {
  return team === 'home' ? PITCH.right : PITCH.left;
}

export function ownGoalXFor(team) {
  return team === 'home' ? PITCH.left : PITCH.right;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearestTeammate(world, player, except = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== player.team || p === player || p === except) continue;
    const d = dist(p.x, p.y, player.x, player.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function nearestPlayerTo(world, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (team && p.team !== team) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The home player the human should control right now. */
function chooseControlled(world) {
  const ball = world.ball;
  if (ball.owner && ball.owner.team === 'home') return world.players.indexOf(ball.owner);
  return world.players.indexOf(nearestPlayerTo(world, 'home', ball.x, ball.y));
}

/** Steer a player toward a point, with acceleration and a speed cap. */
function steer(world, player, tx, ty, wantSprint, dt, speedMul = 1) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx -= player.vx * Math.min(1, PHYSICS.friction * dt * 2);
    player.vy -= player.vy * Math.min(1, PHYSICS.friction * dt * 2);
    player.sprinting = false;
    return;
  }
  const tired = player.stamina < PHYSICS.staminaTiredBelow;
  const sprinting = wantSprint && !tired;
  player.sprinting = sprinting;
  const carrying = world.ball.owner === player;
  let top = sprinting ? PHYSICS.playerSprint : PHYSICS.playerWalk;
  if (carrying) top = Math.min(top, PHYSICS.playerDribble + (sprinting ? 55 : 0));
  top *= speedMul;
  const ux = dx / d;
  const uy = dy / d;
  player.vx += ux * PHYSICS.accel * dt;
  player.vy += uy * PHYSICS.accel * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > top) {
    player.vx = (player.vx / speed) * top;
    player.vy = (player.vy / speed) * top;
  }
  if (Math.abs(player.vx) > 12 || Math.abs(player.vy) > 12) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
  if (sprinting && speed > 60) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrain * dt);
  } else {
    player.stamina = Math.min(PHYSICS.staminaMax, player.stamina + PHYSICS.staminaRegen * dt);
  }
}

function clampToPitch(player) {
  player.x = Math.max(PITCH.left + PLAYER_RADIUS, Math.min(PITCH.right - PLAYER_RADIUS, player.x));
  player.y = Math.max(PITCH.top + PLAYER_RADIUS, Math.min(PITCH.bottom - PLAYER_RADIUS, player.y));
}

/** Push overlapping players apart so the pack never stacks into one dot.
 *  The ball carrier is never shoved: a presser glued to the carrier would
 *  otherwise pin them in place and drag them backwards. */
function separatePlayers(world) {
  const ps = world.players;
  const carrier = world.ball.owner;
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = min - d;
        const ux = dx / d;
        const uy = dy / d;
        if (a === carrier) {
          b.x += ux * push;
          b.y += uy * push;
        } else if (b === carrier) {
          a.x -= ux * push;
          a.y -= uy * push;
        } else {
          const half = push / 2;
          a.x -= ux * half;
          a.y -= uy * half;
          b.x += ux * half;
          b.y += uy * half;
        }
      }
    }
  }
}

/** Where a support player stands: when we have the ball, push up beyond it
 *  and offer a forward pass; when we don't, stay goal-side near home. */
function supportSpot(world, player) {
  const ball = world.ball;
  const attack = player.team === 'home' ? 1 : -1;
  const ours = ballOwnerTeam(world) === player.team;
  let x;
  let y;
  if (ours) {
    // Attack: forwards run in behind, midfielders push past the ball,
    // defenders hold a step behind it so a pass always has an outlet.
    const push = player.role === 'FW' ? 250 : player.role === 'MF' ? 150 : -40;
    x = ball.x + attack * push + (player.homeX - PITCH.centreX) * 0.12;
    y = player.homeY * 0.6 + ball.y * 0.4;
  } else {
    x = player.homeX + (ball.x - PITCH.centreX) * 0.18 - attack * 30;
    y = player.homeY + (ball.y - PITCH.centreY) * 0.2;
  }
  return {
    x: Math.max(PITCH.left + 30, Math.min(PITCH.right - 30, x)),
    y: Math.max(PITCH.top + 30, Math.min(PITCH.bottom - 30, y)),
  };
}

function goalkeeperSpot(world, gk) {
  const ball = world.ball;
  const gx = ownGoalXFor(gk.team) + (gk.team === 'home' ? 26 : -26);
  const t = Math.max(-1, Math.min(1, (ball.y - PITCH.centreY) / (PITCH.goalHalf + 60)));
  const y = PITCH.centreY + t * 62;
  // Step off the line as the ball comes closer, cutting the angle.
  const ballDist = dist(ball.x, ball.y, gx, PITCH.centreY);
  const stepOut = ballDist < 420 ? (420 - ballDist) * 0.12 : 0;
  const x = gx + (gk.team === 'home' ? stepOut : -stepOut);
  // Dive out when a fast ball is heading for our goal.
  const incoming =
    ball.owner === null &&
    Math.sign(ball.vx) === (gk.team === 'home' ? -1 : 1) &&
    Math.hypot(ball.vx, ball.vy) > 240 &&
    dist(ball.x, ball.y, gx, y) < world.diff.gkRange * 3.0;
  if (incoming) {
    const timeToLine = Math.abs((gx - ball.x) / (ball.vx || 1));
    return { x, y: ball.y + ball.vy * Math.min(timeToLine, 0.35), dive: true };
  }
  return { x, y, dive: false };
}

/** Distance from a point to the segment a–b. */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Pick the best pass target for `carrier`: open, forward, and in range. */
function choosePassTarget(world, carrier) {
  const attack = carrier.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 40 || d > 560) continue;
    const forward = dx * attack;
    let open = 999;
    let laneClear = true;
    for (const opp of world.players) {
      if (opp.team === carrier.team) continue;
      open = Math.min(open, dist(opp.x, opp.y, mate.x, mate.y));
      if (distToSegment(opp.x, opp.y, carrier.x, carrier.y, mate.x, mate.y) < 36) laneClear = false;
    }
    // Forward progress matters most: a pass should move the attack upfield,
    // and only through a lane no opponent stands in.
    const score = forward * 1.7 + Math.min(open, 160) * 1.1 - d * 0.35 - (laneClear ? 0 : 150);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function doPass(world, carrier) {
  const target = choosePassTarget(world, carrier);
  if (!target) return false;
  const ball = world.ball;
  const leadX = target.x + target.vx * 0.25;
  const leadY = target.y + target.vy * 0.25;
  const dx = leadX - ball.x;
  const dy = leadY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(PHYSICS.passSpeed, 380 + d * 0.55);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 26;
  ball.owner = null;
  ball.noPickup = carrier;
  ball.noPickupTimer = 0.3;
  ball.lastTouch = carrier.team;
  world.events.push({ type: 'pass', team: carrier.team });
  if (carrier.team === 'home') world.stats.passesHome += 1;
  else world.stats.passesAway += 1;
  return true;
}

function doShoot(world, carrier, charge, aimY) {
  const ball = world.ball;
  const gx = goalXFor(carrier.team);
  const aimOffset = aimY * (PITCH.goalHalf - 18);
  // Aim error grows with power: a full-blooded shot from distance is wild,
  // a placed one is true. The human's error is scaled the same way.
  const errorScale = carrier.team === 'away' ? 1 : 0.5 + charge;
  const tx = gx;
  const ty = PITCH.centreY + aimOffset + range(world.random, -world.diff.aiShotError, world.diff.aiShotError) * errorScale;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = PHYSICS.shotMinSpeed + (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed) * charge;
  const staminaFactor = 0.75 + 0.25 * (carrier.stamina / PHYSICS.staminaMax);
  ball.vx = (dx / d) * speed * staminaFactor;
  ball.vy = (dy / d) * speed * staminaFactor;
  ball.vz = 90 + charge * 220;
  ball.owner = null;
  ball.noPickup = carrier;
  ball.noPickupTimer = 0.35;
  ball.lastTouch = carrier.team;
  world.events.push({ type: 'shoot', team: carrier.team, charge });
  if (carrier.team === 'home') world.stats.shotsHome += 1;
  else world.stats.shotsAway += 1;
  return true;
}

/** The AI brain for the away carrier: dribble, pass under pressure, shoot in range. */
function aiCarrierDecision(world, carrier, now) {
  if (now < carrier.decideAt) return;
  carrier.decideAt = now + 0.35 + world.random() * 0.25;
  const ball = world.ball;
  const gx = goalXFor(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, gx, PITCH.centreY);
  const presser = nearestPlayerTo(world, carrier.team === 'home' ? 'away' : 'home', carrier.x, carrier.y);
  const pressDist = presser ? dist(presser.x, presser.y, carrier.x, carrier.y) : 999;
  if (goalDist < world.diff.aiShootRange && Math.abs(carrier.y - PITCH.centreY) < 190) {
    if (world.random() < 0.75) {
      doShoot(world, carrier, 0.55 + world.random() * 0.45, world.random() < 0.5 ? -1 : 1);
      return;
    }
  }
  if (pressDist < 110 && world.random() < 0.85) {
    doPass(world, carrier);
  }
}

/** One AI outfield player's target each step. */
function aiOutfieldTarget(world, player, now) {
  const ball = world.ball;
  const owner = ball.owner;
  if (owner === player) {
    // Dribble at the goal, veering away from the nearest defender.
    const gx = goalXFor(player.team);
    const defender = nearestPlayerTo(world, player.team === 'home' ? 'away' : 'home', player.x, player.y);
    let tx = gx;
    let ty = PITCH.centreY + (player.y - PITCH.centreY) * 0.3;
    if (defender && dist(defender.x, defender.y, player.x, player.y) < 90) {
      const away = player.y < defender.y ? -1 : 1;
      ty = player.y + away * 120;
    }
    // Cut inside when close to the byline.
    if (Math.abs(player.x - gx) < 180) ty = PITCH.centreY + (player.y < PITCH.centreY ? -60 : 60);
    return { x: tx, y: ty, sprint: dist(ball.x, ball.y, gx, PITCH.centreY) > 240 };
  }
  if (owner && owner.team === player.team) {
    const spot = supportSpot(world, player);
    return { x: spot.x, y: spot.y, sprint: false };
  }
  if (owner) {
    // Defending: the closest presses, the second blocks the shooting lane
    // when the carrier is in range, the rest stay goal-side.
    const pressers = world.players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, owner.x, owner.y) - dist(b.x, b.y, owner.x, owner.y));
    const rank = pressers.indexOf(player);
    const gx = ownGoalXFor(player.team);
    if (rank === 0) {
      return { x: owner.x, y: owner.y, sprint: true };
    }
    if (rank === 1 && dist(owner.x, owner.y, gx, PITCH.centreY) < 380) {
      return {
        x: owner.x + (gx - owner.x) * 0.45,
        y: owner.y + (PITCH.centreY - owner.y) * 0.45,
        sprint: false,
      };
    }
    if (rank === 1) {
      return { x: owner.x, y: owner.y, sprint: false };
    }
    const mx = owner.x + (gx - owner.x) * 0.35;
    const my = owner.y + (PITCH.centreY - owner.y) * 0.35;
    return { x: (mx + player.homeX) / 2, y: (my + player.homeY) / 2, sprint: false };
  }
  // Loose ball: the closest chases, the rest hold shape.
  if (player.reactTimer > 0) {
    const spot = supportSpot(world, player);
    return { x: spot.x, y: spot.y, sprint: false };
  }
  const closest = nearestPlayerTo(world, player.team, ball.x, ball.y);
  if (closest === player) return { x: ball.x, y: ball.y, sprint: true };
  const spot = supportSpot(world, player);
  return { x: spot.x, y: spot.y, sprint: false };
}

/** The human's controlled player. */
function humanControl(world, player, input, dt) {
  const ball = world.ball;
  if (input.charging) {
    input.charge = Math.min(1, input.charge + dt / PHYSICS.chargeSeconds);
  }
  if (ball.owner === player) {
    if (input.shootReleased) {
      doShoot(world, player, Math.max(0.25, input.shootCharge), input.aimY);
      return;
    }
    if (input.shootPressed) {
      doShoot(world, player, 0.7, input.aimY);
      return;
    }
    if (input.passPressed) {
      if (!doPass(world, player)) {
        // Nobody to pass to: nudge the ball forward instead.
        const dir = player.team === 'home' ? 1 : -1;
        ball.vx = dir * 420;
        ball.vy = player.vy * 0.4;
        ball.owner = null;
        ball.noPickup = player;
        ball.noPickupTimer = 0.25;
      }
      return;
    }
  }
  let mx = input.moveX;
  let my = input.moveY;
  if ((mx === 0 && my === 0) && input.clickMove) {
    const dx = input.clickMove.x - player.x;
    const dy = input.clickMove.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 12) {
      input.clickMove = null;
    } else {
      mx = dx / d;
      my = dy / d;
    }
  }
  if (mx !== 0 || my !== 0) {
    const wantSprint = input.sprint;
    steer(world, player, player.x + mx * 100, player.y + my * 100, wantSprint, dt);
  } else {
    player.vx -= player.vx * Math.min(1, PHYSICS.friction * dt * 2);
    player.vy -= player.vy * Math.min(1, PHYSICS.friction * dt * 2);
    player.sprinting = false;
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.noPickupTimer > 0) ball.noPickupTimer -= dt;
  if (ball.owner) {
    const o = ball.owner;
    const fx = Math.cos(o.facing);
    const fy = Math.sin(o.facing);
    ball.x = o.x + fx * (PLAYER_RADIUS + BALL_RADIUS + 2);
    ball.y = o.y + fy * (PLAYER_RADIUS + BALL_RADIUS + 2);
    ball.z = 0;
    ball.vx = o.vx * 0.9;
    ball.vy = o.vy * 0.9;
    ball.vz = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 520 * dt;
  if (ball.z <= 0) {
    if (ball.z < -4) ball.z = -4;
    if (Math.abs(ball.vz) > 70) {
      ball.vz = -ball.vz * 0.4;
      world.events.push({ type: 'bounce' });
    } else {
      ball.vz = 0;
      ball.z = 0;
    }
  }
  const damp = Math.exp(-PHYSICS.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  // Trail for the renderer.
  world.trail.push({ x: ball.x, y: ball.y });
  if (world.trail.length > 14) world.trail.shift();
  // Walls: the goal mouths are open, everything else bounces.
  const inMouth = Math.abs(ball.y - PITCH.centreY) < PITCH.goalHalf;
  if (ball.y < PITCH.top + BALL_RADIUS) {
    ball.y = PITCH.top + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * PHYSICS.ballBounce;
  }
  if (ball.y > PITCH.bottom - BALL_RADIUS) {
    ball.y = PITCH.bottom - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * PHYSICS.ballBounce;
  }
  if (ball.x < PITCH.left + BALL_RADIUS) {
    if (inMouth && ball.z < 46) return; // goal: handled by checkGoal
    ball.x = PITCH.left + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * PHYSICS.ballBounce;
  }
  if (ball.x > PITCH.right - BALL_RADIUS) {
    if (inMouth && ball.z < 46) return; // goal: handled by checkGoal
    ball.x = PITCH.right - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * PHYSICS.ballBounce;
  }
}

/** A goal is the ball crossing a goal line inside the mouth, low enough. */
function checkGoal(world) {
  const ball = world.ball;
  if (ball.owner || ball.z >= 46) return null;
  const inMouth = Math.abs(ball.y - PITCH.centreY) < PITCH.goalHalf;
  if (!inMouth) return null;
  if (ball.x <= PITCH.left - 4) return 'away';
  if (ball.x >= PITCH.right + 4) return 'home';
  return null;
}

/** Whoever is closest to a loose ball picks it up. A ball too hot to trap
 *  can still be saved by a goalkeeper or blocked by a defender in its path. */
function checkPickup(world) {
  const ball = world.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 650) {
    for (const p of world.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      const reach = p.role === 'GK' ? 52 : 26;
      if (d >= reach) continue;
      if (ball.noPickup === p && ball.noPickupTimer > 0) continue;
      // Parry it away from the goal, with a little chaos. A keeper's save is
      // a long clearance up the pitch, so the attack has to build again.
      const away = p.team === 'home' ? 1 : -1;
      if (p.role === 'GK') {
        ball.vx = away * (520 + world.random() * 160);
        ball.vy = range(world.random, -320, 320);
        ball.vz = 120;
      } else {
        // A blocked shot is cleared upfield, so the attack has to build again.
        ball.vx = away * (400 + world.random() * 140);
        ball.vy = range(world.random, -300, 300);
        ball.vz = 80;
      }
      ball.noPickup = p;
      ball.noPickupTimer = 0.3;
      ball.lastTouch = p.team;
      world.events.push({ type: p.role === 'GK' ? 'save' : 'block', team: p.team });
      return;
    }
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (ball.noPickup === p && ball.noPickupTimer > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    const reach = p.role === 'GK' ? PHYSICS.pickupRadius + 12 : PHYSICS.pickupRadius;
    if (d < reach && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.lastTouch = best.team;
    if (best.role === 'GK') best.holdTimer = 0.7;
  }
}

/** A presser glued to the carrier for long enough wins the ball. */
function checkSteals(world, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  for (const p of world.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) < PHYSICS.stealRadius) {
      p.pressTime += dt;
      if (p.pressTime > PHYSICS.stealInterval) {
        p.pressTime = 0;
        if (world.random() < world.diff.stealChance) {
          ball.owner = p;
          ball.lastTouch = p.team;
          world.events.push({ type: 'steal', team: p.team });
          return;
        }
        p.pressTime = PHYSICS.stealInterval * 0.4; // failed challenge: brief reset
      }
    } else {
      p.pressTime = Math.max(0, p.pressTime - dt * 2);
    }
  }
}

/** A goalkeeper who caught the ball distributes it up the pitch. */
function updateGoalkeeperHold(world, dt) {
  const ball = world.ball;
  const keeper = ball.owner;
  if (!keeper || keeper.role !== 'GK' || keeper.holdTimer <= 0) return;
  keeper.holdTimer -= dt;
  if (keeper.holdTimer <= 0) {
    const target = nearestTeammate(world, keeper);
    if (target) {
      // Hand the ball to the nearest defender with a short pass.
      ball.owner = null;
      ball.x = keeper.x + (keeper.team === 'home' ? 30 : -30);
      ball.y = keeper.y;
      const dx = target.x - ball.x;
      const dy = target.y - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.vx = (dx / d) * 380;
      ball.vy = (dy / d) * 380;
      ball.noPickup = keeper;
      ball.noPickupTimer = 0.3;
      world.events.push({ type: 'pass', team: keeper.team });
    } else {
      keeper.holdTimer = 0.2;
    }
  }
}

function onGoal(world, team) {
  if (team === 'home') world.scoreHome += 1;
  else world.scoreAway += 1;
  world.goalBanner = { team, timer: 2.4 };
  world.crowdExcitement = 1;
  world.screen = SCREEN_GOAL;
  world.events.push({ type: 'goal', team });
}

/** Step the match forward by dt seconds. Call only while playing. */
export function stepWorld(world, input, dt, now) {
  world.events = [];
  const ball = world.ball;
  if (world.phase === 'kickoff') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) world.phase = 'play';
    return world.events;
  }
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.screen = SCREEN_END;
    world.events.push({ type: 'fulltime' });
    return world.events;
  }
  if (ballOwnerTeam(world) === 'home') world.stats.possHome += dt;
  else if (ballOwnerTeam(world) === 'away') world.stats.possAway += dt;
  world.crowdExcitement = Math.max(0.12, world.crowdExcitement - dt * 0.12);

  // Reaction delays: defenders wait a beat before chasing a loose ball.
  for (const p of world.players) {
    if (p.reactTimer > 0) p.reactTimer -= dt;
  }

  // Control: follow the ball, re-checking a few times a second.
  world.controlTimer -= dt;
  if (world.controlTimer <= 0) {
    world.controlTimer = CONTROL_RECHECK;
    world.controlled = chooseControlled(world);
  }
  const controlled = world.players[world.controlled];

  // Move everyone.
  for (const player of world.players) {
    if (player.role === 'GK') {
      if (ball.owner === player) {
        // Holding the ball: stay put, the hold timer distributes it.
        player.vx *= 0.8;
        player.vy *= 0.8;
      } else {
        const spot = goalkeeperSpot(world, player);
        steer(world, player, spot.x, spot.y, spot.dive, dt, spot.dive ? 1.75 : 1);
        if (spot.dive) player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrain * dt * 0.5);
      }
    } else if (player === controlled) {
      humanControl(world, player, input, dt);
    } else if (ball.owner === player && player.team === 'away') {
      aiCarrierDecision(world, player, now);
      if (ball.owner === player) {
        const t = aiOutfieldTarget(world, player, now);
        steer(world, player, t.x, t.y, t.sprint, dt);
      }
    } else if (ball.owner === player) {
      // A home teammate somehow has it while the human controls another:
      // dribble forward simply; control will switch to them shortly.
      const t = aiOutfieldTarget(world, player, now);
      steer(world, player, t.x, t.y, false, dt);
    } else {
      const t = aiOutfieldTarget(world, player, now);
      steer(world, player, t.x, t.y, t.sprint, dt);
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    clampToPitch(player);
  }
  separatePlayers(world);
  updateGoalkeeperHold(world, dt);
  updateBall(world, dt);
  checkPickup(world);
  checkSteals(world, dt);

  const scorer = checkGoal(world);
  if (scorer) {
    onGoal(world, scorer);
    return world.events;
  }
  // A shot that beats the keeper but misses the mouth rattles the frame.
  if (!ball.owner && ball.z < 46) {
    const nearPost =
      (Math.abs(ball.x - PITCH.left) < 14 || Math.abs(ball.x - PITCH.right) < 14) &&
      Math.abs(Math.abs(ball.y - PITCH.centreY) - PITCH.goalHalf) < 16;
    if (nearPost && Math.hypot(ball.vx, ball.vy) > 200) {
      world.events.push({ type: 'post' });
    }
  }
  return world.events;
}

/** Advance the goal celebration; returns true when it is over. */
export function stepGoalBanner(world, dt) {
  if (!world.goalBanner) return true;
  world.goalBanner.timer -= dt;
  world.crowdExcitement = Math.max(0.5, world.crowdExcitement - dt * 0.2);
  if (world.goalBanner.timer <= 0) {
    const conceded = world.goalBanner.team === 'home' ? 'away' : 'home';
    world.goalBanner = null;
    resetKickoff(world, conceded);
    world.screen = SCREEN_PLAY;
    return true;
  }
  return false;
}

export { CANVAS };
