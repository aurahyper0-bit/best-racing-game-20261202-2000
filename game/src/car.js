// car.js — arcade car physics: a velocity vector split into forward and
// lateral parts, so steering at speed gives a readable drift, plus
// off-track drag and a soft wall that pushes a car back onto the asphalt.

import { CENTRELINE, HALF_WIDTH, nearestSample } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

export class Car {
  constructor(opts) {
    this.name = opts.name;
    this.color = opts.color;
    this.number = opts.number;
    this.isPlayer = !!opts.isPlayer;
    // Driving skill: top speed and acceleration multipliers (AI cars differ).
    this.topSpeed = opts.topSpeed ?? 430;
    this.accel = opts.accel ?? 300;
    this.x = opts.x ?? 0;
    this.y = opts.y ?? 0;
    this.angle = opts.angle ?? 0;
    this.vx = 0;
    this.vy = 0;
    this.sampleHint = opts.sampleHint ?? 0;
    this.lap = 1;
    this.nextGate = 0; // index into GATES of the next gate to cross
    this.lapBase = 0; // progress value where the current lap started
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.offTrack = false;
    this.drifting = false;
    this.distance = 0; // distance along the current lap
    this.progress = 0; // continuous distance since the grid (negative behind the line)
    this.prevDist = 0; // distanceAt() at the last update, for progress deltas
  }

  forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  /** Nearest centreline sample and distance for this car's position. */
  trackState() {
    const { index, dist } = nearestSample(this.x, this.y, this.sampleHint);
    this.sampleHint = index;
    this.offTrack = dist > HALF_WIDTH - 6;
    return { index, dist, centre: CENTRELINE[index] };
  }

  /** One physics step. input: { steer (-1..1), throttle (0..1), brake (0..1) }. */
  step(input, dt) {
    const onRoad = !this.offTrack;
    const fwdX = Math.cos(this.angle);
    const fwdY = Math.sin(this.angle);
    let fSpeed = this.vx * fwdX + this.vy * fwdY;
    let lSpeed = -this.vx * fwdY + this.vy * fwdX;

    // Engine and brakes.
    if (input.throttle > 0) fSpeed += this.accel * input.throttle * dt;
    if (input.brake > 0) {
      if (fSpeed > 5) fSpeed -= 520 * input.brake * dt;
      else fSpeed -= 140 * input.brake * dt; // reverse, slow
    }
    // Drag grows with speed; off-track drag is much stronger.
    const drag = onRoad ? 0.32 : 1.15;
    fSpeed -= fSpeed * drag * dt;
    const cap = onRoad ? this.topSpeed : this.topSpeed * 0.45;
    if (fSpeed > cap) fSpeed = cap;
    if (fSpeed < -70) fSpeed = -70;

    // Steering: sharper when slow, gentler flat-out; drift when pushed.
    const steerAuthority = 2.35 * Math.max(0.35, 1 - Math.abs(fSpeed) / (this.topSpeed * 1.6));
    this.angle += input.steer * steerAuthority * (fSpeed / this.topSpeed) * dt;
    const grip = onRoad ? 7.5 : 3.2;
    const slip = Math.abs(input.steer) > 0.85 && Math.abs(fSpeed) > this.topSpeed * 0.55 ? 0.55 : 1;
    lSpeed *= Math.exp(-grip * slip * dt);
    this.drifting = Math.abs(lSpeed) > 55 && Math.abs(fSpeed) > 150;

    // Recompose the velocity from the (possibly new) heading.
    const nfx = Math.cos(this.angle);
    const nfy = Math.sin(this.angle);
    this.vx = nfx * fSpeed - nfy * lSpeed;
    this.vy = nfy * fSpeed + nfx * lSpeed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Soft wall: far outside the asphalt, push back and bleed speed.
    const st = this.trackState();
    if (st.dist > HALF_WIDTH + 42) {
      const dx = this.x - st.centre[0];
      const dy = this.y - st.centre[1];
      const d = Math.hypot(dx, dy) || 1;
      const push = st.dist - (HALF_WIDTH + 42);
      this.x -= (dx / d) * push;
      this.y -= (dy / d) * push;
      this.vx *= 0.55;
      this.vy *= 0.55;
    }
    return st;
  }
}
