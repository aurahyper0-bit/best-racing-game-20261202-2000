// main.js — bootstrap: canvas, keyboard input, the frame loop, and the
// ?shot= presets (grid, race, overview, finish) used for screenshots.

import { Game } from './game.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);

function resize() {
  game.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  game.keys[e.code] = true;
  game.sound.start();
  if (e.code === 'KeyR') {
    game.autopilot = false;
    game.overview = false;
    game.reset();
  }
  if (e.code === 'KeyM') game.sound.toggleMute();
  if (e.code === 'KeyP') game.paused = !game.paused;
});
window.addEventListener('keyup', (e) => {
  game.keys[e.code] = false;
});
window.addEventListener('pointerdown', () => game.sound.start());

// Screenshot presets from the URL: ?shot=grid|race|overview|finish.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) applyShot(game, shot);

// Frame loop with a clamped delta so a hitch never teleports a car.
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
  last = now;
  game.step(dt);
  game.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for debugging and for the screenshot harness.
window.__game = game;
