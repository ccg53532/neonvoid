<!-- SUBMISSION STEP: in the two badge URLs below, replace ccg53532 with the
     GitHub account that owns this repository (the rank/reward badges must name the real
     owner/repo or the entry is refused). Everything else in this file is final. -->

# neonvoid

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/ccg53532/neonvoid/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/ccg53532/neonvoid/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**NEONVOID** is an original neon vector arena shooter for the desktop browser. Pilot a lone ship on a
warped star-grid against waves of geometric hunters — chasing Darts, weaving Diamonds, bursting Pinwheels,
orbiting Squares, splitting Pentagons and orb-spitting Hexagons. Chain kills to climb a ×10 score
multiplier, catch the cores the swarm drops (Triple Shot, Rapid Fire, Shield), and see how many waves
you survive. Title screen, pause, lives, escalating waves and a game-over screen with your final score —
all drawn live on a canvas with a synthesized Web Audio soundtrack of lasers and explosions. No assets,
no libraries, no build step: just HTML, CSS and vanilla JavaScript modules.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080 (Node 22, standard library only)
# then open http://localhost:8080 in a desktop browser
```

Or serve the `game/` folder with any static file server and open `game/index.html`.

**Controls:** WASD / arrow keys move · mouse aims · hold left mouse button or Space to fire ·
P or Esc pauses · M mutes.

## How it is put together

- `main.ts` — the entry program (Node 22): copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the bounty kit unchanged.
- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (tuning), `random.js` (seeded RNG), `input.js` (keyboard/mouse), `audio.js` (Web Audio synth),
  `world.js` (simulation: ship, enemies, waves, power-ups), `render.js` (canvas drawing and HUD),
  `main.js` (state machine, frame loop, screenshot staging via `?shot=`).
- `screenshots/` — real renders of the game in a browser, staged with `shots.json`.
- `serve.ts` — a tiny local static server for play-testing.

## License

MIT — see `LICENSE`.

---
<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
