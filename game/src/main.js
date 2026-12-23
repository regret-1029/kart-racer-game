// Sunset Shores Kart GP — main loop, kart physics, items and race rules.
//
// Fixed-step simulation (120 Hz substeps) under a requestAnimationFrame
// render, so handling feels identical on 60 Hz and 144 Hz displays.

import { KartAudio } from './audio.js';
import { aiControl } from './ai.js';
import {
  ITEMS, ITEM_TABLE, KART, RACE, TRACK, clamp, makeRng, ordinal, wrapAngle,
} from './config.js';
import { draw } from './draw.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';
import {
  addFloater, createRace, resetRace, showBanner, spawnParticles,
  startCountdown, updateEffects, updatePositions,
} from './state.js';
import { nearestOnTrack, pointAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

const state = createRace(seed);
const input = new Input(canvas);
const audio = new KartAudio();
let viewW = 1280;
let viewH = 800;
let lastStatus = '';

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const base = clamp(Math.min(viewW / 1280, viewH / 800), 0.52, 1.25);
  state.camera.zoom = base * 1.02;
  if (state.shotMode) {
    // Screenshots are staged at 1280x800; keep the authored framing.
    state.camera.zoom = state.shotZoom || state.camera.zoom;
  }
}
window.addEventListener('resize', resize);

if (shot && applyShot(state, shot)) {
  state.shotZoom = state.camera.zoom;
}
resize();

function announce(msg) {
  if (msg !== lastStatus) {
    lastStatus = msg;
    statusEl.textContent = msg;
  }
}

// ---- kart physics --------------------------------------------------------

function stepKart(kart, ctrl, dt) {
  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  let forward = kart.vx * cos + kart.vy * sin;
  let lateral = -kart.vx * sin + kart.vy * cos;
  const speed = Math.hypot(kart.vx, kart.vy);
  kart.steerVis += (ctrl.steer - kart.steerVis) * Math.min(1, dt * 10);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 9.5 * dt * clamp(kart.spin, 0, 1);
    forward *= Math.max(0, 1 - 3.2 * dt);
    lateral *= Math.max(0, 1 - 3.2 * dt);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    // Drift state machine: engage with steer + speed, charge while sliding,
    // release into a mini-turbo scaled by charge.
    const wantDrift = ctrl.drift && Math.abs(ctrl.steer) > 0.25 && forward > 150;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(ctrl.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!ctrl.drift || forward < 105) {
        if (kart.driftCharge >= KART.driftChargeOrange) {
          kart.boost = Math.max(kart.boost, KART.superTurboTime);
          if (kart.def.player) audio.driftTurbo(true);
        } else if (kart.driftCharge >= KART.driftChargeBlue) {
          kart.boost = Math.max(kart.boost, KART.miniTurboTime);
          if (kart.def.player) audio.driftTurbo(false);
        }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt * (0.75 + Math.abs(ctrl.steer) * 0.45);
        laySkids(kart);
        driftSparks(kart);
      }
    }
    const steerAuthority = clamp(Math.abs(forward) / 150, 0, 1)
      * (forward < 0 ? -1 : 1);
    const rate = kart.drifting ? KART.driftSteerRate : KART.steerRate;
    const driftBias = kart.drifting ? kart.driftDir * 0.55 : 0;
    kart.angle += (ctrl.steer + driftBias) * rate * steerAuthority * dt;
  }

  const topSpeed = kart.boost > 0
    ? KART.boostTopSpeed
    : kart.star > 0
      ? KART.starTopSpeed
      : kart.offroad
        ? KART.grassTopSpeed
        : KART.topSpeed;
  if (kart.spin <= 0) {
    if (ctrl.gas) forward += KART.accel * dt * clamp(1.25 - forward / topSpeed, 0.12, 1.25);
    if (kart.boost > 0) forward += 520 * dt;
    if (kart.star > 0) forward += 260 * dt;
    if (ctrl.brake) {
      if (forward > 24) forward -= KART.brakeAccel * dt;
      else forward = Math.max(-KART.reverseMax, forward - 240 * dt);
    }
  }
  const drag = kart.offroad && kart.boost <= 0 ? KART.grassDrag : KART.drag;
  forward -= forward * drag * dt * (Math.abs(forward) > topSpeed ? 2.6 : 0.32);
  if (forward > topSpeed) forward = Math.max(topSpeed, forward - 300 * dt);

  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  lateral *= Math.exp(-grip * dt);

  const nc = Math.cos(kart.angle);
  const ns = Math.sin(kart.angle);
  kart.vx = nc * forward - ns * lateral;
  kart.vy = ns * forward + nc * lateral;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  if (kart.boost > 0) kart.boost -= dt;
  if (kart.star > 0) {
    kart.star -= dt;
    if (state.rng() < 0.75) {
      spawnParticles(state, kart.x, kart.y, 1, {
        color: ['#ffd23f', '#ff8fd0', '#7bd0ff'][Math.floor(state.rng() * 3)],
        speed: 70, life: 0.5, size: 4.5,
      });
    }
  }
  exhaust(kart, ctrl, speed);
  updateProgress(kart);
}

