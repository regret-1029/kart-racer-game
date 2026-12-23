# Sunset Shores Kart GP

![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/regret-1029/kart-racer-game/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/regret-1029/kart-racer-game/reward.svg)

An original 2D top-down kart racer built for the
[make.fun best kart racer game bounty](https://make.fun/c/best-kart-racer-game-20261222-1600).
Eight karts, one sunset coastal circuit, three laps, and a box of trouble:
mushroom boosts, banana peels, homing shells and star power.

## Play

Serve the `game/` folder with any static HTTP server and open it in a desktop
browser — no build step, no network requests, everything is local:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

| Action | Keys |
| --- | --- |
| Accelerate / brake-reverse | ↑ ↓ or W S |
| Steer | ← → or A D |
| Drift (hold through a corner, release for mini-turbo) | Shift or Space |
| Use item | E, Enter, or click |
| Pause | P or Esc |
| Mute | M |
| Restart race | R |

Touch buttons appear on touch devices: steer left/right, gas, brake, drift, item.

## The race

- **Grid start** — 8 karts (you + 7 AI rivals with distinct pace and lines),
  a 3-2-1-GO countdown, and a false-start-free launch.
- **3 laps** around Sunset Shores: hairpin, esses, a beach straight and a
  lighthouse sweeper. Grass and sand drag you down; red-white kerbs don't.
- **Items** — drive through a floating item box to roll one: 🍄 mushroom boost,
  🍌 banana peel to drop behind you, 🐚 shell that hunts the kart ahead, or
  ⭐ star for invincible speed. Trailing racers roll better items.
- **Drifting** — hold drift while steering to slide; blue sparks mean a
  mini-turbo is charged, orange means a bigger one. Release to fire it.
- **Live standings** — position, lap counter, race clock, last/best lap, a
  minimap with every kart, and a results board when you cross the line first
  (or don't — the AI can win).

## Tech

Plain canvas 2D + WebAudio-synthesised engine and effects (no audio files, no
images, no libraries). Source is split by concern under `game/src/`:
`config`, `track`, `state`, `ai`, `input`, `audio`, `draw`, `shots`, `main`.
`main.ts` at the root is the make.fun hand-in program; it copies `game/` and
`screenshots/` to the output and writes `dossier.json` with the vendored
library in `vendor/`.

Screenshot staging: open `game/?shot=grid|race|drift|finish` to render the
exact scenes in `screenshots/`.

## License

MIT — see [LICENSE](LICENSE).
