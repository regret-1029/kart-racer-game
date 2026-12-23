// Rendering: the whole scene is canvas 2D vector art drawn fresh each frame
// — sunset grass, sea and sand, the asphalt ribbon with red-white kerbs,
// scenery, karts with drivers, items, particles and the full HUD.

import { ITEM_INFO, RACE, TRACK, clamp, formatClock, formatTime, ordinal } from './config.js';
import { pointAt } from './track.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,16,28,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(14,24,40,0.78)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, fill, align = 'center') {
  ctx.font = `900 ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(16,24,40,0.85)';
  ctx.lineWidth = Math.max(4, size / 7);
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}

export function draw(state, ctx, w, h, now) {
  const cam = state.camera;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  ctx.save();
  ctx.fillStyle = '#69a84f';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawGround(state, ctx, w, h, now);
  drawTrack(state, ctx);
  drawSkids(state, ctx);
  drawDecorUnder(state, ctx, now);
  drawItemBoxes(state, ctx, now);
  drawBananas(state, ctx, now);
  drawShells(state, ctx, now);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(state, ctx, kart, now);
  drawParticles(state, ctx);
  drawFloaters(state, ctx);
  ctx.restore();
  drawHud(state, ctx, w, h, now);
}

function viewBounds(state, w, h) {
  const cam = state.camera;
  const vw = w / cam.zoom / 2 + 80;
  const vh = h / cam.zoom / 2 + 80;
  return { x0: cam.x - vw, x1: cam.x + vw, y0: cam.y - vh, y1: cam.y + vh };
}

function drawGround(state, ctx, w, h, now) {
  const b = viewBounds(state, w, h);
  const grad = ctx.createLinearGradient(b.x0, b.y0, b.x0, b.y1);
  grad.addColorStop(0, '#7cb75a');
  grad.addColorStop(1, '#5d9c46');
  ctx.fillStyle = grad;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  // Mown stripes in world space.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  const stripe = 180;
  for (let x = Math.floor(b.x0 / stripe) * stripe; x < b.x1; x += stripe * 2) {
    ctx.fillRect(x, b.y0, stripe, b.y1 - b.y0);
  }
  // Sea to the east with a sandy shore and animated foam line.
  const seaX = 1330;
  if (b.x1 > seaX - 160) {
    ctx.fillStyle = '#e8d29a';
    ctx.fillRect(seaX - 130, b.y0, 150, b.y1 - b.y0);
    const sea = ctx.createLinearGradient(seaX, 0, seaX + 700, 0);
    sea.addColorStop(0, '#2fa8c9');
    sea.addColorStop(1, '#1668a8');
    ctx.fillStyle = sea;
    ctx.fillRect(seaX, b.y0, b.x1 - seaX, b.y1 - b.y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let y = b.y0; y <= b.y1; y += 26) {
      const x = seaX + Math.sin(y * 0.02 + now * 1.7) * 12;
      if (y === b.y0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const y = b.y0 + ((i * 173 + now * 26) % Math.max(1, b.y1 - b.y0));
      ctx.beginPath();
      ctx.moveTo(seaX + 90 + (i % 3) * 120, y);
      ctx.lineTo(seaX + 190 + (i % 3) * 120, y);
      ctx.stroke();
    }
  }
  // Infield lake.
  ctx.save();
  ctx.fillStyle = '#3d9db8';
  ctx.beginPath();
  ctx.ellipse(-120, -120, 300, 190, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8d29a';
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(-120, -120, 90 + i * 52, 52 + i * 34, 0.4, now * 0.14 + i, now * 0.14 + i + 1.7);
    ctx.stroke();
  }
  ctx.restore();
  // Warm sunset wash from the west.
  const sun = ctx.createRadialGradient(b.x0, b.y0, 60, b.x0, b.y0, Math.max(w, h));
  sun.addColorStop(0, 'rgba(255,176,72,0.20)');
  sun.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

function trackPath(ctx, track) {
  ctx.beginPath();
  const pts = track.pts;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 2; i < track.count; i += 2) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawTrack(state, ctx) {
  const track = state.track;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Shoulder dirt, then kerbs (white base, red dashes), then asphalt.
  trackPath(ctx, track);
  ctx.strokeStyle = '#c9b183';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth + 13) * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#f4f1e8';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth) * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#d63a30';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth) * 2;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  trackPath(ctx, track);
  const asphalt = ctx.createLinearGradient(-1200, -1000, 1200, 900);
  asphalt.addColorStop(0, '#454b59');
  asphalt.addColorStop(0.5, '#3a3f4c');
  asphalt.addColorStop(1, '#434956');
  ctx.strokeStyle = asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= track.count; i += 3) {
      const p = track.pts[i % track.count];
      const x = p.x + p.nx * side * (TRACK.halfWidth - 7);
      const y = p.y + p.ny * side * (TRACK.halfWidth - 7);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Centre dashes.
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,224,130,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(state, ctx);
  drawGridSlots(state, ctx);
}

function drawStartLine(state, ctx) {
  const track = state.track;
  const p = track.pts[0];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8;
  const rows = 3;
  const cw = (TRACK.halfWidth * 2) / cols;
  const ch = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14161c' : '#ffffff';
      ctx.fillRect(-ch * rows / 2 + r * ch, -TRACK.halfWidth + c * cw, ch, cw);
    }
  }
  ctx.restore();
  // Start gantry: two posts and a banner across the track.
  const a = pointAt(track, 6, -(TRACK.halfWidth + 26));
  const b = pointAt(track, 6, TRACK.halfWidth + 26);
  ctx.save();
  ctx.strokeStyle = '#26303f';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  for (const post of [a, b]) {
    ctx.fillStyle = '#26303f';
    ctx.beginPath();
    ctx.arc(post.x, post.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.arc(post.x, post.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  ctx.rotate(p.angle + Math.PI / 2);
  rr(ctx, -118, -21, 236, 42, 9);
  ctx.fillStyle = '#14243c';
  ctx.fill();
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, 'SUNSET SHORES GP', 0, 1, 21, '#ffd23f', 'center', 900);
  ctx.restore();
}

function drawGridSlots(state, ctx) {
  if (state.phase !== 'title' && state.phase !== 'countdown') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const p = pointAt(state.track, -64 - row * 74, col === 0 ? -40 : 40);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-26, -19, 52, 38);
    ctx.restore();
  }
  ctx.restore();
}

function drawSkids(state, ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of state.skids) {
    ctx.strokeStyle = `rgba(18,18,22,${clamp(s.life / 6, 0, 0.5)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDecorUnder(state, ctx, now) {
  const decor = state.track.decor;
  // Grandstand south of the start straight.
  const gs = decor.grandstand;
  ctx.save();
  ctx.translate(gs.x, gs.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  rr(ctx, -186, -34, 384, 108, 12);
  ctx.fill();
  rr(ctx, -196, -48, 384, 108, 12);
  ctx.fillStyle = '#8a4a3a';
  ctx.fill();
  for (let row = 0; row < 4; row++) {
    rr(ctx, -184, -38 + row * 24, 360, 18, 5);
    ctx.fillStyle = ['#d63a30', '#e8e2d4', '#2f6fd0', '#e8e2d4'][row];
    ctx.fill();
  }
  ctx.restore();
  for (const c of decor.crowd) {
    const bob = Math.abs(Math.sin(now * 5 + c.phase)) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 5, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y - bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of decor.flags) {
    const wave = Math.sin(now * 6 + f.phase) * 4;
    ctx.strokeStyle = '#e8e2d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y + 16);
    ctx.lineTo(f.x, f.y - 30);
    ctx.stroke();
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 30);
    ctx.lineTo(f.x + 26, f.y - 23 + wave);
    ctx.lineTo(f.x, f.y - 15);
    ctx.closePath();
    ctx.fill();
  }
  for (const t of decor.tyres) {
    for (let i = 0; i < t.stack; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e8' : '#d63a30';
      ctx.beginPath();
      ctx.arc(t.x, t.y - i * 5, 13 - i * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22252c';
      ctx.beginPath();
      ctx.arc(t.x, t.y - i * 5, 6 - i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const u of decor.umbrellas) {
    ctx.save();
    ctx.translate(u.x, u.y);
    ctx.rotate(u.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(7, 8, 27, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : u.color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 27, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  drawLighthouse(ctx, decor.lighthouse, now);
  for (const tree of decor.trees) drawTree(ctx, tree, now);
}

function drawLighthouse(ctx, lh, now) {
  ctx.save();
  ctx.translate(lh.x, lh.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(16, 42, 52, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#d63a30';
    const wTop = 30 - i * 2.4;
    const wBot = 33 - i * 2.4;
    const y = 42 - i * 26;
    ctx.beginPath();
    ctx.moveTo(-wBot, y);
    ctx.lineTo(wBot, y);
    ctx.lineTo(wTop, y - 26);
    ctx.lineTo(-wTop, y - 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#26303f';
  rr(ctx, -20, -108, 40, 24, 5);
  ctx.fill();
  const glow = 0.65 + Math.sin(now * 2.4) * 0.35;
  ctx.fillStyle = `rgba(255,224,130,${glow})`;
  ctx.beginPath();
  ctx.arc(0, -96, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,224,130,0.14)';
  ctx.beginPath();
  ctx.moveTo(0, -96);
  const beam = now * 0.55;
  ctx.arc(0, -96, 330, beam - 0.16, beam + 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTree(ctx, tree, now) {
  ctx.save();
  ctx.translate(tree.x, tree.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(tree.r * 0.42, tree.r * 0.34, tree.r, tree.r * 0.5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  if (tree.palm) {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.quadraticCurveTo(6, -tree.r * 0.5, 12, -tree.r * 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#3f8f3a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.sin(now * 1.3 + tree.x) * 0.04;
      ctx.beginPath();
      ctx.moveTo(12, -tree.r * 0.85);
      ctx.quadraticCurveTo(
        12 + Math.cos(a) * tree.r * 0.8,
        -tree.r * 0.85 + Math.sin(a) * tree.r * 0.5 - 8,
        12 + Math.cos(a) * tree.r * 1.25,
        -tree.r * 0.85 + Math.sin(a) * tree.r * 0.8 + 10,
      );
      ctx.stroke();
    }
  } else {
    const greens = ['#3f8f3a', '#4da34a', '#357a33', '#5cb85c'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + tree.hue * 3;
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * tree.r * 0.42, Math.sin(a) * tree.r * 0.36 - 4, tree.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6fbf5e';
    ctx.beginPath();
    ctx.arc(-tree.r * 0.2, -tree.r * 0.35, tree.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawItemBoxes(state, ctx, now) {
  for (const box of state.track.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(now * 3.2 + box.phase) * 4;
    const pulse = 1 + Math.sin(now * 4.4 + box.phase) * 0.07;
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 17, 19, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, bob - 6);
    ctx.scale(pulse, pulse);
    ctx.rotate(Math.sin(now * 2.1 + box.phase) * 0.14);
    const grad = ctx.createLinearGradient(-18, -18, 18, 18);
    grad.addColorStop(0, '#8fe8ff');
    grad.addColorStop(0.55, '#37b8e8');
    grad.addColorStop(1, '#2f6fd0');
    rr(ctx, -18, -18, 36, 36, 8);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    rr(ctx, -11, -11, 22, 22, 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '?', 0, 1, 25, '#ffffff', 'center', 900);
    ctx.restore();
  }
}

function drawBananas(state, ctx, now) {
  for (const b of state.bananas) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle + Math.sin(now * 2 + b.x) * 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2c41c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const spread of [-0.75, 0, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.quadraticCurveTo(Math.sin(spread) * 13, 2, Math.sin(spread) * 17, 11);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5a1e';
    ctx.beginPath();
    ctx.arc(0, -5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawShells(state, ctx, now) {
  for (const s of state.shells) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 8, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(-4, -5, 3, 0, 0, 16);
    grad.addColorStop(0, '#a8e063');
    grad.addColorStop(1, '#2e8f47');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,70,35,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.moveTo(0, -13);
    ctx.lineTo(0, 13);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.5 + Math.sin(now * 16) * 0.4})`;
    ctx.beginPath();
    ctx.arc(-15, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawKart(state, ctx, kart, now) {
  const def = kart.def;
  const speed = Math.hypot(kart.vx, kart.vy);
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(10,14,22,0.34)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 27, 15, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle);
  // Boost flames.
  if (kart.boost > 0 || kart.star > 0) {
    const flame = 26 + Math.sin(now * 42 + kart.slot) * 9 + speed * 0.05;
    const grad = ctx.createLinearGradient(-20, 0, -20 - flame, 0);
    grad.addColorStop(0, 'rgba(255,240,170,0.95)');
    grad.addColorStop(0.45, kart.star > 0 ? 'rgba(255,140,220,0.85)' : 'rgba(255,150,40,0.85)');
    grad.addColorStop(1, 'rgba(255,70,30,0)');
    ctx.fillStyle = grad;
    for (const side of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(-19, side - 5);
      ctx.lineTo(-20 - flame, side);
      ctx.lineTo(-19, side + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    rr(ctx, -8, -5, 16, 10, 4);
    ctx.fillStyle = '#171a20';
    ctx.fill();
    rr(ctx, -3.5, -3.5, 7, 7, 2);
    ctx.fillStyle = '#c8ccd4';
    ctx.fill();
    ctx.restore();
  };
  wheel(14, -15, kart.steerVis * 0.5);
  wheel(14, 15, kart.steerVis * 0.5);
  wheel(-14, -16, 0);
  wheel(-14, 16, 0);
  // Body: nose, side pods, seat cowl, spoiler.
  const bodyGrad = ctx.createLinearGradient(0, -16, 0, 16);
  const starHue = Math.floor(now * 540 + kart.slot * 60) % 360;
  const main = kart.star > 0 ? `hsl(${starHue} 90% 58%)` : def.color;
  bodyGrad.addColorStop(0, main);
  bodyGrad.addColorStop(1, shade(main, -34));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.quadraticCurveTo(24, -11, 12, -13);
  ctx.lineTo(-12, -14);
  ctx.quadraticCurveTo(-22, -13, -22, -6);
  ctx.lineTo(-22, 6);
  ctx.quadraticCurveTo(-22, 13, -12, 14);
  ctx.lineTo(12, 13);
  ctx.quadraticCurveTo(24, 11, 26, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,16,26,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose stripe and number roundel.
  ctx.fillStyle = def.trim;
  ctx.beginPath();
  ctx.moveTo(25, 0);
  ctx.quadraticCurveTo(18, -6, 8, -6);
  ctx.lineTo(8, 6);
  ctx.quadraticCurveTo(18, 6, 25, 0);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(2, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, String(kart.slot + 1), 2, 0.5, 12, '#20242c', 'center', 900);
  // Side pods.
  ctx.fillStyle = shade(main, -18);
  rr(ctx, -12, -17, 20, 6, 3);
  ctx.fill();
  rr(ctx, -12, 11, 20, 6, 3);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = def.trim;
  rr(ctx, -26, -17, 7, 34, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,16,26,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Driver: suit, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = shade(main, -8);
  ctx.beginPath();
  ctx.ellipse(-7, 0, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = def.skin;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(6, -6);
  ctx.moveTo(-4, 8);
  ctx.lineTo(6, 6);
  ctx.stroke();
  ctx.strokeStyle = '#20242c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(8, 0, 4, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  const helm = ctx.createRadialGradient(-10, -4, 2, -8, 0, 12);
  helm.addColorStop(0, '#ffffff');
  helm.addColorStop(0.35, main);
  helm.addColorStop(1, shade(main, -30));
  ctx.fillStyle = helm;
  ctx.beginPath();
  ctx.arc(-8, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,16,26,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = def.trim;
  ctx.beginPath();
  ctx.ellipse(-3.5, 0, 4.5, 7.5, 0, -1.2, 1.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,28,44,0.85)';
  ctx.beginPath();
  ctx.ellipse(-1.5, 0, 3, 6, 0, -1.1, 1.1);
  ctx.fill();
  ctx.restore();
  // Name plate for rivals near the player, position badge for everyone.
  if (!def.player) {
    const d = Math.hypot(kart.x - state.player.x, kart.y - state.player.y);
    if (d < 560 && state.phase === 'racing') {
      ctx.save();
      ctx.translate(kart.x, kart.y - 38);
      const label = `${kart.position} ${def.name}`;
      ctx.font = '800 12px "Trebuchet MS", sans-serif';
      const wdt = ctx.measureText(label).width + 14;
      rr(ctx, -wdt / 2, -11, wdt, 22, 11);
      ctx.fillStyle = 'rgba(14,24,40,0.72)';
      ctx.fill();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(-wdt / 2 + 11, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, label, 5, 0.5, 12, '#ffffff', 'center', 800);
      ctx.restore();
    }
  }
  if (kart.spin > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 30);
    for (let i = 0; i < 3; i++) {
      const a = now * 9 + (i * Math.PI * 2) / 3;
      text(ctx, '\u2B50', Math.cos(a) * 17, Math.sin(a) * 6, 15, '#ffd23f', 'center', 900);
    }
    ctx.restore();
  }
  if (def.player && (state.phase === 'racing' || state.phase === 'countdown')) {
    const bob = Math.sin(now * 5) * 3;
    ctx.save();
    ctx.translate(kart.x, kart.y - 46 + bob);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(16,24,40,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-10, -6);
    ctx.lineTo(10, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function shade(hex, amt) {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawParticles(state, ctx) {
  for (const p of state.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(state, ctx) {
  for (const f of state.floaters) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    outlinedText(ctx, f.text, f.x, f.y, 21, f.color);
  }
  ctx.globalAlpha = 1;
}

// ---- HUD -----------------------------------------------------------------

function drawHud(state, ctx, w, h, now) {
  const p = state.player;
  if (state.phase === 'title') {
    drawTitle(state, ctx, w, h, now);
    return;
  }
  // Position + lap, top-left.
  panel(ctx, 18, 16, 218, 96);
  text(ctx, ordinal(p.position), 38, 52, 52, '#ffd23f', 'left', 900);
  text(ctx, '/ 8', 118, 64, 22, 'rgba(255,255,255,0.75)', 'left', 800);
  text(ctx, `LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 38, 94, 21, '#ffffff', 'left', 900);
  if (p.lap >= RACE.laps && !p.finished) {
    text(ctx, 'FINAL LAP', 128, 94, 15, '#ff8a5c', 'left', 900);
  }
  // Times, top-centre.
  panel(ctx, w / 2 - 128, 16, 256, 76);
  text(ctx, formatClock(state.raceTime), w / 2, 42, 32, '#ffffff', 'center', 900);
  const last = p.lastLap ? `LAST ${formatTime(p.lastLap)}` : 'LAST --:--.---';
  const best = p.bestLap ? `BEST ${formatTime(p.bestLap)}` : '';
  text(ctx, best ? `${last}   ${best}` : last, w / 2, 72, 14, 'rgba(255,255,255,0.8)', 'center', 700);
  // Item slot, top-right.
  panel(ctx, w - 142, 16, 124, 96);
  text(ctx, 'ITEM', w - 80, 34, 13, 'rgba(255,255,255,0.7)', 'center', 800);
  if (p.itemRoll > 0) {
    const icons = ['\u{1F344}', '\u{1F34C}', '\u{1F41A}', '\u2B50'];
    const icon = icons[Math.floor(now * 14) % icons.length];
    text(ctx, icon, w - 80, 72, 42, '#ffffff', 'center', 900);
  } else if (p.item) {
    const info = ITEM_INFO[p.item];
    const pulse = 1 + Math.sin(now * 6) * 0.06;
    ctx.save();
    ctx.translate(w - 80, 68);
    ctx.scale(pulse, pulse);
    text(ctx, info.icon, 0, 0, 44, '#ffffff', 'center', 900);
    ctx.restore();
    text(ctx, 'E / CLICK', w - 80, 100, 12, '#ffd23f', 'center', 800);
  } else {
    text(ctx, '—', w - 80, 70, 34, 'rgba(255,255,255,0.35)', 'center', 900);
    text(ctx, 'HIT A ? BOX', w - 80, 100, 11, 'rgba(255,255,255,0.55)', 'center', 700);
  }
  drawStandings(state, ctx, w, h);
  drawMinimap(state, ctx, w, h, now);
  drawSpeed(state, ctx, w, h);
  if (p.wrongWay && state.phase === 'racing') {
    outlinedText(ctx, 'WRONG WAY!', w / 2, h * 0.24, 44, '#ff5147');
  }
  if (state.banner) drawBanner(state, ctx, w, h);
  if (state.phase === 'countdown') drawCountdown(state, ctx, w, h);
  if (state.paused) drawPaused(ctx, w, h);
  if (state.phase === 'finished') drawResults(state, ctx, w, h, now);
  if (state.phase === 'racing' && state.raceTime < 9) {
    text(ctx, 'Arrows/WASD drive · Shift drift · E item · P pause · M mute',
      w / 2, h - 20, 15, 'rgba(255,255,255,0.85)', 'center', 700);
  }
}

function drawStandings(state, ctx, w, h) {
  const sorted = [...state.karts].sort((a, b) => a.position - b.position);
  const x = 18;
  const y = 126;
  panel(ctx, x, y, 158, 8 * 25 + 16, 12);
  sorted.forEach((kart, i) => {
    const ry = y + 21 + i * 25;
    if (kart.def.player) {
      rr(ctx, x + 6, ry - 11, 146, 22, 6);
      ctx.fillStyle = 'rgba(255,210,63,0.28)';
      ctx.fill();
    }
    text(ctx, String(i + 1), x + 20, ry, 15, kart.def.player ? '#ffd23f' : 'rgba(255,255,255,0.8)', 'center', 900);
    ctx.fillStyle = kart.def.color;
    ctx.beginPath();
    ctx.arc(x + 40, ry, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, kart.def.name, x + 54, ry, 14, '#ffffff', 'left', 800);
    const tag = kart.finished ? 'FIN' : kart.item ? ITEM_INFO[kart.item].icon : '';
    if (tag) text(ctx, tag, x + 146, ry, 13, '#ffd23f', 'right', 800);
  });
}

function drawMinimap(state, ctx, w, h) {
  const mw = 218;
  const mh = 168;
  const x = w - mw - 18;
  const y = h - mh - 18;
  panel(ctx, x, y, mw, mh, 14);
  const b = state.track.bounds;
  const sx = (mw - 28) / (b.maxX - b.minX);
  const sy = (mh - 28) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + mw / 2 - ((b.minX + b.maxX) / 2) * s;
  const oy = y + mh / 2 - ((b.minY + b.maxY) / 2) * s;
  ctx.save();
  ctx.beginPath();
  state.track.pts.forEach((p, i) => {
    const px = ox + p.x * s;
    const py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3a3f4c';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  const start = state.track.pts[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(ox + start.x * s - 4, oy + start.y * s - 4, 8, 8);
  for (const kart of state.karts) {
    if (kart.def.player) continue;
    ctx.fillStyle = kart.def.color;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  const p = state.player;
  const pulse = 6.5 + Math.sin(performance.now() / 180) * 1.4;
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(ox + p.x * s, oy + p.y * s, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#20242c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawSpeed(state, ctx, w, h) {
  const p = state.player;
  const speed = Math.hypot(p.vx, p.vy);
  const kmh = Math.round(speed * 0.36);
  const x = 18;
  const y = h - 92;
  panel(ctx, x, y, 172, 74);
  text(ctx, String(kmh), x + 20, y + 34, 40, p.boost > 0 ? '#ffb020' : '#ffffff', 'left', 900);
  text(ctx, 'km/h', x + 96, y + 46, 15, 'rgba(255,255,255,0.7)', 'left', 700);
  // Drift charge meter.
  rr(ctx, x + 16, y + 58, 140, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  const charge = clamp(p.driftCharge / 1.9, 0, 1);
  if (charge > 0) {
    rr(ctx, x + 16, y + 58, 140 * charge, 8, 4);
    ctx.fillStyle = p.driftCharge >= 1.9 ? '#ff8a2a' : p.driftCharge >= 0.85 ? '#4db8ff' : '#bfe6ff';
    ctx.fill();
  }
  text(ctx, 'DRIFT', x + 160, y + 34, 11, 'rgba(255,255,255,0.6)', 'right', 800);
}

function drawBanner(state, ctx, w, h) {
  const b = state.banner;
  const t = 1 - b.time / b.maxTime;
  const scale = t < 0.16 ? 0.7 + (t / 0.16) * 0.3 : 1;
  const alpha = b.time < 0.4 ? b.time / 0.4 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(w / 2, h * 0.3);
  ctx.scale(scale, scale);
  outlinedText(ctx, b.title, 0, 0, 64, '#ffd23f');
  if (b.sub) outlinedText(ctx, b.sub, 0, 52, 25, '#ffffff');
  ctx.restore();
}

function drawCountdown(state, ctx, w, h) {
  const t = state.phaseTime;
  const stage = t < 0.6 ? 0 : t < 1.6 ? 1 : t < 2.6 ? 2 : 3;
  const cx = w / 2;
  const cy = h * 0.2;
  panel(ctx, cx - 118, cy - 42, 236, 84, 16);
  for (let i = 0; i < 3; i++) {
    const lit = stage > i;
    ctx.fillStyle = lit ? '#ff4038' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 62 + i * 62, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,120,110,0.9)';
      ctx.beginPath();
      ctx.arc(cx - 70 + i * 62, cy - 8, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const label = stage === 0 ? 'READY…' : String(4 - stage);
  outlinedText(ctx, label, cx, h * 0.42, 92, stage === 0 ? '#ffffff' : '#ffd23f');
  text(ctx, 'Hold ↑ to launch on GO!', cx, h * 0.42 + 72, 20, '#ffffff', 'center', 800);
}

function drawTitle(state, ctx, w, h, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(20,32,58,0.62)');
  grad.addColorStop(0.55, 'rgba(20,32,58,0.18)');
  grad.addColorStop(1, 'rgba(20,32,58,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  outlinedText(ctx, 'SUNSET SHORES', w / 2, h * 0.16, Math.min(86, w / 11), '#ffd23f');
  outlinedText(ctx, 'KART GP', w / 2, h * 0.16 + Math.min(86, w / 11) * 0.92, Math.min(86, w / 11), '#ffffff');
  text(ctx, '8 karts · 3 laps · mushrooms, bananas, shells & stars',
    w / 2, h * 0.16 + Math.min(86, w / 11) * 1.62, 21, '#ffe9a8', 'center', 800);
  const pw = Math.min(560, w - 40);
  panel(ctx, w / 2 - pw / 2, h * 0.58, pw, 168, 16);
  const lines = [
    ['Drive', '↑ ↓ ← →  or  WASD'],
    ['Drift + mini-turbo', 'hold Shift / Space, release to boost'],
    ['Use item', 'E, Enter or click — grab a floating ? box'],
    ['Pause / mute / restart', 'P · M · R'],
  ];
  lines.forEach(([a, b], i) => {
    const y = h * 0.58 + 34 + i * 34;
    text(ctx, a, w / 2 - pw / 2 + 28, y, 17, '#ffd23f', 'left', 800);
    text(ctx, b, w / 2 + pw / 2 - 28, y, 17, '#ffffff', 'right', 700);
  });
  const blink = Math.sin(now * 4.2) > -0.25;
  if (blink) {
    outlinedText(ctx, 'PRESS ENTER TO RACE', w / 2, h * 0.58 + 216, 34, '#7be495');
  }
}

function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,16,28,0.55)';
  ctx.fillRect(0, 0, w, h);
  outlinedText(ctx, 'PAUSED', w / 2, h / 2 - 30, 58, '#ffffff');
  text(ctx, 'P to resume · R to restart · M to mute', w / 2, h / 2 + 26, 19, '#ffe9a8', 'center', 800);
}

function drawResults(state, ctx, w, h, now) {
  const results = state.results || [];
  const pw = Math.min(560, w - 40);
  const ph = 128 + results.length * 40;
  const x = w / 2 - pw / 2;
  const y = Math.max(24, h / 2 - ph / 2);
  ctx.fillStyle = 'rgba(10,16,28,0.42)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, x, y, pw, ph, 18);
  const playerRow = results.find((r) => r.kart.def.player);
  const title = playerRow && playerRow.place === 1
    ? '\u{1F3C6} YOU WIN!'
    : `FINISHED ${ordinal(playerRow ? playerRow.place : 8)}`;
  outlinedText(ctx, title, w / 2, y + 46, 44, playerRow && playerRow.place === 1 ? '#ffd23f' : '#ffffff');
  text(ctx, `Sunset Shores GP · ${RACE.laps} laps · your best lap ${formatTime(state.player.bestLap)}`,
    w / 2, y + 82, 15, 'rgba(255,255,255,0.78)', 'center', 700);
  results.forEach((row, i) => {
    const ry = y + 118 + i * 40;
    if (row.kart.def.player) {
      rr(ctx, x + 14, ry - 17, pw - 28, 34, 9);
      ctx.fillStyle = 'rgba(255,210,63,0.3)';
      ctx.fill();
    }
    text(ctx, ordinal(row.place), x + 52, ry, 20, i === 0 ? '#ffd23f' : '#ffffff', 'center', 900);
    ctx.fillStyle = row.kart.def.color;
    ctx.beginPath();
    ctx.arc(x + 96, ry, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, row.kart.def.name, x + 118, ry, 19, '#ffffff', 'left', 900);
    const gap = i === 0 ? formatTime(row.time) : `+${(row.time - results[0].time).toFixed(2)}s`;
    text(ctx, gap, x + pw - 30, ry, 17, 'rgba(255,255,255,0.85)', 'right', 700);
  });
  if (Math.sin(now * 4.2) > -0.25) {
    outlinedText(ctx, 'PRESS ENTER TO RACE AGAIN', w / 2, y + ph + 36, 26, '#7be495');
  }
}
