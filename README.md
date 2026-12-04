# Starlight Cartographer

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tianchen0012/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tianchen0012/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A 2D space exploration game: pilot the survey ship **Wayfarer** across the
Aurelia system, chart all seven bodies, and bring the survey home to Beacon
Station — before the fuel runs out.

## The survey

Seven bodies wait out there, each on its own orbit around the star Aurelia:

- **Ember** — a scorched ember world rich in Helium-3
- **Verdant** — green seas and drifting spore forests
- **Shard** — a cracked ice giant with humming crystal spires
- **Rust** — red dunes and ancient riverbeds of ferric ore
- **Pale** — a pale moon holding a dead surveyor's black box
- **The Drift** — a derelict ring station that still answers a ping
- **Halo** — a ringed giant at the edge of the chart

Fly close, hold position, and scan. Each charted body writes itself into
the survey log and adds its cargo to the hold. Fuel burns only when you
thrust, so every leg is a decision: the fast line costs fuel, the slow line
costs sols. Bump a planet and the hull pays; drift too close to Aurelia and
it cooks. Run dry far from home and the survey ends where the ship stops.

Chart all seven, then dock at Beacon Station to finish the survey and take
the return bonus. A finished survey scores 100 points per body, 2 per unit
of cargo, and 250 for coming home — minus 5 for every sol spent.

## How to play

Serve `game/` with any static server (for example `node serve.ts` from the
repo root) and open `game/index.html` in desktop Chrome. No network
requests, no external assets, no build step.

- **W / ↑** — thrust
- **S / ↓** — brake
- **A D / ← →** — steer
- **E** — scan (hold position near an uncharted body)
- **Click the map** — set a waypoint and engage the autopilot
- **F** — toggle autopilot
- **+ / −** — zoom the camera
- **SPACE / ENTER** — launch, resume, fly again
- **ESC / P** — pause
- **M** — mute

The HUD shows fuel, hull, cargo, the sol count and the score. The survey
log (bottom left) records every discovery, and the minimap (bottom right)
shows the whole system at a glance.

## Files

- `game/src/config.js` — tuning, the seven bodies, the star and the station
- `game/src/random.js` — the seeded generator behind the starfield
- `game/src/world.js` — the system: orbits, scanning, docking, fuel, hull, log, score
- `game/src/ship.js` — steering: turning toward a point and knowing when to burn
- `game/src/input.js` — keyboard and mouse, waypoints and zoom
- `game/src/audio.js` — synthesised engine hum, scan ticks and discovery chimes
- `game/src/render.js` — all drawing: starfield, planets, ship, HUD, log, minimap, menus
- `game/src/shots.js` — deterministic screenshot scenes, flown by the autopilot
- `game/src/main.js` — boot, the fixed-step loop and the five screens
- `main.ts` — the hand-in program: copies game/ and screenshots/ to /output and writes dossier.json
- `serve.ts` — a tiny static server for local play (`node serve.ts`, then http://localhost:8080)
