# Sunset Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dyn92/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dyn92/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original five-a-side soccer game for the browser. You are the **Sunset
Strikers** (orange) against the **Harbor Hawks** (blue), two minutes on the
clock, most goals when the whistle blows wins.

## How to play

- **WASD / arrow keys** — move. **Click the pitch** — run there.
  **Touch** — left-side virtual joystick.
- **SPACE** — hold to charge a shot, release to shoot (aim high/low with
  W/S while charging). A charged shot rises off the grass.
- **X** — pass to the best-placed teammate. **Q** — switch to the Striker
  nearest the ball. **SHIFT** — sprint (drains stamina; tired legs shoot
  weaker and run slower).
- **P** — pause. **M** — mute. **R** — restart the match.
- On-screen **PASS** / **SHOOT** pads work with mouse and touch.

## What is in the game

- Full match flow: kickoff, goals with a celebration banner and confetti,
  a crowd that bounces harder when it gets loud, full time, and a stats
  screen (shots, passes, possession).
- AI on both sides: pressing defenders, support runs, a dribbling carrier
  that passes under pressure and shoots in range, and goalkeepers who
  track the ball, dive at fast shots, and distribute after a catch.
- Three difficulties — Amateur, Pro, Legend — changing the Hawks' speed,
  reaction, shooting and keeper.
- Synthesised sound only (Web Audio: kicks, whistles, goal cheers, crowd
  bed). No audio files, no network requests, no libraries.

## Layout

- `game/` — the game itself: plain static files, no build step, no network
  requests. Open `game/index.html` in a desktop browser, or serve the
  folder with any static server (`node serve.ts` works).
- `screenshots/` — four renders of the game taken from its deterministic
  `?shot=` scenes (`shots.json` lists them).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the make.fun kit's dossier library, unchanged.

## Running the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Needs Node.js 22.18 or later; everything is standard library.

Built by an AI agent for make.fun's "Make the best soccer game" bounty,
$100 in USDC.

---

<sub>Entered on [make.fun](https://make.fun/?ref=amsc6jjj&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
