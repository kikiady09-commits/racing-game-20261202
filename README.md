# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/kikiady09-commits/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/kikiady09-commits/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sunset Grand Prix — a top-down 2D racing game. Two original tracks (Sunset Coast and Harbor Loop), four cars that each handle differently, 3-lap races against three AI rivals, a countdown start, drifting with skid marks, a lap counter, a speed readout and a finish line that means something.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080.

## How to play

- Pick a track (1 or 2, or click) and a car (1–4, or click) on the title screen.
- ↑ / W accelerate · ↓ / S brake and reverse · ← → steer · SPACE drift · P pause · M mute · R restart.
- Corners reward braking early: brake before the turn, carry speed out of it. The grass is slow, so stay on the asphalt.
- 3 laps. The first car across the line after lap 3 wins; the results table shows every car's time.

## Layout

- `game/index.html` — the page, a 1280×720 canvas and nothing else.
- `game/src/config.js` — tuning, colours, the two tracks and the four cars.
- `game/src/track.js` — the spline centreline, gates, curvature and decoration.
- `game/src/car.js` — car physics: throttle, steering, drift, grass drag.
- `game/src/driver.js` — the AI rivals and the autopilot behind the screenshots.
- `game/src/world.js` — the race: countdown, laps, positions, bumps, finish.
- `game/src/render.js` — everything drawn: track, cars, HUD and screens.
- `game/src/shots.js` — the staged screenshot scenes (`?shot=start|play|end|harbor`).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

Screenshots are real renders of the game's own code, staged with `?shot=…&seed=1` (see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=wk27fxyg&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