function laySkids(kart) {
  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  for (const side of [-13, 13]) {
    const x = kart.x - cos * 14 - sin * side;
    const y = kart.y - sin * 14 + cos * side;
    const key = side < 0 ? 'skidL' : 'skidR';
    if (kart[key]) {
      state.skids.push({ x1: kart[key].x, y1: kart[key].y, x2: x, y2: y, life: 6 });
    }
    kart[key] = { x, y };
  }
  if (state.skids.length > 1400) state.skids.splice(0, state.skids.length - 1400);
}

function driftSparks(kart) {
  const charged = kart.driftCharge >= KART.driftChargeOrange
    ? '#ff8a2a'
    : kart.driftCharge >= KART.driftChargeBlue
      ? '#4db8ff'
      : '#d8f2ff';
  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  spawnParticles(state, kart.x - cos * 16, kart.y - sin * 16, 2, {
    color: charged, speed: 130, life: 0.4, size: 4,
    angle: kart.angle + Math.PI, spread: 1.5,
  });
}

function exhaust(kart, ctrl, speed) {
  if (!ctrl.gas || kart.spin > 0) return;
  if (state.rng() > 0.4) return;
  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  spawnParticles(state, kart.x - cos * 24, kart.y - sin * 24, 1, {
    color: kart.offroad ? '#c9b183' : 'rgba(220,228,238,0.9)',
    speed: 42 + speed * 0.08, life: kart.offroad ? 0.8 : 0.45,
    size: kart.offroad ? 6 : 4, angle: kart.angle + Math.PI, spread: 0.7,
  });
}

function updateProgress(kart) {
  const near = nearestOnTrack(state.track, kart.x, kart.y, kart.trackIdx);
  kart.trackIdx = near.idx;
  kart.offroad = Math.abs(near.lateral) > TRACK.halfWidth + 9;
  const L = state.track.length;
  let delta = near.s - (kart.lastS ?? near.s);
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  // Ignore implausible jumps (spin across the infield) so laps stay honest.
  if (Math.abs(delta) < 90) kart.progress += delta;
  kart.lastS = near.s;
  const tangentDot = Math.cos(kart.angle) * Math.cos(near.angle)
    + Math.sin(kart.angle) * Math.sin(near.angle);
  kart.wrongWay = tangentDot < -0.45 && Math.hypot(kart.vx, kart.vy) > 85;

  if (state.phase !== 'racing' && state.phase !== 'finished') return;
  const lapIndex = Math.floor(kart.progress / L);
  if (kart.progress >= 0 && kart.lapStart === 0 && kart.lap === 1 && lapIndex === 0) {
    kart.lapStart = state.raceTime;
  }
  if (lapIndex >= kart.lap && kart.lap <= RACE.laps) {
    const lapTime = state.raceTime - kart.lapStart;
    if (lapTime > 8) {
      kart.lastLap = lapTime;
      kart.lapTimes.push(lapTime);
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = state.raceTime;
    kart.lap = lapIndex + 1;
    if (kart.def.player && !kart.finished) {
      if (kart.lap === RACE.laps) {
        showBanner(state, 'FINAL LAP!', 'Bring it home', 2.4);
        audio.lap(true);
        state.finalLapAnnounced = true;
      } else if (kart.lap < RACE.laps) {
        showBanner(state, `LAP ${kart.lap}`, '', 1.5);
        audio.lap(false);
      }
      announce(`Lap ${Math.min(kart.lap, RACE.laps)} of ${RACE.laps}, position ${kart.position}`);
    }
  }
  if (!kart.finished && kart.progress >= RACE.laps * L) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.def.player) finishRace();
  }
}

