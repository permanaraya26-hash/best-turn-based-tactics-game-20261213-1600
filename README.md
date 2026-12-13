# TIDELOCK WARDENS — every second round the tide climbs one step and drowns the low ground: 8 warden classes, 24 abilities, 12 foe kinds, 3 bosses, 6 campaign maps, 9 terrain kinds

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/permanaraya26-hash/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/permanaraya26-hash/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

**TIDELOCK WARDENS** is an original turn-based tactics game for the [make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600). Raiders hold the harbour causeways, and the sea itself is the clock: **every second round the tide climbs one step** — first the low mud drowns, then the causeway itself. Flooded tiles cost +2 move to wade and deal 2 damage at round end; deep channels drown for 8; high stone never floods. Stand beside a **sluice gate** and work it to drain the tide back a step, shove and drag raiders into the flood, root them where the water will take them, and hold the tide shrine — every positioning decision is also a decision about where the water will be in two rounds.

## How it plays

- **Draft a squad of 5 from 8 warden classes** (Warden, Harpooner, Sluicewright, Netter, Diver, Bellringer, Gullcaller, Chainhand), each with **3 abilities** — 24 in all: shoves, pulls, roots, area blasts, heals, shields, rallies, surges, and the Sluicewright's tide-draining Open the Sluice.
- **6 campaign maps** with rout / defeat-the-boss / hold-the-shrine objectives, **12 foe kinds** including **3 bosses** (Captain Vesk, the Bell Thief, Mother of Tides — on her map the tide climbs *every* round), and **9 terrain kinds** with height, cover and movement costs.
- **Initiative turn order** by speed, heroes and raiders interleaved, always shown as a queue. Blue tiles are your move range (true pathfinding costs), red tiles are strike targets, and hovering a foe shows a **combat forecast**: hit %, damage, cover and high-ground modifiers, counterattack.
- **Enemy AI** routes around walls by path distance, seeks high dry ground and cover, focuses wounded wardens, and its priests mend their allies. Balance was tuned with 60-seed bot simulations per map.
- **Mouse + keyboard**: click tiles and buttons, or arrows + Enter, 1–3 abilities, G work gate, Space wait, H help. Deterministic screenshot states at `?shot=cover|forecast|map|boss` (see `shots.json`).

## Run it

```sh
node serve.ts   # then open the local address it prints
```

No build step, no network request: `game/index.html` plus its ES modules under `game/src/`, all local, all art drawn in code on one canvas, sounds synthesised with WebAudio.

## Layout

- `game/src/data.js` — 8 classes, 24 abilities, 12 foes, 3 bosses, 6 maps, 9 terrain kinds (title-screen counts read from these arrays)
- `game/src/engine.js` — grid, tide clock, initiative, movement, forecasts, abilities, sluice gates
- `game/src/ai.js` — raider AI: path-distance routing, high-ground seeking, target focus
- `game/src/render.js` — canvas art: title/draft, campaign map, battle grid and panels
- `game/src/main.js` — input (mouse + keyboard), screens, enemy turn driver
- `game/src/shots.js` — deterministic screenshot states
- `game/src/audio.js` — synthesised WebAudio effects
- `game/src/random.js` — seeded RNG
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)

## Entry

Built for the make.fun bounty **best-turn-based-tactics-game-20261213-1600** by [@swift-coyote-45](https://make.fun/) · GitHub [permanaraya26-hash](https://github.com/permanaraya26-hash). MIT licensed.
