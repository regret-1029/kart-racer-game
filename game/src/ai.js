// AI rivals: each follows a look-ahead point on the centreline with its own
// lateral line, brakes for curvature it can see coming, drifts the fast
// corners, grabs item boxes that lie near its line and uses items with a
// human-ish delay. Mild rubber-banding keeps the pack honest without ever
// teleporting anyone.

import { KART, clamp, wrapAngle } from './config.js';
import { pointAt } from './track.js';

export function aiControl(state, kart, dt) {
  // Defaults cover the player kart, which this also drives on autopilot
  // after the finish flag.
  const def = { pace: 0.985, skill: 0.88, aggression: 0.6, ...kart.def };
  const speed = Math.hypot(kart.vx, kart.vy);
  kart.aiWobble += dt * (0.35 + def.skill * 0.3);

  // Racing line: drift toward the inside of the coming corner, plus a slow
  // personal wobble so the seven lines never look cloned.
  const aheadCurve = pointAt(state.track, kart.progress + 260).curve;
  const lineTarget = clamp(-aheadCurve * 95, -56, 56)
    + Math.sin(kart.aiWobble) * 20 * (1.15 - def.skill);
  kart.aiOffset += clamp(lineTarget - kart.aiOffset, -46 * dt, 46 * dt);

  // Detour for a nearby item box when empty-handed.
  let targetLateral = kart.aiOffset;
  let lookAhead = 130 + speed * 0.42;
  if (!kart.item && kart.itemRoll <= 0) {
    for (const box of state.track.boxes) {
      if (!box.active) continue;
      const dx = box.x - kart.x;
      const dy = box.y - kart.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 330 * 330) {
        const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
        if (ahead > 30) {
          targetLateral = box.lateral;
          lookAhead = Math.max(90, Math.sqrt(d2) * 0.8);
          break;
        }
      }
    }
  }

  // Dodge a banana sitting right on the line.
  for (const banana of state.bananas) {
    const dx = banana.x - kart.x;
    const dy = banana.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 24 && ahead < 150 && Math.abs(side) < 34 && def.skill > 0.72) {
      targetLateral = clamp(targetLateral + (side > 0 ? -58 : 58), -64, 64);
    }
  }

  const target = pointAt(state.track, kart.progress + lookAhead, targetLateral);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const err = wrapAngle(desired - kart.angle);
  const steer = clamp(err * 2.1, -1, 1);

  // Corner speed from curvature ahead, scaled by pace and a gentle
  // rubber-band toward the player (never more than +-6%).
  const gap = state.player.progress - kart.progress;
  const band = clamp(1 + gap * 0.000028, 0.94, 1.06);
  const corner = Math.abs(aheadCurve);
  const cornerSpeed = KART.topSpeed * clamp(1.08 - corner * 0.52, 0.42, 1.05);
  const targetSpeed = Math.min(KART.topSpeed * def.pace * band, cornerSpeed * (0.9 + def.skill * 0.16));
  const forward = kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
  // Launch reaction time: nobody leaves before the player can.
  const launched = state.phase !== 'racing' || state.raceTime > 0.1 + kart.slot * 0.045;
  const gas = launched && forward < targetSpeed ? 1 : 0;
  const brake = forward > targetSpeed + 46 && corner > 0.5 ? 1 : 0;

  // Drift the sweeping corners when skilled enough; release for the turbo
  // as the kart straightens.
  let drift = false;
  if (kart.drifting) {
    drift = Math.abs(err) > 0.16 && kart.driftCharge < 2.1;
  } else if (Math.abs(err) > 0.42 && speed > 235 && def.skill > 0.78 && corner > 0.45) {
    drift = true;
  }

  // Item use: shells when someone is ahead in range, bananas on straights
  // with a chaser close, boosts/stars as soon as the road opens.
  kart.aiItemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.aiItemTimer <= 0 && kart.spin <= 0) {
    if (kart.item === 'shell') {
      useItem = state.karts.some((other) => other !== kart
        && other.progress > kart.progress
        && other.progress - kart.progress < 620);
    } else if (kart.item === 'banana') {
      useItem = state.karts.some((other) => other !== kart
        && kart.progress - other.progress > 0
        && kart.progress - other.progress < 300);
    } else if (kart.item === 'mushroom') {
      useItem = corner < 0.55;
    } else if (kart.item === 'star') {
      useItem = true;
    }
    if (useItem && state.rng() > def.aggression) {
      useItem = false;
      kart.aiItemTimer = 0.8 + state.rng() * 1.6;
    }
  }

  // Stuck recovery: if barely moving while trying, reverse out briefly.
  if (speed < 26 && state.phase === 'racing' && kart.spin <= 0) {
    kart.aiStuck += dt;
  } else {
    kart.aiStuck = 0;
  }
  if (kart.aiStuck > 1.1) {
    return { gas: 0, brake: 1, steer: -steer, drift: false, item: false };
  }

  return { gas, brake, steer, drift, item: useItem };
}