// ---- items ---------------------------------------------------------------

function rollItem(kart) {
  const table = ITEM_TABLE[clamp(kart.position, 1, 8) - 1];
  const total = table.mushroom + table.banana + table.shell + table.star;
  let r = state.rng() * total;
  for (const key of ['mushroom', 'banana', 'shell', 'star']) {
    r -= table[key];
    if (r <= 0) return key;
  }
  return 'mushroom';
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0 || kart.itemRoll > 0) return;
  const item = kart.item;
  kart.item = null;
  kart.aiItemTimer = 2.4 + state.rng() * 2.6;
  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  if (item === 'mushroom') {
    kart.boost = Math.max(kart.boost, KART.mushroomTime);
    spawnParticles(state, kart.x, kart.y, 16, { color: '#ffb020', speed: 170, life: 0.55, size: 5 });
    if (kart.def.player) { audio.boost(); addFloater(state, kart.x, kart.y - 44, 'BOOST!', '#ffb020'); }
  } else if (item === 'star') {
    kart.star = KART.starTime;
    kart.boost = Math.max(kart.boost, 0.6);
    spawnParticles(state, kart.x, kart.y, 30, { color: '#ffd23f', speed: 220, life: 0.8, size: 5.5 });
    if (kart.def.player) { audio.star(); addFloater(state, kart.x, kart.y - 44, 'STAR POWER!', '#ffd23f'); }
  } else if (item === 'banana') {
    state.bananas.push({
      x: kart.x - cos * 38, y: kart.y - sin * 38,
      angle: kart.angle, owner: kart, arm: 0.9,
    });
    if (kart.def.player) audio.bananaDrop();
  } else if (item === 'shell') {
    state.shells.push({
      x: kart.x + cos * 36, y: kart.y + sin * 36,
      angle: kart.angle,
      vx: cos * ITEMS.shellSpeed, vy: sin * ITEMS.shellSpeed,
      owner: kart, life: ITEMS.shellLife, trackIdx: kart.trackIdx,
    });
    if (kart.def.player) audio.shellFire();
  }
}

function spinKart(kart, cause) {
  if (kart.star > 0 || kart.spin > 0) return false;
  kart.spin = KART.spinTime;
  kart.spinDir = state.rng() < 0.5 ? -1 : 1;
  kart.boost = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  spawnParticles(state, kart.x, kart.y, 20, { color: '#ffd23f', speed: 190, life: 0.7, size: 5 });
  if (kart.def.player) {
    audio.spinOut();
    state.shake = 9;
    addFloater(state, kart.x, kart.y - 48, cause, '#ff5147');
    announce(`You spun out: ${cause}`);
  } else if (Math.hypot(kart.x - state.player.x, kart.y - state.player.y) < 520) {
    addFloater(state, kart.x, kart.y - 48, cause, '#ffd23f');
  }
  return true;
}

