// game.js — the race itself: grid, countdown, laps and gates, positions,
// timing, camera, input and the shot presets used for screenshots.

import { Car } from './car.js';
import { aiInput } from './ai.js';
import { SoundEngine } from './audio.js';
import { buildStaticLayer, render } from './render.js';
import {
  BOUNDS, CENTRELINE, GATES, SAMPLE_COUNT, TRACK_LENGTH,
  distanceAt, headingAt,
} from './track.js';

export const TOTAL_LAPS = 3;

const ROSTER = [
  { name: 'Kamu', color: '#ffd23f', number: 7, isPlayer: true, topSpeed: 432, accel: 305, skill: 0.9 },
  { name: 'Rani', color: '#e23b3b', number: 12, isPlayer: false, topSpeed: 424, accel: 295, skill: 0.85 },
  { name: 'Bima', color: '#3b7fe2', number: 23, isPlayer: false, topSpeed: 412, accel: 288, skill: 0.7 },
  { name: 'Sinta', color: '#37b24d', number: 41, isPlayer: false, topSpeed: 400, accel: 280, skill: 0.55 },
];

function fmtLapTime(t) {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(2).padStart(5, '0')}`;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = buildStaticLayer();
    this.sound = new SoundEngine();
    this.keys = {};
    this.state = 'countdown'; // countdown | racing | finished
    this.countdownT = 3.6;
    this.lastCount = 4;
    this.raceTime = 0;
    this.banner = '';
    this.bannerColor = '#ffffff';
    this.bannerUntil = 0;
    this.subBanner = '';
    this.results = null;
    this.autopilot = false;
    this.overview = false;
    this.paused = false;
    this.camera = { x: 0, y: 0, zoom: 0.85 };
    this.cars = [];
    this.player = null;
    this.bestLap = null;
    this.position = 4;
    this.reset();
  }

  reset() {
    this.cars = ROSTER.map((spec, i) => {
      // Grid: two columns, behind the start line, player last.
      const back = 70 + Math.floor(i / 2) * 62;
      const side = i % 2 === 0 ? -22 : 22;
      const frac = 1 - back / TRACK_LENGTH;
      const idx = Math.round(frac * SAMPLE_COUNT) % SAMPLE_COUNT;
      const [cx, cy] = CENTRELINE[idx];
      const h = headingAt(idx);
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      const car = new Car({
        ...spec,
        x: cx + nx * side,
        y: cy + ny * side,
        angle: h,
        sampleHint: idx,
      });
      car.prevFrac = frac;
      car.lapStart = 0;
      car.progress = -back;
      car.prevDist = distanceAt(idx);
      car.lapBase = 0;
      car.nextGate = 0;
      return car;
    });
    this.player = this.cars[0];
    this.state = 'countdown';
    this.countdownT = 3.6;
    this.lastCount = 4;
    this.raceTime = 0;
    this.results = null;
    this.bestLap = null;
    this.position = 4;
    this.banner = '';
    this.subBanner = '';
    this.camera.zoom = this.overview ? this.fitZoom() : 0.85;
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
  }

  fitZoom() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const bw = BOUNDS.maxX - BOUNDS.minX + 200;
    const bh = BOUNDS.maxY - BOUNDS.minY + 200;
    return Math.min(W / bw, H / bh);
  }

  totalProgress(car) {
    return car.progress;
  }

  updatePositions() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return this.totalProgress(b) - this.totalProgress(a);
    });
    this.position = order.indexOf(this.player) + 1;
    return order;
  }

  updateLap(car, now) {
    // Continuous progress since the grid: wrap-aware delta of distanceAt,
    // clamped per frame so a hint jump can never skip a gate.
    let delta = distanceAt(car.sampleHint) - car.prevDist;
    if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
    if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
    delta = Math.max(-40, Math.min(40, delta));
    car.progress += delta;
    car.prevDist = distanceAt(car.sampleHint);

    // Gates are progress marks inside the lap, so a frame can never jump
    // over one the way a wrapped fraction could.
    if (car.nextGate < GATES.length && car.progress >= car.lapBase + GATES[car.nextGate] * TRACK_LENGTH) {
      car.nextGate++;
    }
    if (car.progress >= car.lapBase + TRACK_LENGTH) {
      if (car.nextGate >= GATES.length) {
        this.completeLap(car, now);
      } else {
        // Crossed the line without all gates (a cut): lap does not count,
        // but move the base forward so it cannot re-trigger.
        car.lapBase += TRACK_LENGTH;
        car.nextGate = 0;
      }
    }
  }

  completeLap(car, now) {
    const t = now - car.lapStart;
    car.lapTimes.push(t);
    car.lapStart = now;
    car.lapBase += TRACK_LENGTH;
    car.nextGate = 0;
    if (car.isPlayer && (this.bestLap === null || t < this.bestLap)) this.bestLap = t;
    car.lap++;
    if (car.lap > TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = now;
      if (car.isPlayer) this.finishRace();
      return;
    }
    if (car.isPlayer) {
      this.banner = car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
      this.bannerColor = '#ffd23f';
      this.bannerUntil = now + 2;
    }
  }

  finishRace() {
    this.state = 'finished';
    this.banner = 'FINISH!';
    this.bannerColor = '#ffd23f';
    this.bannerUntil = this.raceTime + 2.5;
    const order = this.updatePositions();
    this.results = order.map((car) => {
      if (car.finished) return { name: car.name, isPlayer: car.isPlayer, total: car.finishTime };
      // Projected finish: remaining distance at the car's average speed.
      const remaining = TOTAL_LAPS * TRACK_LENGTH - this.totalProgress(car);
      const avg = this.totalProgress(car) / Math.max(1, this.raceTime);
      return { name: car.name, isPlayer: car.isPlayer, total: this.raceTime + remaining / Math.max(120, avg) };
    });
    this.sound.jingle();
  }

  playerInput() {
    const k = this.keys;
    const steer = (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0);
    const throttle = (k.ArrowUp || k.KeyW) ? 1 : 0;
    const brake = (k.ArrowDown || k.KeyS) ? 1 : 0;
    return { steer, throttle, brake };
  }

  step(dt) {
    if (this.paused) return;
    const now = this.raceTime;

    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const n = Math.ceil(this.countdownT);
      if (n !== this.lastCount && n >= 1 && n <= 3) {
        this.lastCount = n;
        this.sound.beep(false);
      }
      this.banner = this.countdownT > 0.6 ? String(Math.max(1, Math.ceil(this.countdownT - 0.6))) : 'GO!';
      this.bannerColor = '#ffffff';
      this.subBanner = 'SUNSET GP — LOMBOK COASTAL CIRCUIT';
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.banner = 'GO!';
        this.bannerColor = '#7ee787';
        this.bannerUntil = 0.8;
        this.subBanner = '';
        this.sound.beep(true);
        for (const car of this.cars) car.lapStart = 0;
      }
      this.updateCamera(dt);
      return;
    }

    if (this.state === 'racing' || this.state === 'finished') {
      this.raceTime += dt;
      const order = this.updatePositions();
      const playerProgress = this.totalProgress(this.player);

      for (const car of this.cars) {
        if (car.finished) continue;
        let input;
        if (car.isPlayer && !this.autopilot) {
          input = this.playerInput();
        } else {
          const diff = playerProgress - this.totalProgress(car);
          const rubberBand = car.isPlayer ? 0 : Math.max(-14, Math.min(16, diff * 0.02));
          input = aiInput(car, car.skill ?? 0.7, rubberBand);
        }
        car.step(input, dt);
        this.updateLap(car, this.raceTime);
      }

      // Player engine sound.
      this.sound.update(
        Math.abs(this.player.forwardSpeed()) / this.player.topSpeed,
        this.player.drifting,
        this.state === 'racing',
      );

      if (this.raceTime > this.bannerUntil && this.state !== 'finished') this.banner = '';
      if (this.state === 'finished' && this.raceTime > this.bannerUntil) this.banner = '';
      this.updateCamera(dt);
    }
  }

  updateCamera(dt) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (this.overview) {
      const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
      const cy = (BOUNDS.minY + BOUNDS.maxY) / 2;
      this.camera.x += (cx - this.camera.x) * Math.min(1, dt * 2);
      this.camera.y += (cy - this.camera.y) * Math.min(1, dt * 2);
      this.camera.zoom += (this.fitZoom() - this.camera.zoom) * Math.min(1, dt * 2);
      return;
    }
    const p = this.player;
    const lead = 90;
    const tx = p.x + Math.cos(p.angle) * lead;
    const ty = p.y + Math.sin(p.angle) * lead;
    const k = Math.min(1, dt * 4.5);
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.camera.zoom += (0.85 - this.camera.zoom) * Math.min(1, dt * 2);
  }

  draw() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    render(this.ctx, W, H, {
      layer: this.layer,
      camera: this.camera,
      cars: this.cars,
      player: this.player,
      state: this.state,
      position: this.position,
      raceTime: this.state === 'countdown' ? 0 : this.raceTime,
      bestLap: this.bestLap,
      banner: this.banner,
      bannerColor: this.bannerColor,
      subBanner: this.subBanner,
      results: this.state === 'finished' ? this.results : null,
      showTitle: this.state === 'countdown',
      overview: this.overview,
      time: this.raceTime,
    });
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.overview) this.camera.zoom = this.fitZoom();
  }
}

export { fmtLapTime };
