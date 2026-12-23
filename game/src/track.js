// Sunset Shores circuit: a closed Catmull-Rom loop sampled into a dense
// centreline. Every racer's progress, lap counting, off-road checks and AI
// steering all read from this one sampled line, so they can never disagree
// about where the track is.

import { TRACK, clamp, makeRng } from './config.js';

// Control points, clockwise from the start/finish straight (bottom, heading
// east): beach straight, lighthouse sweeper, northern esses, hairpin, then
// the long climb back down to the line.
const CONTROL = [
  [-820, 640],
  [-260, 710],
  [380, 690],
  [920, 540],
  [1140, 170],
  [880, -170],
  [1040, -560],
  [680, -880],
  [140, -750],
  [-260, -950],
  [-800, -810],
  [-1050, -410],
  [-740, -70],
  [-1070, 310],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

export function buildTrack(seed = 7) {
  const rng = makeRng(seed * 7919 + 13);
  const n = CONTROL.length;
  const pts = [];
  const per = Math.floor(TRACK.samples / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      pts.push(catmull(p0, p1, p2, p3, j / per));
    }
  }
  const count = pts.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    a.seg = Math.hypot(dx, dy);
    a.s = length;
    length += a.seg;
    a.tx = dx / (a.seg || 1);
    a.ty = dy / (a.seg || 1);
    a.nx = -a.ty;
    a.ny = a.tx;
    a.angle = Math.atan2(a.ty, a.tx);
  }
  // Curvature: how sharply the heading turns over the next stretch. AI uses
  // it to brake for the hairpin; the minimap ignores it.
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 26) % count];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    a.curve = d;
  }
  const track = {
    pts,
    count,
    length,
    halfWidth: TRACK.halfWidth,
    boxes: buildItemBoxes(pts, count),
    decor: buildDecor(pts, count, rng),
    bounds: computeBounds(pts),
  };
  return track;
}

function computeBounds(pts) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - 420, minY: minY - 420, maxX: maxX + 420, maxY: maxY + 420 };
}

// Five rows of three floating item boxes spread around the lap, so there is
// always a reason to fight for the racing line.
function buildItemBoxes(pts, count) {
  const rows = [0.07, 0.27, 0.47, 0.67, 0.87];
  const boxes = [];
  for (const f of rows) {
    const idx = Math.floor(f * count) % count;
    const p = pts[idx];
    for (const lateral of [-52, 0, 52]) {
      boxes.push({
        x: p.x + p.nx * lateral,
        y: p.y + p.ny * lateral,
        idx,
        lateral,
        active: true,
        respawn: 0,
        phase: boxes.length * 0.7,
      });
    }
  }
  return boxes;
}

