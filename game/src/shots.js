// shots.js — screenshot presets: deterministic starting states for the
// four screenshots, so each one shows the game at its best without input.
// The game still runs live from the preset (cars keep driving), so a shot
// taken a few seconds after load shows real motion.

import {
  CENTRELINE, SAMPLE_COUNT, TRACK_LENGTH, distanceAt, headingAt,
} from './track.js';
import { TOTAL_LAPS } from './game.js';

/** Put a car at a point along the lap, at speed, facing the road. */
function placeAt(car, frac, lateral, speed) {
  const idx = Math.round(frac * SAMPLE_COUNT) % SAMPLE_COUNT;
  const [cx, cy] = CENTRELINE[idx];
  const h = headingAt(idx);
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  car.x = cx + nx * lateral;
  car.y = cy + ny * lateral;
  car.angle = h;
  car.vx = Math.cos(h) * speed;
  car.vy = Math.sin(h) * speed;
  car.sampleHint = idx;
  car.prevFrac = frac;
  car.nextGate = Math.floor(frac * 4);
  car.prevDist = distanceAt(idx);
  car.progress = (car.lap - 1) * TRACK_LENGTH + frac * TRACK_LENGTH;
  car.lapBase = (car.lap - 1) * TRACK_LENGTH;
}

export function applyShot(game, name) {
  game.autopilot = true;
  game.overview = false;
  game.reset();

  if (name === 'grid') {
    // Cars on the grid, countdown about to hit "1": the start itself.
    game.countdownT = 1.7;
    game.lastCount = 2;
    return;
  }

  if (name === 'race') {
    // Mid-race, lap 2, player chasing the leader through the east curves.
    // A lap here takes ~15 s, so lap 2 at 19 s in is 4 s old.
    game.state = 'racing';
    game.raceTime = 19;
    game.countdownT = 0;
    game.banner = '';
    game.subBanner = '';
    const laps = [2, 2, 2, 2];
    const fracs = [0.42, 0.47, 0.38, 0.55];
    const laterals = [14, -16, 20, -8];
    const speeds = [330, 350, 320, 360];
    game.cars.forEach((car, i) => {
      car.lap = laps[i];
      car.lapStart = 15;
      car.lapTimes = [15.2];
      placeAt(car, fracs[i], laterals[i], speeds[i]);
    });
    game.bestLap = 15.2;
    return;
  }

  if (name === 'overview') {
    // Whole circuit from above, lap 2, cars spread around the track.
    game.overview = true;
    game.state = 'racing';
    game.raceTime = 31;
    game.countdownT = 0;
    game.banner = '';
    game.subBanner = '';
    const fracs = [0.15, 0.4, 0.65, 0.88];
    game.cars.forEach((car, i) => {
      car.lap = 2;
      car.lapStart = 23;
      car.lapTimes = [15.4];
      placeAt(car, fracs[i], i % 2 === 0 ? 12 : -12, 300);
    });
    game.bestLap = 15.4;
    game.camera.zoom = game.fitZoom();
    game.camera.x = 1260;
    game.camera.y = 850;
    return;
  }

  if (name === 'finish') {
    // Player has just won: results card over the start straight.
    // 3 laps at ~16 s each: a winning total just under 49 s.
    game.state = 'finished';
    game.raceTime = 48.6;
    game.countdownT = 0;
    game.banner = 'FINISH!';
    game.bannerColor = '#ffd23f';
    game.bannerUntil = 999;
    game.subBanner = '';
    game.bestLap = 16.1;
    const fracs = [0.02, 0.985, 0.96, 0.93];
    game.cars.forEach((car, i) => {
      car.lap = TOTAL_LAPS + 1;
      car.finished = i < 2;
      car.finishTime = i === 0 ? 48.6 : 51.2;
      car.lapTimes = [16.2, 16.1, 16.3];
      placeAt(car, fracs[i], i % 2 === 0 ? 10 : -14, i < 2 ? 60 : 320);
    });
    game.results = [
      { name: 'Kamu', isPlayer: true, total: 48.6 },
      { name: 'Rani', isPlayer: false, total: 51.2 },
      { name: 'Bima', isPlayer: false, total: 59.8 },
      { name: 'Sinta', isPlayer: false, total: 66.4 },
    ];
    return;
  }

  // Unknown shot name: plain grid.
  game.countdownT = 1.7;
  game.lastCount = 2;
}

export { distanceAt };
