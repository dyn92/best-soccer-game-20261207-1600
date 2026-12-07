// Sunset Strikers — tuning constants for the pitch, the teams and the match.
// Every number the world and the renderer share lives here, so a balance
// change is one edit, never a hunt through the physics.
export const CANVAS = { width: 1280, height: 720 };

// The pitch sits inside the stands; goals stick out past each end line.
export const PITCH = {
  left: 90,
  top: 110,
  right: 1190,
  bottom: 610,
  goalDepth: 30,
  goalHalf: 78,
  centreX: 640,
  centreY: 360,
};

export const MATCH_SECONDS = 120;
export const PLAYER_RADIUS = 14;
export const BALL_RADIUS = 8;

export const HOME = {
  name: 'Sunset Strikers',
  short: 'SUN',
  kit: '#ff7a1a',
  trim: '#fff3e0',
  attack: 1, // attacks the right-hand goal
};
export const AWAY = {
  name: 'Harbor Hawks',
  short: 'HAR',
  kit: '#2f6df6',
  trim: '#dbeafe',
  attack: -1, // attacks the left-hand goal
};

// Kickoff spots, home on the left. Away mirrors them across the centre.
export const FORMATION = [
  { role: 'GK', x: 135, y: 360 },
  { role: 'DF', x: 310, y: 235 },
  { role: 'DF', x: 310, y: 485 },
  { role: 'MF', x: 480, y: 360 },
  { role: 'FW', x: 600, y: 360 },
];

export const PHYSICS = {
  playerWalk: 205,
  playerSprint: 305,
  playerDribble: 185,
  accel: 2400,
  friction: 2.1, // players lose speed this fast when no key is held
  ballFriction: 0.9, // per second, exponential
  ballBounce: 0.55,
  pickupRadius: 30,
  stealRadius: 34, // must exceed the 26px separation gap, or a presser can never stay close enough to tackle
  stealInterval: 0.7, // seconds a presser needs beside the carrier to win it
  passSpeed: 560,
  shotMinSpeed: 520,
  shotMaxSpeed: 920,
  chargeSeconds: 0.75,
  staminaMax: 100,
  staminaDrain: 34, // per second of sprinting
  staminaRegen: 16, // per second while not sprinting
  staminaTiredBelow: 25, // under this, sprinting stops working
};

export const DIFFICULTY = {
  amateur: {
    label: 'AMATEUR',
    blurb: 'A gentle first match — the Hawks press slowly and their keeper naps.',
    aiSpeed: 0.82,
    aiReact: 0.55, // seconds before the AI answers a loose ball
    aiShotError: 46,
    aiShootRange: 300,
    gkRange: 120,
    gkSpeed: 0.85,
    stealChance: 0.3,
  },
  pro: {
    label: 'PRO',
    blurb: 'A proper contest — quick pressing, clever passes, a keeper who dives.',
    aiSpeed: 1.0,
    aiReact: 0.3,
    aiShotError: 28,
    aiShootRange: 360,
    gkRange: 165,
    gkSpeed: 1.05,
    stealChance: 0.45,
  },
  legend: {
    label: 'LEGEND',
    blurb: 'The Hawks at full flight — relentless pressing and a wall in goal.',
    aiSpeed: 1.14,
    aiReact: 0.16,
    aiShotError: 16,
    aiShootRange: 420,
    gkRange: 205,
    gkSpeed: 1.25,
    stealChance: 0.6,
  },
};
