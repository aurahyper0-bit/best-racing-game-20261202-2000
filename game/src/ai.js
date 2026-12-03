// ai.js — the rival drivers: follow the racing line with a lookahead
// point, brake early for corners, and run a touch slower or faster per car
// so the field stays close for a whole race.

import { CENTRELINE, SAMPLE_COUNT, curvatureAt, headingAt } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Drive input for an AI car.
 * @param {Car} car
 * @param {number} skill 0..1 — higher means later braking and more speed.
 * @param {number} rubberBand signed boost: positive when the car is behind
 *   the player (catch up), negative when far ahead (let the race stay close).
 */
export function aiInput(car, skill, rubberBand) {
  const speed = Math.abs(car.forwardSpeed());
  // Look further ahead the faster we go.
  const look = Math.round(6 + speed * 0.045);
  const target = CENTRELINE[(car.sampleHint + look) % SAMPLE_COUNT];
  const wantAngle = Math.atan2(target[1] - car.y, target[0] - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // How tight is the road ahead? Slow down before a bend, not in it.
  let maxCurve = 0;
  for (let k = 4; k <= 26; k += 4) {
    const c = curvatureAt((car.sampleHint + k) % SAMPLE_COUNT);
    if (c > maxCurve) maxCurve = c;
  }
  // curvatureAt is radians per step; ~0.02 is a gentle bend, ~0.09 a hairpin.
  const cornerSpeed = 430 * (1 - Math.min(0.62, maxCurve * 7));
  const targetSpeed = Math.min(
    car.topSpeed * (0.9 + skill * 0.1) + rubberBand,
    cornerSpeed,
  );
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 40 || (Math.abs(diff) > 0.9 && speed > 200) ? 1 : 0;
  return { steer, throttle, brake };
}

/** Heading of the track at a car's current sample (for grid placement). */
export { headingAt };
