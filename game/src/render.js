// render.js — everything the eye sees: a pre-rendered static layer for the
// whole circuit (grass, sand, sea, asphalt, kerbs, start line, palms and
// grandstand), the cars, and the HUD (lap, position, speed, timer, minimap).

import {
  BOUNDS, CENTRELINE, HALF_WIDTH, SAMPLE_COUNT, TRACK_WIDTH,
  curvatureAt, headingAt, nearestSample,
} from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

const WORLD_PAD = 220;
const SEA_Y = BOUNDS.maxY + 110;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pathOf(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** The static world, drawn once to an offscreen canvas in world units. */
export function buildStaticLayer() {
  const w = Math.ceil(BOUNDS.maxX - BOUNDS.minX + WORLD_PAD * 2);
  const h = Math.ceil(BOUNDS.maxY - BOUNDS.minY + WORLD_PAD * 2 + 260);
  const ox = BOUNDS.minX - WORLD_PAD;
  const oy = BOUNDS.minY - WORLD_PAD;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.translate(-ox, -oy);

  // Grass with mow stripes.
  ctx.fillStyle = '#4d9c52';
  ctx.fillRect(ox, oy, w, h);
  ctx.fillStyle = '#47914c';
  for (let y = oy; y < oy + h; y += 160) ctx.fillRect(ox, y, w, 80);

  // Sand, then the sea along the south edge.
  ctx.fillStyle = '#e6cf9a';
  ctx.fillRect(ox, SEA_Y - 70, w, 90);
  ctx.fillStyle = '#2f7fc2';
  ctx.fillRect(ox, SEA_Y + 20, w, oy + h - SEA_Y - 20);
  ctx.fillStyle = '#3b8fd4';
  for (let y = SEA_Y + 20; y < oy + h; y += 46) {
    ctx.fillRect(ox, y, w, 10);
  }
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.35;
  for (let y = SEA_Y + 34; y < oy + h; y += 46) {
    for (let x = ox + ((y * 7) % 240); x < ox + w; x += 240) {
      ctx.fillRect(x, y, 90, 3);
    }
  }
  ctx.globalAlpha = 1;

  // Asphalt: white edge, then dark surface.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = '#f2f2ea';
  ctx.lineWidth = TRACK_WIDTH + 8;
  ctx.stroke();
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = '#3d414c';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Centre dashes.
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Direction chevrons on the asphalt.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  for (let i = 0; i < SAMPLE_COUNT; i += 60) {
    const [x, y] = CENTRELINE[i];
    const h = headingAt(i);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Red/white kerbs where the road bends.
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    if (curvatureAt(i) < 0.028) continue;
    const [x, y] = CENTRELINE[i];
    const h = headingAt(i);
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const block = Math.floor(i / 3) % 2 === 0 ? '#d23b2e' : '#f5f2e8';
    ctx.fillStyle = block;
    for (const side of [-1, 1]) {
      const cx = x + nx * side * (HALF_WIDTH - 2);
      const cy = y + ny * side * (HALF_WIDTH - 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(h);
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }

  // Start/finish: a checkered band across the road at sample 0.
  {
    const [x, y] = CENTRELINE[0];
    const h = headingAt(0);
    const sq = 12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-HALF_WIDTH + c * sq, -sq + r * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  // Palm trees and bushes, kept clear of the asphalt.
  const rnd = mulberry32(20261203);
  const decor = [];
  let tries = 0;
  while (decor.length < 46 && tries < 600) {
    tries++;
    const x = BOUNDS.minX + rnd() * (BOUNDS.maxX - BOUNDS.minX);
    const y = BOUNDS.minY + rnd() * (BOUNDS.maxY - BOUNDS.minY);
    if (y > SEA_Y - 80) continue;
    const { dist } = nearestSample(x, y, 0);
    if (dist < HALF_WIDTH + 70) continue;
    decor.push([x, y, rnd()]);
  }
  for (const [x, y, r] of decor) {
    if (r < 0.72) {
      // Palm: trunk and fronds.
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 6, y - 18, x + 10, y - 30);
      ctx.stroke();
      ctx.fillStyle = '#2f8f3e';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + r;
        ctx.beginPath();
        ctx.ellipse(x + 10 + Math.cos(a) * 13, y - 30 + Math.sin(a) * 8, 15, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#8a5a2e';
      ctx.beginPath();
      ctx.arc(x + 10, y - 28, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#3c7f43';
      ctx.beginPath();
      ctx.arc(x, y, 9 + r * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tire stacks guarding the hairpin (west end) and final corner.
  for (const [x, y] of [[352, 690], [352, 960], [1960, 1180], [1760, 430]]) {
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = '#1c1e22';
      ctx.beginPath();
      ctx.arc(x + k * 16, y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d44';
      ctx.beginPath();
      ctx.arc(x + k * 16, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Grandstand beside the start straight.
  ctx.save();
  ctx.translate(430, 1330);
  ctx.fillStyle = '#8e2f32';
  ctx.fillRect(-90, 0, 180, 46);
  ctx.fillStyle = '#e8b13c';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 12; c++) {
      ctx.fillRect(-84 + c * 15, 6 + r * 14, 11, 10);
    }
  }
  ctx.fillStyle = '#f5f2e8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET GP', 0, -10);
  ctx.restore();

  return { canvas: cv, ox, oy };
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 3, 4, CAR_WIDTH - 6);
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.roundRect(-6, -CAR_WIDTH / 2 + 3, 13, CAR_WIDTH - 6, 4);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 3, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 3, 4);
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222222';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -1, 0.5);
  ctx.restore();

  // Drift smoke.
  if (car.drifting) {
    ctx.fillStyle = 'rgba(240,240,240,0.5)';
    ctx.beginPath();
    ctx.arc(car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16, 7 + (time % 0.2) * 20, 0, Math.PI * 2);
    ctx.fill();
  }
}

function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 18, 28, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

/** Draw the whole frame. view: { layer, camera, cars, player, state, ... } */
export function render(ctx, W, H, view) {
  const { layer, camera } = view;
  // Grass base so the frame never shows the page background at the world's edge.
  ctx.fillStyle = '#4d9c52';
  ctx.fillRect(0, 0, W, H);
  // World.
  const sx = W / 2 - camera.x * camera.zoom;
  const sy = H / 2 - camera.y * camera.zoom;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.drawImage(layer.canvas, layer.ox, layer.oy);
  for (const car of view.cars) drawCar(ctx, car, view.time);
  ctx.restore();

  // --- HUD (screen space) ---
  const p = view.player;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap / position / times.
  panel(ctx, 16, 14, 250, 108);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, 3)}/3`, 30, 46);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`P${view.position}`, 150, 46);
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`TIME ${fmtTime(view.raceTime)}`, 30, 76);
  ctx.fillText(`BEST ${fmtTime(view.bestLap)}`, 30, 100);
  // Top-right: speed.
  panel(ctx, W - 206, 14, 190, 108);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(String(Math.round(Math.abs(p.forwardSpeed()) * 0.55)), W - 40, 74);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('km/h', W - 40, 100);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('SPEED', W - 190, 36);

  // Minimap (bottom-right) — skipped in the overview shot, where the whole
  // track is already the main view.
  if (!view.overview) {
    const mw = 220, mh = 140, mx = W - mw - 16, my = H - mh - 16;
  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16);
  const bw = BOUNDS.maxX - BOUNDS.minX;
  const bh = BOUNDS.maxY - BOUNDS.minY;
  const sc = Math.min(mw / bw, mh / bh);
  const ox2 = mx + (mw - bw * sc) / 2;
  const oy2 = my + (mh - bh * sc) / 2;
  ctx.strokeStyle = '#f5f2e8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  CENTRELINE.forEach(([x, y], i) => {
    const px = ox2 + (x - BOUNDS.minX) * sc;
    const py = oy2 + (y - BOUNDS.minY) * sc;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of view.cars) {
    const px = ox2 + (car.x - BOUNDS.minX) * sc;
    const py = oy2 + (car.y - BOUNDS.minY) * sc;
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.color;
    ctx.beginPath();
    ctx.arc(px, py, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  }

  // Bottom-left: controls hint.
  ctx.fillStyle = 'rgba(12, 18, 28, 0.6)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#e8eef7';
  ctx.fillText('↑↓ gas / rem   ←→ setir   R ulang   M suara   P jeda', 18, H - 18);

  // Centre messages (hidden once the results card is up).
  if (view.banner && !view.results) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(12, 18, 28, 0.55)';
    ctx.fillText(view.banner, W / 2 + 3, H / 2 - 92);
    ctx.fillStyle = view.bannerColor || '#ffffff';
    ctx.fillText(view.banner, W / 2, H / 2 - 95);
    ctx.textAlign = 'left';
  }
  if (view.subBanner) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(view.subBanner, W / 2, H / 2 - 52);
    ctx.textAlign = 'left';
  }

  // Results card.
  if (view.results) {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
    ctx.fillRect(0, 0, W, H);
    const cw = 520, ch = 300;
    const cx = (W - cw) / 2, cy = (H - ch) / 2;
    panel(ctx, cx, cy, cw, ch);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HASIL BALAPAN', W / 2, cy + 48);
    ctx.font = '18px system-ui, sans-serif';
    view.results.forEach((row, i) => {
      const y = cy + 92 + i * 36;
      ctx.fillStyle = row.isPlayer ? '#ffd23f' : '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}.  ${row.name}`, cx + 36, y);
      ctx.textAlign = 'right';
      ctx.fillText(fmtTime(row.total), cx + cw - 36, y);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Tekan R untuk balapan lagi', W / 2, cy + ch - 22);
    ctx.textAlign = 'left';
  }

  // Title during countdown.
  if (view.showTitle) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('SUNSET GP', W / 2, 150);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('LOMBOK COASTAL CIRCUIT  ·  3 LAP  ·  4 MOBIL', W / 2, 182);
    ctx.textAlign = 'left';
  }
}

export { fmtTime };
