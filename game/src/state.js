// Race state: karts, projectiles, dropped bananas, particles, skid marks
// and the phase machine (title -> countdown -> racing -> finished).

import { RACERS, RACE, makeRng } from './config.js';
import { buildTrack, gridSlot } from './track.js';

export function createKart(def, slot, track) {
  const g = gridSlot(track, slot);
  return {
    def,
    slot,
    x: g.x,
    y: g.y,
    angle: g.angle,
    vx: 0,
    vy: 0,
    steerVis: 0,
    trackIdx: g.idx,
    progress: -64 - Math.floor(slot / 2) * 74,
    lap: 1,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    lapTimes: [],
    position: slot + 1,
    item: null,
    itemRoll: 0,
    boost: 0,
    star: 0,
    spin: 0,
    spinDir: 1,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    offroad: false,
    finished: false,
    finishTime: null,
    // AI brain scratch space.
    aiOffset: 0,
    aiWobble: Math.random() * Math.PI * 2,
    aiItemTimer: 2 + Math.random() * 3,
    aiStuck: 0,
    wrongWay: false,
    input: { gas: 0, brake: 0, steer: 0, drift: false, item: false },
  };
}

export function createRace(seed = 7) {
  const track = buildTrack(seed);
  const rng = makeRng(seed * 31337 + 5);
  const karts = RACERS.map((def, i) => createKart(def, i, track));
  return {
    seed,
    rng,
    track,
    karts,
    player: karts[0],
    phase: 'title',
    phaseTime: 0,
    raceTime: 0,
    countdownShown: 4,
    shells: [],
    bananas: [],
    particles: [],
    skids: [],
    floaters: [],
    banner: null,
    paused: false,
    muted: false,
    camera: { x: karts[0].x, y: karts[0].y, zoom: 1 },
    shake: 0,
    results: null,
    finalLapAnnounced: false,
  };
}

export function resetRace(state, seed = state.seed) {
  const fresh = createRace(seed);
  Object.assign(state, fresh);
  return state;
}

export function startCountdown(state) {
  resetRace(state, state.seed);
  state.phase = 'countdown';
  state.phaseTime = 0;
  state.countdownShown = 4;
}

// Rank by total progress; finished karts lock in by finish time ahead of
// everyone still running.
export function updatePositions(state) {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => {
    kart.position = i + 1;
  });
  return sorted;
}

export function spawnParticles(state, x, y, count, opts = {}) {
  const {
    color = '#ffffff',
    speed = 120,
    life = 0.6,
    size = 4,
    angle = null,
    spread = Math.PI * 2,
    gravity = 0,
    drag = 2,
  } = opts;
  for (let i = 0; i < count; i++) {
    const a = angle === null
      ? state.rng() * Math.PI * 2
      : angle + (state.rng() - 0.5) * spread;
    const v = speed * (0.35 + state.rng() * 0.85);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: life * (0.6 + state.rng() * 0.7),
      maxLife: life,
      size: size * (0.6 + state.rng() * 0.9),
      color,
      gravity,
      drag,
    });
  }
  if (state.particles.length > 900) {
    state.particles.splice(0, state.particles.length - 900);
  }
}

export function addFloater(state, x, y, text, color = '#ffffff') {
  state.floaters.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
}

export function showBanner(state, title, sub = '', time = 2.2) {
  state.banner = { title, sub, time, maxTime: time };
}

export function updateEffects(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    const d = Math.max(0, 1 - p.drag * dt);
    p.vx *= d;
    p.vy *= d;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.life -= dt;
    f.y -= 34 * dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const s of state.skids) s.life -= dt;
  state.skids = state.skids.filter((s) => s.life > 0);
  if (state.banner) {
    state.banner.time -= dt;
    if (state.banner.time <= 0) state.banner = null;
  }
  state.shake = Math.max(0, state.shake - dt * 26);
}

export function raceProgressText(state) {
  const p = state.player;
  return `Lap ${Math.min(p.lap, RACE.laps)}/${RACE.laps} · Position ${p.position}/8`;
}
