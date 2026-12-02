// The race itself: the countdown, laps and gates, positions, car-to-car bumps,
// particles (dust, confetti) and the finish. The world advances in fixed 1/60 s
// steps; the renderer only paints what is here.

import { CARS, COUNTDOWN, GATE_COUNT, LAPS_TO_WIN, ROAD_HALF, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, nearestSample } from './track.js';
import { createCar, stepCar } from './car.js';
import { driveCar, rubberBandPace } from './driver.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_RESULTS = 'results';

export const EVENT_FINISH = 1;

/** Grid slots: two rows of two, behind the start line, facing along the track. */
function gridSlot(track, slot) {
  const back = 34 + Math.floor(slot / 2) * 52;
  const side = slot % 2 === 0 ? -ROAD_HALF / 2 : ROAD_HALF / 2;
  const heading = track.startHeading;
  const nx = Math.cos(heading + Math.PI / 2);
  const ny = Math.sin(heading + Math.PI / 2);
  const p = track.samples[(track.samples.length - Math.round(back / (track.total / track.samples.length))) % track.samples.length];
  return { x: p[0] + nx * side, y: p[1] + ny * side, angle: heading };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const world = {
    seed,
    random,
    trackIndex: 0,
    track: buildTrack(TRACKS[0], random),
    cars: [],
    playerIndex: 0,
    phase: PHASE_TITLE,
    countdown: 0,
    lights: 0,
    time: 0,
    lapTimes: [],
    lapStart: 0,
    results: null,
    resultsAt: 0,
    particles: [],
    message: null,
    messageAt: 0,
    best: 0,
    // Per-car race progress, kept here (not on the car) so the renderer can rank.
    progress: [],
    positions: [1, 2, 3, 4],
    finished: [],
  };
  resetGrid(world);
  return world;
}

/** Put all four cars on the grid for the current track. */
function resetGrid(world) {
  world.cars = CARS.map((spec, i) => {
    const slot = gridSlot(world.track, i);
    const car = createCar(spec, slot.x, slot.y, slot.angle);
    car.sample = 0;
    return car;
  });
  world.playerIndex = 0;
  world.progress = world.cars.map(() => 0);
  world.positions = [1, 2, 3, 4];
  world.finished = world.cars.map(() => null);
  world.lapTimes = [];
  world.time = 0;
  world.lapStart = 0;
  world.results = null;
  world.particles = [];
  world.message = null;
  for (let i = 0; i < world.cars.length; i += 1) {
    world['laps' + i] = 0;
    world['gate' + i] = 0;
    world['lastSample' + i] = 0;
  }
}

export function selectTrack(world, index) {
  world.trackIndex = index;
  world.track = buildTrack(TRACKS[index], createRandom(world.seed + index * 7919));
  world.phase = PHASE_TITLE;
  resetGrid(world);
}

export function selectCar(world, index) {
  // The player's car becomes the one picked; the grid order follows the pick.
  const order = [index, ...[0, 1, 2, 3].filter((i) => i !== index)];
  world.cars = order.map((specIndex, i) => {
    const slot = gridSlot(world.track, i);
    const car = createCar(CARS[specIndex], slot.x, slot.y, slot.angle);
    car.sample = 0;
    return car;
  });
  world.playerIndex = 0;
  world.progress = world.cars.map(() => 0);
  world.finished = world.cars.map(() => null);
}

export function startCountdown(world) {
  world.phase = PHASE_COUNTDOWN;
  world.countdown = 0;
  world.lights = 0;
  world.time = 0;
  world.lapStart = 0;
  world.lapTimes = [];
  world.results = null;
  world.finished = world.cars.map(() => null);
  world.progress = world.cars.map(() => 0);
  for (const car of world.cars) {
    car.speed = 0;
    car.skid = [];
  }
  for (let i = 0; i < world.cars.length; i += 1) {
    world['gate' + i] = 0;
    world['lastSample' + i] = 0;
    world['laps' + i] = 0;
    world.progress[i] = 0;
  }
  world['bestProgress'] = 0;
  world.message = null;
}

/** The player's lap (1-based) and progress within it, for the HUD. */
export function playerLap(world) {
  const lap = Math.floor(world.progress[world.playerIndex] / world.track.total) + 1;
  return Math.min(LAPS_TO_WIN, Math.max(1, lap));
}

function updateProgress(world) {
  const track = world.track;
  for (let i = 0; i < world.cars.length; i += 1) {
    const car = world.cars[i];
    const near = nearestSample(track, car.x, car.y, car.sample);
    car.sample = near.index;
    // Gates: the car must pass them in order; crossing the start line with all of
    // them done completes a lap. A gate is passed when the car's nearest centreline
    // sample reaches or passes the gate's sample — a car that cuts a corner wide
    // still counts, so a missed gate can never strand a car for a whole lap.
    const gate = world['gate' + i] ?? 0;
    let laps = world['laps' + i] ?? 0;
    const sampleCount = track.samples.length;
    const wrapped = near.index < 40 && world['lastSample' + i] > sampleCount - 40;
    if (wrapped && gate === GATE_COUNT) {
      laps += 1;
      world['laps' + i] = laps;
      world['gate' + i] = 0;
      if (i === world.playerIndex) {
        const lapTime = world.time - world.lapStart;
        world.lapTimes.push(lapTime);
        world.lapStart = world.time;
      }
      if (laps >= LAPS_TO_WIN && world.finished[i] === null) {
        world.finished[i] = world.time;
      }
    } else if (gate < GATE_COUNT) {
      const gateIndex = track.gates[gate].index;
      const forward = (((near.index - gateIndex) % sampleCount) + sampleCount) % sampleCount;
      if (forward < sampleCount / 4) world['gate' + i] = gate + 1;
    }
    world['lastSample' + i] = near.index;
    // Progress = laps * length + distance along. The grid sits just behind the
    // start line, so on the opening lap a car in the pre-line zone measures its
    // distance as negative — progress grows smoothly from ~0 through the line
    // instead of starting at nearly a full lap.
    let along = near.along;
    if (laps === 0 && near.index > track.samples.length - 80 && world.progress[i] < track.total / 2) {
      along -= track.total;
    }
    const total = laps * track.total + along;
    if (total > world.progress[i] - 30) world.progress[i] = Math.max(world.progress[i], total);
  }
  // Positions: most progress first.
  const order = world.cars.map((_, i) => i).sort((a, b) => world.progress[b] - world.progress[a]);
  order.forEach((carIndex, rank) => { world.positions[carIndex] = rank + 1; });
}

