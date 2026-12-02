// The track: a closed Catmull-Rom spline through the control points, sampled into a
// dense centreline, plus everything derived from it — gates, curvature, decoration
// spots and the nearest-point lookup the cars and the lap counter use.

import { GATE_COUNT, ROAD_HALF } from './config.js';

/** How many samples the centreline is split into. */
const SAMPLES = 720;

/** Catmull-Rom through four points, t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Build a track from its definition: sample the spline, measure cumulative distance,
 * place the lap gates evenly along it, and scatter decoration (trees, bushes, tyre
 * stacks, grandstand) from the seeded random so every run looks the same.
 */
export function buildTrack(def, random) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  const perSegment = Math.max(4, Math.round(SAMPLES / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, j / perSegment));
    }
  }
  // Cumulative distance along the centreline, and the heading at each sample.
  const cum = [0];
  for (let i = 1; i <= samples.length; i += 1) {
    cum.push(cum[i - 1] + dist(samples[i - 1], samples[i % samples.length]));
  }
  const total = cum[samples.length];
  const headings = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // Curvature at each sample: how sharply the heading turns (radians per pixel).
  const curvature = samples.map((_, i) => {
    const h0 = headings[(i - 4 + samples.length) % samples.length];
    const h1 = headings[(i + 4) % samples.length];
    let d = h1 - h0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) / 8;
  });

  // Gates evenly spaced by distance; gate 0 is the start/finish line.
  const gates = [];
  for (let g = 0; g < GATE_COUNT; g += 1) {
    const target = (g / GATE_COUNT) * total;
    let idx = 0;
    while (idx < samples.length - 1 && cum[idx + 1] < target) idx += 1;
    gates.push({ index: idx, point: samples[idx], heading: headings[idx] });
  }

  // Decoration, kept clear of the road: trees and bushes on the grass, tyre stacks
  // just outside the corners, one grandstand beside the start straight.
  const trees = [];
  const bushes = [];
  const tyres = [];
  let guard = 0;
  while (trees.length < 46 && guard < 600) {
    guard += 1;
    const x = 30 + random() * 1220;
    const y = 76 + random() * 600;
    if (distanceToCentreline(x, y, samples) < ROAD_HALF + 42) continue;
    trees.push({ x, y, r: 13 + random() * 12 });
  }
  guard = 0;
  while (bushes.length < 40 && guard < 600) {
    guard += 1;
    const x = 30 + random() * 1220;
    const y = 76 + random() * 600;
    if (distanceToCentreline(x, y, samples) < ROAD_HALF + 26) continue;
    bushes.push({ x, y, r: 5 + random() * 6 });
  }
  for (let i = 0; i < samples.length; i += 6) {
    if (curvature[i] > 0.055) {
      const nx = Math.cos(headings[i] + Math.PI / 2);
      const ny = Math.sin(headings[i] + Math.PI / 2);
      const side = random() < 0.5 ? 1 : -1;
      tyres.push({
        x: samples[i][0] + nx * side * (ROAD_HALF + 14),
        y: samples[i][1] + ny * side * (ROAD_HALF + 14),
        stack: 2 + Math.floor(random() * 2),
      });
    }
  }
  const start = samples[0];
  const startHeading = headings[0];
  const gx = Math.cos(startHeading + Math.PI / 2);
  const gy = Math.sin(startHeading + Math.PI / 2);
  const grandstand = {
    x: start[0] + gx * (ROAD_HALF + 46),
    y: start[1] + gy * (ROAD_HALF + 46),
    angle: startHeading,
  };

  return {
    def, samples, cum, total, headings, curvature, gates,
    trees, bushes, tyres, grandstand,
    startPoint: start, startHeading,
  };
}

/** Distance from a point to the nearest centreline sample (coarse scan, decoration only). */
function distanceToCentreline(x, y, samples) {
  let best = Infinity;
  for (let i = 0; i < samples.length; i += 4) {
    const d = Math.hypot(samples[i][0] - x, samples[i][1] - y);
    if (d < best) best = d;
  }
  return best;
}

/**
 * The nearest centreline sample to a point, searching around a hint index first so a
 * car never snaps to the wrong side of the loop. Returns { index, dist, along } where
 * `along` is the distance along the track at that sample.
 */
export function nearestSample(track, x, y, hint) {
  const { samples, cum } = track;
  const n = samples.length;
  let best = -1;
  let bestD = Infinity;
  const span = 90;
  for (let k = -span; k <= span; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best === -1 || bestD > ROAD_HALF * ROAD_HALF * 4) {
    // Far from the hint (a reset, or a big off): scan the whole loop.
    for (let i = 0; i < n; i += 1) {
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD), along: cum[best] };
}

/** Point on the centreline `ahead` pixels past sample `index`, plus its heading. */
export function pointAhead(track, index, ahead) {
  const { samples, headings } = track;
  const n = samples.length;
  const step = track.total / n;
  const count = Math.max(1, Math.round(ahead / step));
  const j = (((index + count) % n) + n) % n;
  return { x: samples[j][0], y: samples[j][1], heading: headings[j] };
}

/** Sharpest curvature in the next `ahead` pixels past sample `index`. */
export function curvatureAhead(track, index, ahead) {
  const { curvature } = track;
  const n = curvature.length;
  const step = track.total / n;
  const count = Math.max(1, Math.round(ahead / step));
  let worst = 0;
  for (let k = 0; k <= count; k += 1) {
    const c = curvature[(((index + k) % n) + n) % n];
    if (c > worst) worst = c;
  }
  return worst;
}
