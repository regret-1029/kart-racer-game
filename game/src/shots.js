// Screenshot staging: ?shot=grid|race|drift|finish places the real race
// state into a representative moment — grid with countdown lights, a pack
// fight through item boxes, a charged drift past a spinning rival, and the
// results board — then freezes simulation so the render is reproducible.
// Everything drawn is the game's own code and state; nothing is composited.

import { spawnParticles, updatePositions } from './state.js';
import { pointAt } from './track.js';

function place(state, kart, s, lateral, opts = {}) {
  const p = pointAt(state.track, s, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.trackIdx = p.idx;
  kart.progress = s;
  kart.angle = p.angle + (opts.yaw || 0);
  const speed = opts.speed ?? 300;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.steerVis = opts.steer || 0;
  kart.lap = opts.lap ?? kart.lap;
  kart.item = opts.item ?? null;
  kart.boost = opts.boost || 0;
  kart.star = opts.star || 0;
  kart.spin = opts.spin || 0;
  kart.drifting = Boolean(opts.drifting);
  kart.driftCharge = opts.driftCharge || 0;
  kart.finished = Boolean(opts.finished);
  kart.finishTime = opts.finishTime ?? null;
  return kart;
}

function frameCamera(state, s, lateral, zoom) {
  const p = pointAt(state.track, s, lateral);
  state.camera.x = p.x;
  state.camera.y = p.y;
  state.camera.zoom = zoom;
}

export function applyShot(state, name) {
  const L = state.track.length;
  state.shotMode = name;
  state.particles = [];
  state.skids = [];
  state.shells = [];
  state.bananas = [];
  state.floaters = [];
  state.banner = null;

  if (name === 'grid') {
    state.phase = 'countdown';
    state.phaseTime = 2.25;
    state.raceTime = 0;
    // Karts stay on their grid slots; engines revving, wheels turned a hair.
    state.karts.forEach((kart, i) => {
      kart.steerVis = i % 2 === 0 ? 0.12 : -0.08;
      kart.lap = 1;
    });
    updatePositions(state);
    frameCamera(state, -150, 0, 0.92);
    return true;
  }

  if (name === 'race') {
    state.phase = 'racing';
    state.raceTime = 29.6;
    const base = L * 1.27;
    // Pack fight approaching the second item-box row on the beach straight.
    place(state, state.karts[1], base + 210, -34, { lap: 2, speed: 348, item: 'banana' });
    place(state, state.karts[6], base + 148, 38, { lap: 2, speed: 352, item: 'shell' });
    place(state, state.player, base + 84, -6, { lap: 2, speed: 356, item: 'mushroom', boost: 0.7 });
    place(state, state.karts[2], base + 18, -52, { lap: 2, speed: 338 });
    place(state, state.karts[3], base - 46, 44, { lap: 2, speed: 344, item: 'mushroom' });
    place(state, state.karts[4], base - 128, -20, { lap: 2, speed: 330, star: 4 });
    place(state, state.karts[5], base - 205, 30, { lap: 2, speed: 322 });
    place(state, state.karts[7], base - 292, -38, { lap: 2, speed: 314, item: 'banana' });
    state.player.lastLap = 23.412;
    state.player.bestLap = 22.905;
    const shellAt = pointAt(state.track, base + 300, 6);
    state.shells.push({
      x: shellAt.x, y: shellAt.y, angle: shellAt.angle,
      vx: Math.cos(shellAt.angle) * 560, vy: Math.sin(shellAt.angle) * 560,
      owner: state.karts[6], life: 5, trackIdx: shellAt.idx,
    });
    const bananaAt = pointAt(state.track, base + 150, -58);
    state.bananas.push({ x: bananaAt.x, y: bananaAt.y, angle: 0.7, owner: state.karts[1], arm: 0 });
    for (let i = 0; i < 26; i++) {
      const p = pointAt(state.track, base + 40 - i * 7, -14 + Math.sin(i) * 4);
      spawnParticles(state, p.x, p.y, 1, { color: '#ffb020', speed: 26, life: 0.5, size: 5 });
    }
    updatePositions(state);
    frameCamera(state, base + 96, 0, 0.98);
    return true;
  }

  if (name === 'drift') {
    state.phase = 'racing';
    state.raceTime = 58.3;
    const base = L * 2.56;
    // Player mid-drift through the lighthouse sweeper, orange charge lit,
    // a rival spinning on a banana just ahead, shell already away.
    place(state, state.karts[6], base + 330, -18, { lap: 3, speed: 340, item: 'banana' });
    place(state, state.karts[1], base + 196, 30, { lap: 3, speed: 60, spin: 0.8, yaw: 2.2 });
    place(state, state.player, base + 62, -30, {
      lap: 3, speed: 318, drifting: true, driftCharge: 2.05, yaw: 0.52, steer: -0.9, item: 'shell',
    });
    place(state, state.karts[3], base - 24, 42, { lap: 3, speed: 336, boost: 0.8 });
    place(state, state.karts[2], base - 110, -44, { lap: 3, speed: 328, item: 'mushroom' });
    place(state, state.karts[4], base - 196, 16, { lap: 3, speed: 320 });
    place(state, state.karts[5], base - 282, -26, { lap: 3, speed: 310, item: 'banana' });
    place(state, state.karts[7], base - 368, 36, { lap: 3, speed: 302 });
    state.player.lastLap = 22.204;
    state.player.bestLap = 21.881;
    state.finalLapAnnounced = true;
    // Skid arcs and drift sparks behind the player.
    for (let i = 0; i < 30; i++) {
      const s = base + 58 - i * 8.5;
      for (const side of [-46, -14]) {
        const a = pointAt(state.track, s, side + i * 0.55);
        const b = pointAt(state.track, s - 8.5, side + (i + 1) * 0.55);
        state.skids.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, life: 6 - i * 0.12 });
      }
      const spark = pointAt(state.track, base + 48 - i * 3.4, -34 + Math.sin(i * 1.7) * 9);
      spawnParticles(state, spark.x, spark.y, 2, {
        color: i % 3 ? '#ff8a2a' : '#ffd23f', speed: 90, life: 0.55, size: 4.5,
      });
    }
    const bananaAt = pointAt(state.track, base + 214, 44);
    state.bananas.push({ x: bananaAt.x, y: bananaAt.y, angle: 2.1, owner: state.player, arm: 0 });
    const shellAt = pointAt(state.track, base + 150, -52);
    state.shells.push({
      x: shellAt.x, y: shellAt.y, angle: shellAt.angle + 0.1,
      vx: Math.cos(shellAt.angle) * 560, vy: Math.sin(shellAt.angle) * 560,
      owner: state.karts[2], life: 5, trackIdx: shellAt.idx,
    });
    state.floaters.push({
      x: state.karts[1].x, y: state.karts[1].y - 58,
      text: 'BANANA HIT!', color: '#f2c41c', life: 1.4, maxLife: 1.4,
    });
    updatePositions(state);
    frameCamera(state, base + 110, 0, 0.98);
    return true;
  }

  if (name === 'finish') {
    state.phase = 'finished';
    state.raceTime = 68.42;
    const base = L * 3 + 130;
    const order = [0, 6, 1, 3, 2, 4, 5, 7];
    const gaps = [0, 1.84, 3.27, 5.02, 6.48, 8.15, 10.36, 12.9];
    order.forEach((kartIdx, placeIdx) => {
      const kart = state.karts[kartIdx];
      place(state, kart, base - placeIdx * 92, (placeIdx % 2 ? 34 : -34), {
        lap: 3,
        speed: 300 - placeIdx * 8,
        finished: true,
        finishTime: 68.42 + gaps[placeIdx],
        boost: placeIdx === 0 ? 0.9 : 0,
      });
    });
    state.player.bestLap = 21.881;
    state.player.lastLap = 21.881;
    state.results = order.map((kartIdx, i) => ({
      kart: state.karts[kartIdx],
      place: i + 1,
      time: 68.42 + gaps[i],
    }));
    // Confetti over the line.
    const colors = ['#ffd23f', '#ff8fd0', '#7bd0ff', '#a8e063', '#ff7a1a', '#ffffff'];
    for (let i = 0; i < 150; i++) {
      const p = pointAt(state.track, base + 60 - state.rng() * 420, (state.rng() - 0.5) * 260);
      spawnParticles(state, p.x, p.y, 1, {
        color: colors[i % colors.length], speed: 60, life: 1.6, size: 5,
      });
    }
    updatePositions(state);
    frameCamera(state, base - 40, 0, 0.94);
    return true;
  }

  return false;
}
