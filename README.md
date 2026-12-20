# Skerry Post — Dawn Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/czs200000/flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/czs200000/flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

One little seaplane, a sack of letters, and a chain of golden post-rings
strung between low-poly skerries at first light. **Skerry Post — Dawn
Courier** is a complete browser flight game built for the make.fun bounty
[best-flight-game-20261220-1200](https://make.fun/bounty/best-flight-game-20261220-1200):
thread every ring in order, manage throttle, fuel and crosswind, then put
her down gently on the home strip.

## How to play

- **← → / A D** bank and turn · **↑ ↓** climb and descend
- **W / S** throttle (or mouse wheel) · **mouse** steers from screen centre
- **C** chase / cockpit camera · **P** pause · **M** sound · **R** restart

The HUD shows airspeed, altitude, heading with a compass strip, fuel,
throttle, wind and ring progress; the cockpit view adds a full instrument
panel with an artificial horizon. Fly too slowly and she stalls; run the
tank dry and you glide; arrive at the strip too fast or too steep and the
mail gets wet. Each ring splashes a little avgas back into the tank, so a
clean line is also a fuel strategy.

## The three routes

1. **First Light** — 5 wide rings, a full tank, barely a breeze. Learn the ropes.
2. **Crosswind Post** — 7 tighter rings, a real crosswind, less fuel.
3. **Ember Run** — 9 small rings at dusk, gusting wind and a thimble of fuel.

Score rewards rings threaded, fuel remaining, a quick route and a soft
touchdown.

## Running it

Pure static files, no build step and no network: open `game/index.html`
through any static server, or run `node serve.ts` and visit
http://127.0.0.1:8080/. The renderer is a hand-rolled canvas 3D projection
(faceted islands, sun-glitter sea, lighthouses, clouds, birds) and every
sound — puttering engine, wind rush, ring chimes — is synthesised live with
WebAudio. `main.ts` hands the entry in: it copies `game/` and
`screenshots/` to `$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` with the vendored make.fun library.

## Layout

- `game/src/game.js` — flight model, route state machine, HUD
- `game/src/render.js` — canvas 3D renderer (world, plane, cockpit)
- `game/src/levels.js` — the three routes and the seeded archipelago
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — WebAudio engine, wind and chimes

MIT licensed. Built for the make.fun bounty at
https://make.fun/bounty/best-flight-game-20261220-1200
