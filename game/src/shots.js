// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (chase the ball, dribble at the goal, pass when
// pressed, shoot in range), so the frame is what a real match looks like
// and the same seed always stages the same frame.
import { DIFFICULTY, PITCH } from './config.js';
import { spawnConfetti } from './render.js';
import {
  SCREEN_END, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, createWorld,
  goalXFor, resetMatch, stepGoalBanner, stepWorld,
} from './world.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 18;
const GOAL_HUNT_SECONDS = 90;

/** A fake input object the autopilot fills in, shaped like the real one. */
function fakeInput() {
  return {
    moveX: 0,
    moveY: 0,
    clickMove: null,
    sprint: false,
    charging: false,
    charge: 0,
    passPressed: false,
    shootPressed: false,
    shootReleased: false,
    shootCharge: 0,
    aimY: 0,
    pausePressed: false,
    mutePressed: false,
    restartPressed: false,
    startPressed: false,
  };
}

/** Steer the controlled player: chase, dribble, pass under pressure, shoot. */
function autopilot(world, input, now) {
  const player = world.players[world.controlled];
  const ball = world.ball;
  input.passPressed = false;
  input.shootPressed = false;
  input.shootReleased = false;
  if (!player) return;
  const gx = goalXFor('home');
  const goalDist = Math.hypot(gx - player.x, PITCH.centreY - player.y);
  if (ball.owner === player) {
    if (goalDist < 300) {
      // Charge the shot, then let it fly.
      if (!input.charging) {
        input.charging = true;
        input.charge = 0;
      }
      if (input.charge > 0.85) {
        input.charging = false;
        input.shootReleased = true;
        input.shootCharge = input.charge;
        input.charge = 0;
      }
      input.moveX = 0;
      input.moveY = 0;
      input.aimY = player.y < PITCH.centreY ? -1 : 1;
      return;
    }
    input.charging = false;
    input.charge = 0;
    // Dribble at the goal; pass if a Hawk is breathing down our neck.
    let nearest = null;
    let nearestD = Infinity;
    for (const p of world.players) {
      if (p.team !== 'home') {
        const d = Math.hypot(p.x - player.x, p.y - player.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = p;
        }
      }
    }
    if (nearest && nearestD < 48 && world.random() < 0.06) {
      input.passPressed = true;
    }
    const dx = gx - player.x;
    const dy = PITCH.centreY + (player.y - PITCH.centreY) * 0.2 - player.y;
    const d = Math.hypot(dx, dy) || 1;
    input.moveX = dx / d;
    input.moveY = dy / d;
    input.sprint = goalDist > 320;
    return;
  }
  input.charging = false;
  input.charge = 0;
  // Chase the ball.
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  input.moveX = dx / d;
  input.moveY = dy / d;
  input.sprint = d > 140;
}

/** Step the world for `seconds`, autopilot driving, at the fixed rate. */
function simulate(world, input, seconds, nowStart) {
  let now = nowStart;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen === SCREEN_END) break;
    if (world.screen === SCREEN_GOAL) {
      stepGoalBanner(world, STEP);
      now += STEP;
      continue;
    }
    autopilot(world, input, now);
    stepWorld(world, input, STEP, now);
    now += STEP;
    input.passPressed = false;
    input.shootPressed = false;
    input.shootReleased = false;
  }
  return now;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  const input = fakeInput();
  resetMatch(world, world.difficulty);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    world.screen = SCREEN_TITLE;
    return SCREEN_TITLE;
  }
  world.screen = SCREEN_PLAY;
  let now = 0;
  if (name === 'play') {
    now = simulate(world, input, PLAY_SECONDS, now);
    return world.screen;
  }
  if (name === 'end') {
    now = simulate(world, input, 130, now);
    if (world.screen !== SCREEN_END) {
      // A goalless stalemate still ends on the whistle; force the clock out.
      world.timeLeft = 0;
      world.screen = SCREEN_END;
    }
    return SCREEN_END;
  }
  // Goal: play until someone scores, then freeze the celebration mid-banner.
  let nowGoal = 0;
  const inputGoal = fakeInput();
  const goalSteps = Math.floor(GOAL_HUNT_SECONDS / STEP);
  for (let i = 0; i < goalSteps; i += 1) {
    if (world.screen === SCREEN_GOAL) break;
    autopilot(world, inputGoal, nowGoal);
    stepWorld(world, inputGoal, STEP, nowGoal);
    nowGoal += STEP;
    inputGoal.passPressed = false;
    inputGoal.shootPressed = false;
    inputGoal.shootReleased = false;
  }
  if (world.screen !== SCREEN_GOAL) {
    // No goal in open play: stage one — a Striker's shot, already in.
    resetMatch(world, world.difficulty);
    world.screen = SCREEN_PLAY;
    world.phase = 'play';
    const striker = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    world.ball.owner = null;
    world.ball.x = PITCH.right - 60;
    world.ball.y = PITCH.centreY + 10;
    world.ball.vx = 700;
    world.ball.vy = -30;
    world.ball.vz = 0;
    world.ball.lastTouch = 'home';
    stepWorld(world, fakeInput(), STEP, 1);
    if (world.screen !== SCREEN_GOAL) {
      world.scoreHome += 1;
      world.goalBanner = { team: 'home', timer: 1.7 };
      world.crowdExcitement = 1;
      world.screen = SCREEN_GOAL;
    }
  }
  if (world.goalBanner) {
    world.goalBanner.timer = 1.7;
    spawnConfetti(world.goalBanner.team === 'home' ? PITCH.right : PITCH.left, PITCH.centreY);
  }
  return SCREEN_GOAL;
}

export { DIFFICULTY };
