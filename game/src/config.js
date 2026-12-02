// Every tuning number, colour and track shape in one place. The playfield is a fixed
// 1280x720 logical area; the renderer draws it 1:1, so no rule below depends on the
// screen size. A race is 3 laps, 4 cars, top-down, full track on screen at once.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps that win the race. */
export const LAPS_TO_WIN = 3;

/** Half the road's width, in pixels. */
export const ROAD_HALF = 54;

/** How many checkpoints a lap is split into (gates must be passed in order). */
export const GATE_COUNT = 12;

/** Countdown lights, in seconds each. */
export const COUNTDOWN = { light: 0.75, goHold: 1.2 };

export const PALETTE = {
  // Sunset Coast: warm late-afternoon grass and sand.
  coast: {
    grass: '#5d8a3c', grassDark: '#527a35', grassLight: '#679a45',
    sand: '#c9a86a', asphalt: '#3a3f4a', asphaltEdge: '#2c303a',
    kerbRed: '#d8443c', kerbWhite: '#f2ede2', line: '#e8e4d8',
    tree: '#2f6b2a', treeDark: '#245420', bush: '#4c7a33',
    stand: '#8a5a2b', standRoof: '#b8452f', crowd: ['#f2c94c', '#e86a92', '#4fc3f7', '#f2ede2'],
    sky: '#f7b267',
  },
  // Harbor Loop: cooler dusk harbour, blue-grey water beside the track.
  harbor: {
    grass: '#4a7d5c', grassDark: '#406e50', grassLight: '#54906a',
    sand: '#9aa5ad', asphalt: '#343a44', asphaltEdge: '#272c33',
    kerbRed: '#e0533d', kerbWhite: '#f2ede2', line: '#e8e4d8',
    tree: '#2a5d3a', treeDark: '#1f472c', bush: '#3f7050',
    stand: '#5a6b7d', standRoof: '#2f6db3', crowd: ['#f2c94c', '#e86a92', '#4fc3f7', '#f2ede2'],
    sky: '#7fb2d9',
  },
  hud: '#14181f', hudPanel: 'rgba(16,20,27,0.88)', text: '#f5f1e6', muted: '#b9c0c9',
  gold: '#f2c94c', flagBlack: '#14181f', flagWhite: '#f5f1e6',
};

/**
 * The two tracks. Each is a closed loop of control points the spline runs through;
 * `start` is the index of the control point the start/finish line sits just after.
 * Points are in world pixels; the loop must stay inside x 40..1240, y 78..664 so the
 * HUD bar (top) and the progress strip (bottom) never cover the road.
 */
export const TRACKS = [
  {
    id: 'coast',
    name: 'SUNSET COAST',
    subtitle: 'Twisty cliff-side circuit — brake early',
    palette: 'coast',
    points: [
      [150, 300], [210, 170], [420, 110], [680, 105], [930, 120], [1100, 190],
      [1160, 330], [1080, 470], [920, 560], [760, 620], [620, 560], [560, 430],
      [430, 400], [330, 500], [260, 620], [140, 560], [95, 420],
    ],
  },
  {
    id: 'harbor',
    name: 'HARBOR LOOP',
    subtitle: 'Fast straight, hairpin, late chicane',
    palette: 'harbor',
    points: [
      [180, 180], [480, 120], [820, 125], [1080, 170], [1160, 330], [1090, 480],
      [880, 430], [820, 560], [600, 640], [380, 620], [180, 540], [110, 360],
    ],
  },
];

/**
 * The four cars. The player picks one on the title screen; the other three race as
 * rivals. Each plays differently: top speed, acceleration and grip trade off, so no
 * car is best everywhere and the field stays close.
 */
export const CARS = [
  {
    id: 'ember', name: 'EMBER', color: '#e8443c', dark: '#a92c26', stripe: '#f5f1e6',
    topSpeed: 430, accel: 300, brake: 620, grip: 3.4, length: 46, width: 24,
    blurb: 'Balanced — quick everywhere',
  },
  {
    id: 'comet', name: 'COMET', color: '#3f8ef2', dark: '#2456a8', stripe: '#ffd94d',
    topSpeed: 470, accel: 250, brake: 560, grip: 3.1, length: 50, width: 23,
    blurb: 'Fastest on the straights',
  },
  {
    id: 'bull', name: 'BULL', color: '#f2a93c', dark: '#b57a1e', stripe: '#14181f',
    topSpeed: 415, accel: 350, brake: 680, grip: 3.7, length: 44, width: 26,
    blurb: 'Launches hard, brakes late',
  },
  {
    id: 'wasp', name: 'WASP', color: '#37b06a', dark: '#1f7a44', stripe: '#14181f',
    topSpeed: 445, accel: 285, brake: 600, grip: 3.9, length: 45, width: 24,
    blurb: 'Grips the corners hardest',
  },
];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-grand-prix.best';
