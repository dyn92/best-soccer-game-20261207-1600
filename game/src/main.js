// Sunset Strikers — the shell: the game loop, screen flow, clicks and keys,
// and the ?shot= scenes the screenshots are taken from. The world does the
// rules; this file only drives it and hands its events to sound and banners.
import { CANVAS, DIFFICULTY } from './config.js';
import { createAudio } from './audio.js';
import { consumeEdges, createInput, hitButton } from './input.js';
import { buttonsFor, drawWorld, spawnConfetti } from './render.js';
import { stageShot } from './shots.js';
import {
  SCREEN_END, SCREEN_GOAL, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE,
  createWorld, resetKickoff, resetMatch, stepGoalBanner, stepWorld,
} from './world.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;

const audio = createAudio();
const input = createInput(canvas);
input.mutedFlag = false;
const world = createWorld(seed, 'pro');
world.screen = SCREEN_TITLE;

const statusEl = document.getElementById('status');
function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / CANVAS.width, window.innerHeight / CANVAS.height);
  canvas.style.width = `${Math.floor(CANVAS.width * scale)}px`;
  canvas.style.height = `${Math.floor(CANVAS.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function startMatch() {
  audio.unlock();
  audio.crowdBed(true);
  resetMatch(world, world.difficulty);
  world.screen = SCREEN_PLAY;
  audio.whistle(false);
  announce('Kick off! Sunset Strikers against Harbor Hawks.');
}

function backToTitle() {
  resetMatch(world, world.difficulty);
  world.screen = SCREEN_TITLE;
  audio.crowdBed(false);
}

function canvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

/** What a click / tap on a drawn button does. Returns true when one was hit. */
function handleButtonPress(clientX, clientY) {
  const p = canvasPoint(clientX, clientY);
  input.pointerX = p.x;
  input.pointerY = p.y;
  const id = hitButton(input, buttonsFor(world));
  if (!id) return false;
  input.clickMove = null;
  audio.unlock();
  audio.click();
  if (id.startsWith('diff-')) {
    world.difficulty = id.slice(5);
    world.diff = DIFFICULTY[world.difficulty] ?? DIFFICULTY.pro;
    return true;
  }
  switch (id) {
    case 'start':
      startMatch();
      break;
    case 'resume':
      world.screen = SCREEN_PLAY;
      break;
    case 'restart':
    case 'again':
      startMatch();
      break;
    case 'totitle':
      backToTitle();
      break;
    case 'pass':
      input.passPressed = true;
      break;
    case 'shoot':
      input.shootPressed = true;
      input.shootCharge = 0.7;
      break;
    default:
      break;
  }
  return true;
}

canvas.addEventListener('mousedown', (event) => {
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_GOAL) return;
  handleButtonPress(event.clientX, event.clientY);
});
canvas.addEventListener('touchstart', (event) => {
  for (const touch of event.changedTouches) {
    if (handleButtonPress(touch.clientX, touch.clientY)) {
      // A button ate this touch: keep it off the joystick.
      input.joyActive = false;
    }
  }
}, { passive: true });

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'goal') {
      const gx = event.team === 'home' ? 1190 : 90;
      spawnConfetti(gx, 360);
      audio.goalCheer();
      audio.whistle(false);
      announce(`Goal! ${event.team === 'home' ? 'Sunset Strikers' : 'Harbor Hawks'} score.`);
    } else if (event.type === 'shoot') {
      audio.kick(event.charge ?? 0.5);
    } else if (event.type === 'save') {
      audio.kick(0.7);
    } else if (event.type === 'block') {
      audio.bounce();
    } else if (event.type === 'pass') {
      audio.pass();
    } else if (event.type === 'bounce' || event.type === 'post') {
      audio.bounce();
    } else if (event.type === 'fulltime') {
      audio.whistle(true);
      audio.crowdBed(false);
      announce('Full time.');
    }
  }
}

let last = performance.now() / 1000;
let accumulator = 0;
let qWasDown = false;

function frame(nowMs) {
  const now = nowMs / 1000;
  let dt = now - last;
  last = now;
  if (dt > 0.25) dt = 0.25;
  input.mutedFlag = audio.muted;

  if (input.mutePressed) {
    audio.toggleMute();
    input.mutedFlag = audio.muted;
  }
  if (input.restartPressed && (world.screen === SCREEN_PLAY || world.screen === SCREEN_END || world.screen === SCREEN_PAUSE)) {
    startMatch();
  }
  if (input.pausePressed) {
    if (world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSE;
    else if (world.screen === SCREEN_PAUSE) world.screen = SCREEN_PLAY;
  }
  if (input.startPressed && world.screen === SCREEN_TITLE) startMatch();
  if (input.startPressed && world.screen === SCREEN_END) startMatch();

  // Q switches control to the Striker nearest the ball.
  const qDown = input.keys.has('KeyQ');
  if (qDown && !qWasDown && world.screen === SCREEN_PLAY) {
    const ball = world.ball;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < world.players.length; i += 1) {
      const p = world.players[i];
      if (p.team !== 'home' || i === world.controlled) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best !== null) world.controlled = best;
  }
  qWasDown = qDown;

  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    accumulator -= STEP;
    steps += 1;
    if (world.screen === SCREEN_PLAY) {
      const events = stepWorld(world, input, STEP, now);
      handleEvents(events);
    } else if (world.screen === SCREEN_GOAL) {
      stepGoalBanner(world, STEP);
    }
  }
  if (steps === 5) accumulator = 0;
  consumeEdges(input);

  drawWorld(ctx, world, input, now, dt);
  requestAnimationFrame(frame);
}

// Screenshot scenes render one frame and stop: no loop, no timers.
if (shotName) {
  const screen = stageShot(shotName, world);
  world.screen = screen;
  // One frame at 0.9 s in, so the goal confetti has spread and the crowd is mid-bounce.
  drawWorld(ctx, world, input, 1.2, 0.9);
  document.title = `Sunset Strikers — ${shotName}`;
} else {
  requestAnimationFrame(frame);
}

// Test hook: the playtest reads state and drives input through this.
window.__game = { world, input, audio, canvas, startMatch };
