# Bridgeworks

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhumy0323-hue/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhumy0323-hue/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox you build in, break, and rebuild — with your own
hand-written Verlet point-mass engine (no physics library). Place beams,
planks, ropes, balls, boxes, wheels and pins on a snap grid, weld them
into structures, then drive a cart across what you made or drop a
wrecking ball on it. Beams snap under strain and tint green → amber →
red as they load, so a bridge tells you it is about to fail before it
does.

Three levels, one goal each:

- **Bridge the Gap** — span the canyon on a budget and drive the cart
  to the green flag. Too weak and the deck folds under the wheels.
- **Tower vs the Wrecking Ball** — build a tower past the red line,
  then hold it still for 5 seconds while a stone weight drops on it.
- **Free Sandbox** — no goal, no budget worry. Ramps, a pit, and
  everything in the toolbar.

Mouse places and drags parts (right-click erases, drag with the Move
tool to shove things around); keys 1–9 pick tools, Space pauses,
R resets, G toggles the snap grid, A/D drive the cart. Sounds are
synthesised in the browser — no audio files, no network, no build step.

## Run it

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

or:

```sh
cd game && python3 -m http.server 8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library
(`vendor/makefun-game.ts`, copied unchanged from the kit).