function stepItems(dt) {
  for (const box of state.track.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of state.karts) {
      if (kart.item || kart.itemRoll > 0 || kart.finished) continue;
      const dx = kart.x - box.x;
      const dy = kart.y - box.y;
      if (dx * dx + dy * dy < ITEMS.pickupRadius * ITEMS.pickupRadius) {
        box.active = false;
        box.respawn = ITEMS.boxRespawn;
        kart.itemRoll = 0.9;
        kart.pendingItem = rollItem(kart);
        spawnParticles(state, box.x, box.y, 14, { color: '#8fe8ff', speed: 150, life: 0.55, size: 4.5 });
        if (kart.def.player) audio.pickup();
        break;
      }
    }
  }
  for (const kart of state.karts) {
    if (kart.itemRoll > 0) {
      kart.itemRoll -= dt;
      if (kart.def.player && Math.floor(kart.itemRoll * 12) !== Math.floor((kart.itemRoll + dt) * 12)) {
        audio.rouletteTick();
      }
      if (kart.itemRoll <= 0) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
        kart.aiItemTimer = 1.2 + state.rng() * 2.4;
        if (kart.def.player) {
          audio.pickup();
          announce(`Item: ${kart.item}`);
        }
      }
    }
  }
  // Bananas.
  for (const banana of state.bananas) {
    if (banana.arm > 0) banana.arm -= dt;
    for (const kart of state.karts) {
      if (kart === banana.owner && banana.arm > 0) continue;
      if (kart.spin > 0 || kart.finished) continue;
      const dx = kart.x - banana.x;
      const dy = kart.y - banana.y;
      if (dx * dx + dy * dy < 30 * 30) {
        if (kart.star > 0) {
          banana.dead = true;
          spawnParticles(state, banana.x, banana.y, 10, { color: '#f2c41c', speed: 140, life: 0.5, size: 4 });
        } else if (spinKart(kart, 'BANANA!')) {
          banana.dead = true;
        }
        break;
      }
    }
  }
  state.bananas = state.bananas.filter((b) => !b.dead);
  // Shells home on the next kart ahead of their owner, else follow the road.
  for (const shell of state.shells) {
    shell.life -= dt;
    let target = null;
    let bestGap = Infinity;
    for (const kart of state.karts) {
      if (kart === shell.owner || kart.finished) continue;
      const gap = kart.progress - shell.owner.progress;
      if (gap > -40 && gap < bestGap) {
        bestGap = gap;
        target = kart;
      }
    }
    let desired;
    if (target && bestGap < 900) {
      desired = Math.atan2(target.y - shell.y, target.x - shell.x);
    } else {
      const near = nearestOnTrack(state.track, shell.x, shell.y, shell.trackIdx);
      shell.trackIdx = near.idx;
      const ahead = pointAt(state.track, near.s + 190, 0);
      desired = Math.atan2(ahead.y - shell.y, ahead.x - shell.x);
    }
    const turn = clamp(wrapAngle(desired - shell.angle), -2.6 * dt, 2.6 * dt);
    shell.angle += turn;
    shell.vx = Math.cos(shell.angle) * ITEMS.shellSpeed;
    shell.vy = Math.sin(shell.angle) * ITEMS.shellSpeed;
    shell.x += shell.vx * dt;
    shell.y += shell.vy * dt;
    spawnParticles(state, shell.x, shell.y, 1, { color: '#a8e063', speed: 30, life: 0.35, size: 3.5 });
    for (const kart of state.karts) {
      if (kart === shell.owner && shell.life > ITEMS.shellLife - 0.35) continue;
      if (kart.finished) continue;
      const dx = kart.x - shell.x;
      const dy = kart.y - shell.y;
      if (dx * dx + dy * dy < 31 * 31) {
        if (kart.star > 0) {
          spawnParticles(state, shell.x, shell.y, 16, { color: '#a8e063', speed: 190, life: 0.6, size: 5 });
          if (kart.def.player) addFloater(state, kart.x, kart.y - 48, 'SHELL BLOCKED!', '#7be495');
        } else {
          spinKart(kart, 'SHELL HIT!');
        }
        shell.life = 0;
        break;
      }
    }
  }
  state.shells = state.shells.filter((s) => s.life > 0);
}

