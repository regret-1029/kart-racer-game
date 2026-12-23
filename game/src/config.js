// Sunset Shores Kart GP — tuning constants and the starting grid roster.
// Everything gameplay-shaped lives here so the race can be balanced in one
// place: kart physics, item strength, AI pace and the camera.

export const TAU = Math.PI * 2;

export const RACE = {
  laps: 3,
  countdown: 3.6,
  gridRows: 4,
  gridCols: 2,
};

export const TRACK = {
  halfWidth: 92,
  kerbWidth: 16,
  samples: 720,
};

export const KART = {
  radius: 17,
  length: 40,
  width: 26,
  accel: 340,
  brakeAccel: 460,
  reverseMax: 130,
  topSpeed: 372,
  boostTopSpeed: 512,
  starTopSpeed: 448,
  grassTopSpeed: 168,
  drag: 0.55,
  grassDrag: 2.1,
  grip: 7.5,
  driftGrip: 2.1,
  steerRate: 2.55,
  driftSteerRate: 3.35,
  driftChargeBlue: 0.85,
  driftChargeOrange: 1.9,
  miniTurboTime: 0.75,
  superTurboTime: 1.35,
  spinTime: 1.15,
  starTime: 7.5,
  mushroomTime: 1.15,
};

export const ITEMS = {
  boxRespawn: 4.5,
  shellSpeed: 560,
  shellLife: 7,
  shellRadius: 13,
  bananaRadius: 13,
  pickupRadius: 30,
};

// Item roulette weights by race position (1st..8th): leaders mostly draw
// defensive bananas, tail-enders draw the race-changing star.
export const ITEM_TABLE = [
  { mushroom: 22, banana: 62, shell: 14, star: 2 },
  { mushroom: 30, banana: 44, shell: 22, star: 4 },
  { mushroom: 38, banana: 28, shell: 28, star: 6 },
  { mushroom: 42, banana: 18, shell: 30, star: 10 },
  { mushroom: 40, banana: 12, shell: 32, star: 16 },
  { mushroom: 36, banana: 8, shell: 32, star: 24 },
  { mushroom: 30, banana: 5, shell: 30, star: 35 },
  { mushroom: 24, banana: 3, shell: 28, star: 45 },
];

export const ITEM_INFO = {
  mushroom: { label: 'Mushroom Boost', icon: '\u{1F344}', color: '#e33f36' },
  banana: { label: 'Banana Peel', icon: '\u{1F34C}', color: '#f2c41c' },
  shell: { label: 'Homing Shell', icon: '\u{1F41A}', color: '#37b24d' },
  star: { label: 'Star Power', icon: '\u2B50', color: '#ffb020' },
};

// The eight racers. Index 0 is the player; the rest are AI rivals whose
// pace/skill/aggression shape how they drive and how often they use items.
export const RACERS = [
  { name: 'YOU', color: '#ffcf3f', trim: '#20242c', skin: '#f2c094', hair: '#5b3a1e', player: true },
  { name: 'MIRA', color: '#e33f36', trim: '#ffffff', skin: '#8a5a3b', hair: '#1c1c22', pace: 0.995, skill: 0.92, aggression: 0.75 },
  { name: 'BORIS', color: '#2f6fd0', trim: '#ffd23f', skin: '#f2c094', hair: '#d8d8d8', pace: 0.975, skill: 0.85, aggression: 0.55 },
  { name: 'PIP', color: '#37b24d', trim: '#ffffff', skin: '#c98a5a', hair: '#274e13', pace: 0.985, skill: 0.8, aggression: 0.65 },
  { name: 'SABLE', color: '#7b4fd0', trim: '#ff8fd0', skin: '#6b4429', hair: '#101014', pace: 0.965, skill: 0.88, aggression: 0.8 },
  { name: 'OTTO', color: '#ff7a1a', trim: '#20242c', skin: '#f7d7b0', hair: '#b3541e', pace: 0.955, skill: 0.74, aggression: 0.45 },
  { name: 'YUNA', color: '#19b8c9', trim: '#ffffff', skin: '#f2c094', hair: '#20304a', pace: 0.99, skill: 0.9, aggression: 0.6 },
  { name: 'GUS', color: '#c9407e', trim: '#ffe9a8', skin: '#a06a42', hair: '#3a2a1a', pace: 0.945, skill: 0.7, aggression: 0.5 },
];

export const CAMERA = {
  zoom: 1.02,
  lookAhead: 0.32,
  follow: 5.2,
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const ss = s.toFixed(3).padStart(6, '0');
  return `${m}:${ss}`;
}

export function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}

// Deterministic RNG so staged screenshots and AI wobble are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
