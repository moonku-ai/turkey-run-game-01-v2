# Turkey Trot 2: Feast Night Escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/moonku-ai/turkey-run-game-01-v2/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/moonku-ai/turkey-run-game-01-v2/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

A Thanksgiving stealth-escape game. You are the turkey. The farmer, his dog,
and the chef are all hungry. Collect the corn in each room, slip past the
patrols, and escape through the forest gate before you become dinner.

## Play

- **WASD / arrow keys** — move · **Shift** — dash (drains stamina)
- **E** — hide in a haystack, barrel, or pumpkin (break line of sight first)
- **Q** — gobble: scares the dog off for 3s, but every farmer nearby comes to
  investigate your position
- **Click** — throw a corn kernel as a decoy (patrolling farmers and chefs
  walk over to investigate; the dog ignores decoys)
- **P / Esc** — pause · **R** — restart · **Enter** — start

## The escape

Four rooms, each harder than the last:

1. **Farmyard** (dusk) — the farmer patrols with his knife.
2. **Barn** (night) — the farm dog joins: faster than your walk, hears your
   dash, ignores decoys. Gobble to scare it off.
3. **Kitchen** — the chef throws cleavers in arcs; the oven burns a life if
   you linger beside it.
4. **Dining Room** — all three hunters, a knife storm, and gravy puddles
   that slow you down. Reach the forest gate.

Score comes from corn (combo multiplier up to x5 for quick chains), near-miss
knife passes (+25), a rare pumpkin-pie slice (+100), hearts (+1 life), and
golden feathers. A full alarm (100%) makes every hunter converge on you for
5 seconds — hiding drops it fast.

## Tech

- Pure static web game: `game/index.html` + ES modules, no dependencies,
  no network needed. Deterministic simulation (mulberry32 seed + fixed
  1/60s timestep) — the same seed and inputs always give the same game.
- `?seed=` and `?shot=` URL params set up reproducible poses for
  screenshots; `window.G` exposes `step(n)`, `state()`, and `teleport(x, y)`
  for debugging.
- Sound effects are real `.ogg` files in `game/sfx/` (gobble, pickup,
  alarm, whoosh, win, caught, stage).
- `node --test tests/simulation.test.mjs` — 11 tests, including a full
  autopilot escape of all four stages.

## License

MIT — see [LICENSE](LICENSE).