function stepCollisions() {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = KART.radius * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.72;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if ((a.def.player || b.def.player) && rel < -70) {
          audio.bump();
          state.shake = Math.max(state.shake, 4);
        }
        spawnParticles(state, (a.x + b.x) / 2, (a.y + b.y) / 2, 5, {
          color: '#ffe9a8', speed: 110, life: 0.35, size: 3.5,
        });
      }
      // Star contact spins the other kart.
      if (a.star > 0 && b.star <= 0) spinKart(b, 'STAR HIT!');
      if (b.star > 0 && a.star <= 0) spinKart(a, 'STAR HIT!');
    }
  }
}

// ---- race flow -----------------------------------------------------------

function finishRace() {
  const L = state.track.length;
  const rows = state.karts.map((kart) => {
    if (kart.finished) return { kart, time: kart.finishTime };
    const remaining = Math.max(0, RACE.laps * L - kart.progress);
    const pace = Math.max(210, Math.hypot(kart.vx, kart.vy));
    return { kart, time: state.raceTime + remaining / pace };
  });
  rows.sort((a, b) => a.time - b.time);
  rows.forEach((row, i) => {
    row.place = i + 1;
    row.kart.position = i + 1;
  });
  state.results = rows;
  state.phase = 'finished';
  const playerRow = rows.find((r) => r.kart.def.player);
  audio.fanfare(playerRow.place === 1);
  announce(`Finished ${ordinal(playerRow.place)} of 8`);
  const colors = ['#ffd23f', '#ff8fd0', '#7bd0ff', '#a8e063', '#ff7a1a'];
  for (let i = 0; i < 90; i++) {
    spawnParticles(state, state.player.x, state.player.y - 30, 1, {
      color: colors[i % colors.length], speed: 300, life: 1.5, size: 5, gravity: 260,
    });
  }
}

function handleEvents(events) {
  const confirm = events.includes('confirm');
  if (events.includes('mute')) {
    state.muted = !state.muted;
    audio.ensure();
    audio.setMuted(state.muted);
    showBanner(state, state.muted ? 'SOUND OFF' : 'SOUND ON', '', 1.1);
  }
  if (state.phase === 'title' && (confirm || events.includes('item'))) {
    audio.ensure();
    startCountdown(state);
    announce('Countdown started');
    return;
  }
  if (state.phase === 'finished' && confirm && state.phaseTime > 0.8) {
    audio.ensure();
    startCountdown(state);
    return;
  }
  if (events.includes('restart') && state.phase !== 'title') {
    audio.ensure();
    startCountdown(state);
    return;
  }
  if (events.includes('pause') && (state.phase === 'racing' || state.phase === 'countdown')) {
    state.paused = !state.paused;
  }
  if (events.includes('item') && state.phase === 'racing' && !state.paused) {
    audio.ensure();
    useItem(state.player);
  }
}

