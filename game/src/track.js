// track.js — the Lombok Coastal Circuit: a closed loop sampled from a
// Catmull-Rom spline through hand-placed control points, plus the helpers
// cars and the renderer need: nearest point on the centreline, curvature,
// lap gates and the start/finish line.

export const TRACK_WIDTH = 96;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// Control points of the circuit, in world units (y grows downwards).
// A fast coastal loop: long bottom straight, a hairpin at the west end,
// flowing S-curves up the east side and a tight final corner.
const CONTROL_POINTS = [
  [430, 1180], // start/finish straight (bottom)
  [330, 830],
  [430, 480],
  [770, 300],
  [1260, 270],
  [1730, 390],
  [2040, 650],
  [2090, 1000],
  [1890, 1300],
  [1470, 1420],
  [990, 1370],
  [630, 1410],
];

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildSamples() {
  const n = CONTROL_POINTS.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return pts;
}

export const CENTRELINE = buildSamples();
export const SAMPLE_COUNT = CENTRELINE.length;

// Cumulative distance along the centreline, in world units.
export const CUMULATIVE = (() => {
  const cum = [0];
  for (let i = 1; i <= SAMPLE_COUNT; i++) {
    const a = CENTRELINE[i - 1];
    const b = CENTRELINE[i % SAMPLE_COUNT];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return cum;
})();
export const TRACK_LENGTH = CUMULATIVE[SAMPLE_COUNT];

// World bounds of the whole circuit, for the overview camera and minimap.
export const BOUNDS = (() => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of CENTRELINE) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
})();

// Four lap gates (fractions of the lap) a car must cross in order for the
// lap to count, so cutting a corner cannot fake a lap.
export const GATES = [0.25, 0.5, 0.75, 0.999];

/** Index of the centreline sample nearest (x, y), searching around a hint. */
export function nearestSample(x, y, hint = 0) {
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  const start = ((hint - window) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
  for (let k = 0; k < window * 2; k++) {
    const i = (start + k) % SAMPLE_COUNT;
    const dx = CENTRELINE[i][0] - x;
    const dy = CENTRELINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed distance from (x, y) to the centreline: + is left of travel. */
export function signedOffset(x, y, hint = 0) {
  const { index, dist } = nearestSample(x, y, hint);
  const a = CENTRELINE[index];
  const b = CENTRELINE[(index + 1) % SAMPLE_COUNT];
  const tx = b[0] - a[0];
  const ty = b[1] - a[1];
  const cross = tx * (y - a[1]) - ty * (x - a[0]);
  return { index, dist, side: cross >= 0 ? 1 : -1 };
}

/** Heading (radians) of the track at sample i. */
export function headingAt(i) {
  const a = CENTRELINE[((i - 1) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT];
  const b = CENTRELINE[(i + 1) % SAMPLE_COUNT];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Rough curvature at sample i: radians of turn per sample step. */
export function curvatureAt(i) {
  const h0 = headingAt((i - 6 + SAMPLE_COUNT) % SAMPLE_COUNT);
  const h1 = headingAt((i + 6) % SAMPLE_COUNT);
  let d = h1 - h0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d) / 12;
}

/** Distance along the lap (0..TRACK_LENGTH) for sample i. */
export function distanceAt(i) {
  return CUMULATIVE[((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
}
