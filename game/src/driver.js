// The drivers: AI rivals that chase the racing line, brake for corners, and stay
// close through rubber-banding — and the autopilot that drives the player's car
// during the screenshot scenes, so a shot shows a real race, not a posed one.

import { ROAD_HALF } from './config.js';
import { curvatureAhead, pointAhead } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Steer one car toward the racing line. `lane` is a lateral offset from the centre
 * (each car holds its own lane, so the field spreads across the road); `pace` scales
 * its top speed (rubber-banding lives here: behind cars run a touch faster).
 * Returns { throttle, steer, drift } for stepCar.
 */
export function driveCar(car, track, lane, pace) {
  // A short lookahead keeps the car on the racing line instead of cutting the
  // chord across the grass; when the car is already near the edge, aim straight
  // back at the centreline with no drift.
  const nearEdge = (car.offDist ?? 0) > ROAD_HALF - 12;
  const look = nearEdge ? 60 : 70 + Math.abs(car.speed) * 0.3;
  const useLane = nearEdge ? 0 : lane;
  const target = pointAhead(track, car.sample, look);
  // Aim at the target point shifted sideways into this car's lane.
  const nx = Math.cos(target.heading + Math.PI / 2);
  const ny = Math.sin(target.heading + Math.PI / 2);
  const tx = target.x + nx * useLane;
  const ty = target.y + ny * useLane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = clamp(diff * 3.0, -1, 1);

  // Corners reward braking early: the sharper the road ahead, the slower the target.
  // The lookahead grows with speed, so the fastest car starts braking soonest.
  const ahead = 160 + Math.abs(car.speed) * 0.45;
  const corner = curvatureAhead(track, car.sample, ahead);
  const cornerSpeed = clamp(430 - corner * 5200, 150, 430);
  const wantSpeed = Math.min(car.spec.topSpeed, cornerSpeed) * pace;
  const throttle = car.speed > wantSpeed ? -1 : (car.speed < wantSpeed * 0.98 ? 1 : 0.25);
  // Drift only through long sweepers, where the car is already turning hard and
  // well inside the road — never near the edge, where it would slide off.
  const drift = !nearEdge && Math.abs(diff) > 0.55 && car.speed > 260 && corner > 0.025 && corner < 0.05;
  return { throttle, steer, drift };
}

/** A rival's pace: a touch faster when behind the player, slower when ahead. */
export function rubberBandPace(rivalProgress, playerProgress, trackTotal) {
  const behind = (playerProgress - rivalProgress) / trackTotal;
  return clamp(1 + behind * 0.6, 0.92, 1.12);
}