function simulate(dt) {
  const events = input.drainEvents();
  if (input.anyInput) audio.ensure();
  handleEvents(events);
  if (state.paused) return;
  state.phaseTime += dt;
  const playerCtrl = input.poll(dt);

  if (state.phase === 'title') {
    const t = performance.now() / 1000;
    state.camera.x = state.player.x + 90 + Math.sin(t * 0.24) * 130;
    state.camera.y = state.player.y - 40 + Math.cos(t * 0.19) * 46;
    updateEffects(state, dt);
    return;
  }

  if (state.phase === 'countdown') {
    const stage = state.phaseTime < 0.6 ? 0
      : state.phaseTime < 1.6 ? 1
        : state.phaseTime < 2.6 ? 2 : 3;
    if (stage !== state.countdownShown) {
      state.countdownShown = stage;
      if (stage > 0) audio.countdownBeep(false);
      announce(stage === 0 ? 'Ready' : String(4 - stage));
    }
    for (const kart of state.karts) {
      kart.steerVis += ((kart.def.player ? playerCtrl.steer : 0) - kart.steerVis) * dt * 8;
      if (state.rng() < 0.3) exhaust(kart, { gas: 1 }, 0);
    }
    followCamera(dt, true);
    updateEffects(state, dt);
    if (state.phaseTime >= RACE.countdown) {
      state.phase = 'racing';
      state.phaseTime = 0;
      state.raceTime = 0;
      showBanner(state, 'GO!', '', 1.1);
      audio.countdownBeep(true);
      announce('Go! Lap 1 of 3');
      for (const kart of state.karts) {
        kart.lastS = nearestOnTrack(state.track, kart.x, kart.y, kart.trackIdx).s;
      }
    }
    return;
  }

  // racing / finished (player kart goes on autopilot after the flag)
  state.raceTime += dt;
  for (const kart of state.karts) {
    let ctrl;
    if (kart.def.player && state.phase === 'racing') {
      ctrl = playerCtrl;
    } else {
      ctrl = aiControl(state, kart, dt);
      if (ctrl.item) useItem(kart);
    }
    kart.input = ctrl;
    stepKart(kart, ctrl, dt);
  }
  stepItems(dt);
  stepCollisions();
  updatePositions(state);
  followCamera(dt, false);
  updateEffects(state, dt);

  const p = state.player;
  const speedRatio = clamp(Math.hypot(p.vx, p.vy) / KART.topSpeed, 0, 1.2);
  audio.engine(speedRatio, playerCtrl.gas, p.drifting, state.phase === 'racing');
}

function followCamera(dt, snap) {
  const p = state.player;
  const lookX = p.x + p.vx * 0.34;
  const lookY = p.y + p.vy * 0.34;
  if (snap) {
    state.camera.x += (lookX - state.camera.x) * Math.min(1, dt * 3);
    state.camera.y += (lookY - state.camera.y) * Math.min(1, dt * 3);
    return;
  }
  const k = 1 - Math.exp(-5.2 * dt);
  state.camera.x += (lookX - state.camera.x) * k;
  state.camera.y += (lookY - state.camera.y) * k;
}

// ---- loop ----------------------------------------------------------------

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (state.shotMode) {
    draw(state, ctx, viewW, viewH, 12.34);
    return;
  }
  accumulator += dt;
  while (accumulator >= STEP) {
    simulate(STEP);
    accumulator -= STEP;
  }
  draw(state, ctx, viewW, viewH, now);
}
requestAnimationFrame(frame);

// Debug/testing hook: lets automated checks drive the real game state.
window.__kart = {
  state,
  start: () => startCountdown(state),
  useItem: () => useItem(state.player),
  giveItem: (item) => { state.player.item = item; },
  warpToLap: (lap) => {
    const L = state.track.length;
    const target = (lap - 1) * L + 120;
    const p = pointAt(state.track, target, 0);
    const kart = state.player;
    kart.x = p.x;
    kart.y = p.y;
    kart.angle = p.angle;
    kart.trackIdx = p.idx;
    kart.progress = target;
    kart.lastS = nearestOnTrack(state.track, kart.x, kart.y, kart.trackIdx).s;
    kart.lap = lap;
    kart.vx = Math.cos(p.angle) * 320;
    kart.vy = Math.sin(p.angle) * 320;
  },
  snapshot: () => ({
    phase: state.phase,
    raceTime: state.raceTime,
    player: {
      lap: state.player.lap,
      position: state.player.position,
      progress: state.player.progress,
      item: state.player.item,
      speed: Math.hypot(state.player.vx, state.player.vy),
      finished: state.player.finished,
    },
    results: state.results
      ? state.results.map((r) => ({ name: r.kart.def.name, place: r.place, time: r.time }))
      : null,
  }),
};
