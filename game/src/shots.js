// The screenshot scenes behind ?shot=start|play|end|harbor. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the same
// driver the rivals use, so the frame is what a short game really looks like and
// the same seed always gives the same frame.

import { STEP } from './config.js';
import { PHASE_RESULTS, selectTrack, startCountdown, stepWorld } from './world.js';
import { driveCar } from './driver.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

/** Seconds of racing before the play shot is taken. */
const PLAY_SECONDS = 18;
/** Seconds of racing on the harbour track before its shot is taken. */
const HARBOR_SECONDS = 16;
/** Hard cap while waiting for the finish in the end shot. */
const END_LIMIT_SECONDS = 300;

/** Drive the player's car the way a good rival would. */
function autopilot(world) {
  const player = world.cars[world.playerIndex];
  return driveCar(player, world.track, 0, 1);
}

/** Step the world forward with the autopilot driving the player, in fixed steps. */
function raceForward(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (world.phase === PHASE_RESULTS) break;
    stepWorld(world, autopilot(world));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * result to show. Scenes: start (title, cars on the grid), play (mid-race, lap 2),
 * end (results after the finish), harbor (mid-race on the second track).
 */
export function stageShot(name, world) {
  if (name === 'harbor') {
    selectTrack(world, 1);
    startCountdown(world);
    raceForward(world, HARBOR_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'play') {
    startCountdown(world);
    raceForward(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    startCountdown(world);
    raceForward(world, END_LIMIT_SECONDS);
    const over = world.phase === PHASE_RESULTS;
    return {
      screen: over ? SCREEN_RESULTS : SCREEN_PLAY,
      best: over ? world.positions[world.playerIndex] : 0,
    };
  }
  // start: the title screen, cars parked on the grid, nothing to simulate.
  return { screen: SCREEN_TITLE, best: 0 };
}
