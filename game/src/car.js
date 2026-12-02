// One car: its spec, its state, and the physics step — accelerate, brake, steer,
// drift, grass drag and the soft wall at the track's edge. Nothing here knows about
// laps or the race; that lives in world.js.

import { ROAD_HALF } from './config.js';
import { nearestSample } from './track.js';

/** A fresh car on the grid, facing along the track. */
export function createCar(spec, x, y, angle) {
  return {
    spec,
    x, y, angle,
    speed: 0,
    // Nearest centreline sample, kept across steps so the lookup never jumps sides.
    sample: 0,
    offTrack: false,
    drifting: false,
    steer: 0,
    // Skid-mark trail: pairs of rear-wheel points, drawn by the renderer.
    skid: [],
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance one car a fixed step.
 * `control` is { throttle: -1..1, steer: -1..1, drift: boolean }.
 * Returns flags the world uses for particles and sound: { skidding, onGrass }.
 */
export function stepCar(car, control, dt, track) {
  const s = car.spec;
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const offRoad = near.dist > ROAD_HALF;
  car.offTrack = offRoad;
  // How far the car sits from the centreline — the driver uses it to get back
  // on the road instead of drifting wider.
  car.offDist = near.dist;

  // --- longitudinal: throttle, brake, reverse, drag ---
  let accel = 0;
  if (control.throttle > 0) {
    // Acceleration fades as the car nears its top speed.
    const headroom = Math.max(0, 1 - car.speed / s.topSpeed);
    accel = control.throttle * s.accel * (0.25 + 0.75 * headroom);
  } else if (control.throttle < 0) {
    if (car.speed > 5) accel = control.throttle * s.brake;
    else accel = control.throttle * s.accel * 0.5; // reverse, capped below
  }
  car.speed += accel * dt;
  // Drag grows with speed; grass drags much harder, so the grass is a slow place.
  const drag = offRoad ? 0.9 : 0.12;
  car.speed -= car.speed * drag * dt;
  if (offRoad) car.speed -= 90 * dt;
  // Reverse is slow by design.
  car.speed = clamp(car.speed, -70, s.topSpeed * 1.04);

  // --- lateral: steering bites harder the faster the car goes, up to a point ---
  const speedFactor = clamp(Math.abs(car.speed) / 180, 0, 1);
  const grip = car.drifting ? s.grip * 0.45 : s.grip;
  const steerRate = grip * speedFactor * (car.speed < 0 ? -1 : 1);
  const driftBoost = control.drift && Math.abs(car.speed) > 120 ? 1.55 : 1;
  car.angle += control.steer * steerRate * driftBoost * dt;
  car.steer = control.steer;

  // Drift: the tail steps out — the car slides sideways a little while turning.
  const sliding = control.drift && Math.abs(car.speed) > 120;
  car.drifting = sliding;
  const slideAngle = sliding ? car.angle + control.steer * 0.35 : car.angle;
  const vx = Math.cos(slideAngle) * car.speed;
  const vy = Math.sin(slideAngle) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // --- the soft wall: past the grass verge the car is pushed back, slowed and
  // turned back toward the road, so it can never wedge itself against the edge ---
  const after = nearestSample(track, car.x, car.y, car.sample);
  car.sample = after.index;
  if (after.dist > ROAD_HALF + 58) {
    const p = track.samples[after.index];
    const dx = p[0] - car.x;
    const dy = p[1] - car.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    car.x += (dx / d) * (after.dist - (ROAD_HALF + 58));
    car.y += (dy / d) * (after.dist - (ROAD_HALF + 58));
    car.speed *= 0.85;
    let turn = track.headings[after.index] - car.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    car.angle += turn * 0.15;
  }

  // Record the rear wheels' path while drifting, for the skid marks.
  if (sliding) {
    const bx = car.x - Math.cos(car.angle) * (s.length / 2 - 4);
    const by = car.y - Math.sin(car.angle) * (s.length / 2 - 4);
    const px = Math.cos(car.angle + Math.PI / 2);
    const py = Math.sin(car.angle + Math.PI / 2);
    car.skid.push({
      x1: bx + px * (s.width / 2 - 3), y1: by + py * (s.width / 2 - 3),
      x2: bx - px * (s.width / 2 - 3), y2: by - py * (s.width / 2 - 3),
      life: 1,
    });
    if (car.skid.length > 90) car.skid.splice(0, car.skid.length - 90);
  }
  for (const mark of car.skid) mark.life -= dt * 0.12;

  return { skidding: sliding, onGrass: offRoad && Math.abs(car.speed) > 60 };
}