// Scenery placed once at build time: palms and pines outside the kerbs,
// tyre stacks on corner exits, flags along the start straight, beach
// umbrellas to the east and a lighthouse on the sweeper.
function buildDecor(pts, count, rng) {
  const decor = { trees: [], tyres: [], flags: [], umbrellas: [], crowd: [] };
  for (let i = 0; i < count; i += 7) {
    const p = pts[i];
    for (const side of [-1, 1]) {
      const dist = TRACK.halfWidth + 46 + rng() * 190;
      const x = p.x + p.nx * side * dist + (rng() - 0.5) * 40;
      const y = p.y + p.ny * side * dist + (rng() - 0.5) * 40;
      if (nearestDist(pts, count, x, y) < TRACK.halfWidth + 34) continue;
      if (rng() < 0.72) {
        decor.trees.push({ x, y, r: 20 + rng() * 22, palm: rng() < 0.45, hue: rng() });
      }
    }
    if (Math.abs(p.curve) > 0.55 && rng() < 0.6) {
      const side = p.curve > 0 ? -1 : 1;
      decor.tyres.push({
        x: p.x + p.nx * side * (TRACK.halfWidth + 22),
        y: p.y + p.ny * side * (TRACK.halfWidth + 22),
        stack: 2 + Math.floor(rng() * 2),
      });
    }
  }
  // Flags and crowd along the start straight (samples near index 0).
  for (let k = -8; k <= 8; k++) {
    const idx = ((k * 6) % count + count) % count;
    const p = pts[idx];
    decor.flags.push({
      x: p.x + p.nx * (TRACK.halfWidth + 30),
      y: p.y + p.ny * (TRACK.halfWidth + 30),
      color: ['#e33f36', '#ffb020', '#2f6fd0', '#37b24d', '#c9407e'][Math.abs(k) % 5],
      phase: k * 0.6,
    });
    for (let c = 0; c < 7; c++) {
      decor.crowd.push({
        x: p.x + p.nx * (TRACK.halfWidth + 58 + (c % 3) * 15) + (rng() - 0.5) * 16,
        y: p.y + p.ny * (TRACK.halfWidth + 58 + (c % 3) * 15) + (rng() - 0.5) * 16,
        color: ['#ffd23f', '#ff8fd0', '#7bd0ff', '#a8e063', '#ffffff', '#ff7a1a'][Math.floor(rng() * 6)],
        phase: rng() * Math.PI * 2,
      });
    }
  }
  for (let i = 0; i < 16; i++) {
    const idx = Math.floor((0.16 + rng() * 0.14) * count);
    const p = pts[idx];
    const x = p.x + p.nx * (TRACK.halfWidth + 90 + rng() * 130);
    const y = p.y + p.ny * (TRACK.halfWidth + 90 + rng() * 130);
    if (nearestDist(pts, count, x, y) < TRACK.halfWidth + 40) continue;
    decor.umbrellas.push({
      x,
      y,
      color: ['#e33f36', '#ffb020', '#19b8c9', '#c9407e'][i % 4],
      angle: rng() * Math.PI * 2,
    });
  }
  decor.lighthouse = { x: 1360, y: -60 };
  decor.grandstand = { x: -260, y: 940 };
  return decor;
}

function nearestDist(pts, count, x, y) {
  let best = Infinity;
  for (let i = 0; i < count; i += 4) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Point at arc-distance s along the centreline (wraps), with heading/normal.
export function pointAt(track, s, lateral = 0) {
  const L = track.length;
  let d = ((s % L) + L) % L;
  // Binary search over cumulative arc length.
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.pts[mid].s <= d) lo = mid;
    else hi = mid - 1;
  }
  const p = track.pts[lo];
  const along = d - p.s;
  return {
    x: p.x + p.tx * along + p.nx * lateral,
    y: p.y + p.ty * along + p.ny * lateral,
    angle: p.angle,
    tx: p.tx,
    ty: p.ty,
    nx: p.nx,
    ny: p.ny,
    idx: lo,
    curve: p.curve,
  };
}

// Nearest centreline sample to (x, y), searching a window around a hint
// index so per-frame cost stays tiny and progress cannot teleport across
// the infield to a nearer but wrong stretch of track.
export function nearestOnTrack(track, x, y, hintIdx) {
  const count = track.count;
  let bestIdx = hintIdx;
  let bestD = Infinity;
  for (let off = -46; off <= 46; off++) {
    const idx = (((hintIdx + off) % count) + count) % count;
    const p = track.pts[idx];
    const dx = x - p.x;
    const dy = y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      bestIdx = idx;
    }
  }
  const p = track.pts[bestIdx];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  const along = (x - p.x) * p.tx + (y - p.y) * p.ty;
  return {
    idx: bestIdx,
    dist: Math.sqrt(bestD),
    lateral,
    s: p.s + clamp(along, -p.seg, p.seg),
    angle: p.angle,
    curve: p.curve,
  };
}

// Grid slot behind the start line: two columns, staggered rows, pole
// position on the inside of turn one.
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 64 + row * 74;
  const lateral = col === 0 ? -40 : 40;
  const p = pointAt(track, -back, lateral + (row % 2) * 6);
  return { x: p.x, y: p.y, angle: p.angle, idx: p.idx };
}
