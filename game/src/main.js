// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the track decoration and the race. ?shot=start|play|end|harbor (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import {
  PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS, PHASE_TITLE,
  createWorld, resetToTitle, selectCar, selectTrack, startCountdown, stepWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import {
  SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';
import {
  countdownBeeps, engineSound, finishJingle, isMuted, setMuted, unlockAudio,
} from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

/** Title-screen click zones, in logical pixels (the canvas is 1280x720). */
const TRACK_CARDS = [
  { x: 300, y: 208, w: 320, h: 92 },
  { x: 660, y: 208, w: 320, h: 92 },
];
const CAR_CARDS = [
  { x: 240, y: 352, w: 190, h: 96 },
  { x: 450, y: 352, w: 190, h: 96 },
  { x: 660, y: 352, w: 190, h: 96 },
  { x: 870, y: 352, w: 190, h: 96 },
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const trackParam = Number.parseInt(params.get('track') ?? '', 10);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
if (Number.isInteger(trackParam) && trackParam >= 0 && trackParam < TRACKS.length) {
  selectTrack(world, trackParam);
}
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Debugging hook: the screenshot driver reads the staged race state from here.
  window.__world = world;
  window.__scene = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLights = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    unlockAudio();
    startCountdown(world);
    screen = SCREEN_COUNTDOWN;
    lastLights = 0;
    announce(`Racing on ${world.track.def.name}. 3 laps.`);
  }

  function endRace() {
    screen = SCREEN_RESULTS;
    finishJingle();
    const pos = world.positions[world.playerIndex];
    if (best === 0 || pos < best) {
      best = pos;
      saveBest(best);
    }
    announce(`Finished P${pos}.`);
  }

  function toTitle() {
    resetToTitle(world);
    screen = SCREEN_TITLE;
    announce('Sunset Grand Prix. Press Enter or click to race.');
  }

  function clickZone(click) {
    if (!click) return null;
    const rect = canvas.getBoundingClientRect();
    const x = (click.x - rect.left) * (1280 / rect.width);
    const y = (click.y - rect.top) * (720 / rect.height);
    return { x, y };
  }

  function handleTitleClick(point) {
    for (let t = 0; t < TRACK_CARDS.length; t += 1) {
      const c = TRACK_CARDS[t];
      if (point.x >= c.x && point.x <= c.x + c.w && point.y >= c.y && point.y <= c.y + c.h) {
        selectTrack(world, t);
        return true;
      }
    }
    for (let i = 0; i < CAR_CARDS.length; i += 1) {
      const c = CAR_CARDS[i];
      if (point.x >= c.x && point.x <= c.x + c.w && point.y >= c.y && point.y <= c.y + c.h) {
        selectCar(world, i);
        return true;
      }
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    const key = input.takeKey();
    const click = clickZone(input.takeClick());
    if (actions & ACTION_MUTE) setMuted(!isMuted());
    if (key && key.startsWith('Digit')) {
      const n = Number.parseInt(key.slice(5), 10);
      if (screen === SCREEN_TITLE && n >= 1 && n <= 4) selectCar(world, n - 1);
    }
    if (screen === SCREEN_TITLE) {
      if (click && handleTitleClick(click)) return;
      if ((actions & ACTION_CONFIRM) || click) startRace();
    } else if (screen === SCREEN_COUNTDOWN) {
      if (actions & ACTION_RESTART) toTitle();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) toTitle();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) screen = SCREEN_PLAY;
      else if (actions & ACTION_RESTART) toTitle();
    } else if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_RESTART) toTitle();
      else if (actions & ACTION_CONFIRM) toTitle();
    }
  }

  function step() {
    if (world.phase === PHASE_COUNTDOWN) {
      const events = stepWorld(world, input.control());
      void events;
      if (world.lights !== lastLights) {
        lastLights = world.lights;
        countdownBeeps(world.lights);
      }
      if (world.phase === PHASE_RACE) {
        screen = SCREEN_PLAY;
        announce('Go!');
      }
      return;
    }
    if (world.phase === PHASE_RACE) {
      const events = stepWorld(world, input.control());
      if (world.phase === PHASE_RESULTS) endRace();
      void events;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = world.cars[world.playerIndex];
    engineSound(Math.min(1, Math.abs(player.speed) / player.spec.topSpeed), screen === SCREEN_PLAY);
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Grand Prix. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
