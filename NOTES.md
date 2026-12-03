# best-racing-game-20261202-2000 — Sunset GP, Lombok Coastal Circuit

Competition: "Make the best racing game" ($100 / 50 places, entries close
2026-12-03T20:00:00Z = 4 Dec 04:00 WITA). Built the evening of 3 Dec 2026
in one session; all code written fresh here, nothing copied from the kit
starter's game or any other entry.

## The game

Top-down 2D arcade racer, vanilla JS + canvas, no libraries, no network,
no build step. Open `game/index.html` in desktop Chrome (or serve `game/`
with any static server) and it plays.

- Track: closed coastal circuit sampled from a Catmull-Rom spline through
  12 hand-placed control points (long bottom straight, west hairpin,
  S-curves up the east side, tight final corner). Asphalt with white edges,
  dashed centre line, red/white kerbs on the bends, checkered start line,
  direction chevrons, palm trees, tire stacks, a grandstand and the sea
  along the south straight.
- Cars: 4 (you in yellow #7, Rani red #12, Bima blue #23, Sinta green #41).
  Arcade physics: forward/lateral velocity split, so steering at speed
  drifts; off-track drag and a soft wall.
- Race: 3 laps, 4 lap gates per lap (no corner-cutting a lap), countdown
  3-2-1-GO, positions by total progress, light rubber-banding so the field
  stays close, lap/best times, results card with projected finish times.
- HUD: lap, position, race time, best lap, big speed readout (km/h),
  minimap with live dots, controls hint.
- Sound: WebAudio only — engine hum following speed, skid hiss, countdown
  beeps, finish jingle. M to mute. Guarded: no audio, no crash.
- Controls: arrows/WASD drive, R restart, M mute, P pause.

## Files

- `game/index.html` — page + canvas.
- `game/src/track.js` — circuit spline, centreline samples, gates, curvature.
- `game/src/car.js` — car physics (drift, off-track drag, soft wall).
- `game/src/ai.js` — rival drivers (lookahead steering, brake for corners).
- `game/src/audio.js` — generated WebAudio sounds.
- `game/src/render.js` — static world layer, cars, HUD, minimap, results.
- `game/src/game.js` — race state machine, laps, positions, timing, camera.
- `game/src/shots.js` — screenshot presets (?shot=grid|race|overview|finish).
- `game/src/main.js` — bootstrap, input, frame loop.
- `main.ts` — copies game/ + screenshots/ to /output, writes dossier.json.
- `vendor/makefun-game.ts` — kit copy, unchanged.

## Screenshots

Real renders of the game's own code in headless Chromium
(/opt/meta-chromium/chrome) via CDP — the `--screenshot` flag does not
work in this build, so a small Node CDP script (/tmp/shot.mjs) navigates a
fresh target to the game's file:// URL and captures PNGs. The browser
needs the Hatch WebGL policy switches
(--hatch-webgl-allowed-domains-file/--sha256, policy
"hatch-webgl-all-origins-v1") and --allow-file-access-from-files for ES
modules from file://. Plain 127.0.0.1 HTTP is blocked by the browser's
local-network-access checks, so file:// was used instead.

- `1-cover-race.png` — ?shot=race, mid-race lap 2, P3 at 220 km/h.
- `2-grid-start.png` — ?shot=grid, the GO! launch from the checkered line.
- `3-overview-track.png` — ?shot=overview, the whole circuit from above.
- `4-finish-results.png` — ?shot=finish, results card (Kamu P1, 0:48.60).

All 1280x720 PNG, each under 256 KiB. First by name is the cover.