function bumpCars(world) {
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      const a = world.cars[i];
      const b = world.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = (a.spec.length + b.spec.length) / 2 - 6;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const swap = a.speed;
        a.speed = a.speed * 0.7 + b.speed * 0.3;
        b.speed = b.speed * 0.7 + swap * 0.3;
      }
    }
  }
}

function spawnParticles(world, car, kind) {
  if (kind === 'dust') {
    for (let n = 0; n < 2; n += 1) {
      world.particles.push({
        kind: 'dust',
        x: car.x + (world.random() - 0.5) * 30,
        y: car.y + (world.random() - 0.5) * 30,
        vx: (world.random() - 0.5) * 30, vy: (world.random() - 0.5) * 30,
        life: 0.7, size: 5 + world.random() * 6,
      });
    }
  }
  if (world.particles.length > 260) world.particles.splice(0, world.particles.length - 260);
}

function confetti(world) {
  const colors = ['#f2c94c', '#e8443c', '#3f8ef2', '#37b06a', '#f5f1e6', '#e86a92'];
  for (let n = 0; n < 140; n += 1) {
    world.particles.push({
      kind: 'confetti',
      x: 80 + world.random() * 1120, y: -20 - world.random() * 120,
      vx: (world.random() - 0.5) * 40, vy: 60 + world.random() * 90,
      life: 2.5 + world.random() * 2, size: 4 + world.random() * 5,
      color: colors[n % colors.length],
      spin: world.random() * 6,
    });
  }
}

/**
 * Advance the race one fixed step. `playerControl` drives the player's car while
 * racing; rivals always drive themselves. Returns event flags.
 */
export function stepWorld(world, playerControl) {
  let events = 0;
  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown += STEP;
    world.lights = Math.min(3, Math.floor(world.countdown / COUNTDOWN.light) + 1);
    if (world.countdown >= COUNTDOWN.light * 3) {
      world.phase = PHASE_RACE;
      world.lapStart = 0;
      world.time = 0;
    }
    return events;
  }
  if (world.phase !== PHASE_RACE) return events;
  world.time += STEP;

  // Player car, then rivals on their own lanes with rubber-banding.
  const player = world.cars[world.playerIndex];
  const pFlags = stepCar(player, playerControl, STEP, world.track);
  if (pFlags.onGrass) spawnParticles(world, player, 'dust');
  const lanes = [-18, 18, -6];
  let laneIdx = 0;
  for (let i = 0; i < world.cars.length; i += 1) {
    if (i === world.playerIndex) continue;
    const rival = world.cars[i];
    const pace = rubberBandPace(world.progress[i], world.progress[world.playerIndex], world.track.total);
    const control = driveCar(rival, world.track, lanes[laneIdx % lanes.length], pace);
    laneIdx += 1;
    const flags = stepCar(rival, control, STEP, world.track);
    if (flags.onGrass) spawnParticles(world, rival, 'dust');
  }
  bumpCars(world);
  updateProgress(world);

  // Wrong way: the player's progress fell well behind its best.
  const best = world['bestProgress'] ?? 0;
  if (world.progress[world.playerIndex] > best) world['bestProgress'] = world.progress[world.playerIndex];
  if (best - world.progress[world.playerIndex] > 220) {
    world.message = 'WRONG WAY!';
    world.messageAt = world.time;
  } else if (world.message === 'WRONG WAY!' && world.time - world.messageAt > 2) {
    world.message = null;
  }

  // The player's finish: keep racing until everyone is in (or time runs out),
  // then show the results.
  if (world.finished[world.playerIndex] !== null && world.results === null) {
    const allIn = world.finished.every((f) => f !== null);
    if (allIn || world.time - world.finished[world.playerIndex] > 20) {
      world.phase = PHASE_RESULTS;
      world.resultsAt = world.time;
      world.results = finishResults(world);
      confetti(world);
      events |= EVENT_FINISH;
    }
  }

  // Particles age.
  for (const p of world.particles) {
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    p.life -= STEP;
    if (p.kind === 'confetti') p.vy += 30 * STEP;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  return events;
}

/** Final standings: finishers by time, the rest by progress. */
function finishResults(world) {
  const rows = world.cars.map((car, i) => ({
    index: i,
    name: car.spec.name,
    color: car.spec.color,
    finished: world.finished[i] !== null,
    time: world.finished[i],
    progress: world.progress[i],
    isPlayer: i === world.playerIndex,
  }));
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.time - b.time;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return rows;
}

/** Reset the race to the title screen (same track, same seed). */
export function resetToTitle(world) {
  world.phase = PHASE_TITLE;
  world.countdown = 0;
  world.lights = 0;
  world.results = null;
  world['bestProgress'] = 0;
  for (let i = 0; i < world.cars.length; i += 1) {
    world['gate' + i] = 0;
    world['lastSample' + i] = 0;
  }
  resetGrid(world);
}
