// draw.js — all rendering: world, entities, HUD, minimap, screens.
// Autumn palette (frontend direction): cream #f7e8c9, burnt orange #c96f2e,
// forest green #3e6b34, plum #6b2d3b, gold #e8a93d, dusk indigo #2c2a4a.
import { visionCone, ENEMY_STATS } from './enemies.js';
import { PLAY_W, PLAY_H } from './stages.js';
import { clamp, TAU } from './util.js';

const PAL = {
  cream: '#f7e8c9', orange: '#c96f2e', green: '#3e6b34', plum: '#6b2d3b',
  gold: '#e8a93d', ink: '#2c2118', dusk: '#2c2a4a', red: '#d64541',
};

const FLOORS = {
  yard: { base: '#8a9a4b', patch: '#7a8a3f', line: '#6b7a35' },
  barn: { base: '#a9805a', patch: '#9a7048', line: '#8a6240' },
  kitchen: { base: '#e8dcc8', patch: '#dccfb4', line: '#c9b896' },
  dining: { base: '#7d4a3a', patch: '#6f4132', line: '#5f382c' },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawGame(ctx, g) {
  ctx.save();
  // Screen shake (game-feel: trauma-based, decays in sim).
  if (g.shake > 0) {
    const s = g.shake * 7;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawWorld(ctx, g);
  drawEntities(ctx, g);
  drawParticles(ctx, g);
  drawFloats(ctx, g);
  ctx.restore();
  drawHud(ctx, g);
  if (g.screen === 'title') drawTitle(ctx, g);
  else if (g.screen === 'pause') drawPause(ctx);
  else if (g.screen === 'caught') drawCaught(ctx, g);
  else if (g.screen === 'escaped') drawEscaped(ctx, g);
  if (g.messageTimer > 0 && g.screen === 'play') drawBanner(ctx, g.message);
}

function drawWorld(ctx, g) {
  const st = g.stage;
  const fl = FLOORS[st.floor];
  ctx.fillStyle = fl.base;
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  // Floor patches for texture.
  ctx.fillStyle = fl.patch;
  for (let i = 0; i < 40; i++) {
    const x = ((i * 173) % 1200) + 40, y = ((i * 97) % 640) + 40;
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.ellipse(x, y, 46, 22, (i % 3) * 0.5, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Dusk tint on barn / dining stages.
  if (st.floor === 'barn' || st.floor === 'dining') {
    ctx.fillStyle = 'rgba(44,42,74,0.18)';
    ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  }
  // Gravy puddles.
  for (const gv of st.gravy) {
    ctx.fillStyle = 'rgba(160,110,40,0.75)';
    rr(ctx, gv.x, gv.y, gv.w, gv.h, 18); ctx.fill();
    ctx.fillStyle = 'rgba(220,170,80,0.5)';
    rr(ctx, gv.x + 10, gv.y + 8, gv.w - 26, gv.h - 26, 12); ctx.fill();
  }
  // Ovens (stage 3-4): glowing hazard.
  for (const ov of st.ovens) {
    const glow = 0.5 + 0.5 * Math.sin(g.time * 4);
    ctx.fillStyle = '#3a3a3a';
    rr(ctx, ov.x - 6, ov.y - 6, ov.w + 12, ov.h + 12, 10); ctx.fill();
    ctx.fillStyle = `rgba(255,${Math.floor(90 + glow * 60)},20,0.85)`;
    rr(ctx, ov.x, ov.y, ov.w, ov.h, 8); ctx.fill();
    ctx.fillStyle = '#2c2118';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OVEN PANAS!', ov.x + ov.w / 2, ov.y + ov.h / 2 + 5);
  }
  // Walls.
  for (const w of st.walls) {
    ctx.fillStyle = st.floor === 'kitchen' ? '#8a7a5a' : '#5d4630';
    rr(ctx, w.x, w.y, w.w, w.h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, w.x, w.y, w.w, 5, 4); ctx.fill();
  }
  // Hide spots.
  for (const h of st.hides) {
    if (h.kind === 'hay') {
      ctx.fillStyle = '#d9a441';
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r - 8, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r - 18, 0, TAU); ctx.stroke();
    } else if (h.kind === 'barrel') {
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4a2f1a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r - 6, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(h.x - h.r, h.y); ctx.lineTo(h.x + h.r, h.y); ctx.stroke();
    } else { // pumpkin pile
      ctx.fillStyle = '#d96a1e';
      for (const [dx, dy, r] of [[-14, 6, 16], [12, 8, 18], [0, -12, 17]]) {
        ctx.beginPath(); ctx.arc(h.x + dx, h.y + dy, r, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#3e6b34';
      ctx.fillRect(h.x - 3, h.y - 30, 6, 12);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SEMBUNYI [E]', h.x, h.y + h.r + 14);
  }
  // Exit gate: forest arch on the east edge.
  const ex = st.exit;
  const locked = g.collected < st.quota;
  ctx.fillStyle = locked ? '#8a8a8a' : '#2e7d32';
  rr(ctx, ex.x - 8, ex.y - 14, ex.w + 16, ex.h + 28, 12); ctx.fill();
  ctx.fillStyle = locked ? '#5a5a5a' : '#43a047';
  rr(ctx, ex.x, ex.y, ex.w, ex.h, 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(ex.x + ex.w / 2, ex.y + ex.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(locked ? `KUNCI ${g.collected}/${st.quota}` : 'HUTAN!', 0, 5);
  ctx.restore();
  // Falling leaves.
  for (const lf of st.leaves) {
    ctx.fillStyle = lf.hue < 0.33 ? '#d96a1e' : lf.hue < 0.66 ? '#e8a93d' : '#b8452e';
    ctx.globalAlpha = 0.75;
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.ph + g.time * 0.8);
    ctx.fillRect(-lf.s, -lf.s / 2, lf.s * 2, lf.s);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawEntities(ctx, g) {
  const st = g.stage;
  // Pickups.
  for (const pk of st.pickups) {
    if (pk.taken) continue;
    const bob = Math.sin(g.time * 3 + pk.x) * 3;
    if (pk.kind === 'corn') {
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.ellipse(pk.x, pk.y + bob, 9, 15, 0.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c98a2e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(pk.x, pk.y + bob, 9, 15, 0.4, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#7ddc7d';
      ctx.beginPath(); ctx.ellipse(pk.x - 6, pk.y + bob + 10, 7, 4, -0.6, 0, TAU); ctx.fill();
    } else if (pk.kind === 'feather') {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.ellipse(pk.x, pk.y + bob, 6, 16, 0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c9962e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(pk.x, pk.y + bob - 14); ctx.lineTo(pk.x, pk.y + bob + 14); ctx.stroke();
    } else if (pk.kind === 'heart') {
      ctx.fillStyle = '#ff6b81';
      ctx.beginPath(); ctx.arc(pk.x - 6, pk.y + bob, 8, 0, TAU); ctx.arc(pk.x + 6, pk.y + bob, 8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pk.x - 13, pk.y + bob + 2); ctx.lineTo(pk.x + 13, pk.y + bob + 2); ctx.lineTo(pk.x, pk.y + bob + 16); ctx.closePath(); ctx.fill();
    } else if (pk.kind === 'pie') {
      ctx.fillStyle = '#c98a4b';
      ctx.beginPath(); ctx.moveTo(pk.x, pk.y + bob); ctx.lineTo(pk.x + 18, pk.y + bob - 10); ctx.lineTo(pk.x + 18, pk.y + bob + 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8a93d';
      ctx.beginPath(); ctx.arc(pk.x + 18, pk.y + bob, 10, -Math.PI / 2, Math.PI / 2); ctx.fill();
    }
  }
  // Corn decoy.
  if (g.decoy) {
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(g.decoy.x, g.decoy.y, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c98a2e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(g.decoy.x, g.decoy.y, 14 + Math.sin(g.time * 6) * 3, 0, TAU); ctx.stroke();
  }
  // Enemies (vision cone first, then body).
  for (const e of g.enemies) drawEnemy(ctx, g, e);
  // Projectiles.
  for (const pr of g.projectiles) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.spin);
    if (pr.kind === 'knife') {
      ctx.fillStyle = '#dfe6ea';
      ctx.fillRect(-14, -2, 22, 4);
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(-20, -3, 7, 6);
    } else {
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(-12, -8, 24, 16);
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(-18, -4, 7, 8);
    }
    ctx.restore();
  }
  // Player turkey (hidden = tucked inside the hide spot, drawn smaller + label).
  drawTurkey(ctx, g);
}

function drawEnemy(ctx, g, e) {
  const st = ENEMY_STATS[e.kind];
  // Vision cone.
  const cone = visionCone(e);
  ctx.fillStyle = e.state === 'chase' || e.state === 'converge' ? 'rgba(214,69,65,0.30)' : 'rgba(232,169,61,0.22)';
  ctx.beginPath();
  ctx.moveTo(cone[0].x, cone[0].y);
  for (let i = 1; i < cone.length; i++) ctx.lineTo(cone[i].x, cone[i].y);
  ctx.closePath(); ctx.fill();
  // Windup telegraph: flashing ring + "!" while aiming.
  if (e.winding > 0) {
    ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(e.x, e.y, 30 + Math.sin(g.time * 20) * 4, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('!', e.x, e.y - 30);
  }
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.kind === 'farmer') {
    ctx.fillStyle = '#4a6fa5'; // overalls
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8b88a'; // face
    ctx.beginPath(); ctx.arc(Math.cos(e.dir) * 6, Math.sin(e.dir) * 6, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a6240'; // straw hat
    ctx.beginPath(); ctx.ellipse(0, -4, 20, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8dcc8';
    ctx.beginPath(); ctx.arc(Math.cos(e.dir) * 6, Math.sin(e.dir) * 6 - 4, 8, 0, TAU); ctx.fill();
  } else if (e.kind === 'dog') {
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 11, e.dir, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(Math.cos(e.dir) * 15, Math.sin(e.dir) * 15, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath(); ctx.ellipse(Math.cos(e.dir) * 20, Math.sin(e.dir) * 20, 5, 3, e.dir, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.fillRect(-4, -3, 8, 6);
  } else { // chef
    ctx.fillStyle = '#f5f5f5'; // apron
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8b88a';
    ctx.beginPath(); ctx.arc(Math.cos(e.dir) * 6, Math.sin(e.dir) * 6, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; // tall chef hat
    ctx.beginPath(); ctx.ellipse(Math.cos(e.dir) * 6, Math.sin(e.dir) * 6 - 8, 12, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.fillRect(-8, 6, 16, 4);
  }
  ctx.restore();
  // State label + alert ring.
  ctx.fillStyle = e.state === 'chase' ? '#ff3b30' : e.state === 'patrol' ? '#fff' : '#ffd94d';
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  const label = e.kind === 'farmer' ? 'PETANI' : e.kind === 'dog' ? 'ANJING' : 'KOKI';
  const stateTxt = e.state === 'chase' ? 'KEJAR!' : e.state === 'search' ? 'MENCARI…' : e.state === 'investigate' ? '?' : e.state === 'flee' ? 'KABUR!' : '';
  ctx.fillText(stateTxt ? `${label} ${stateTxt}` : label, e.x, e.y - 28);
}

function drawTurkey(ctx, g) {
  const p = g.player;
  if (p.hidden) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SEMBUNYI… (E untuk keluar)', p.x, p.y - p.hideSpot.r - 8);
    return;
  }
  const bob = p.moving ? Math.sin(g.time * 14) * 2 : Math.sin(g.time * 3) * 1;
  const flap = p.dashing ? Math.sin(g.time * 26) * 0.5 : Math.sin(g.time * 6) * 0.12;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(p.dir);
  // Tail feather fan.
  ctx.fillStyle = '#8a5a2e';
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.rotate(Math.PI + i * 0.35);
    ctx.beginPath(); ctx.ellipse(-16, 0, 12, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // Body.
  ctx.fillStyle = '#a0662c';
  ctx.beginPath(); ctx.ellipse(0, 0, 16, 12, 0, 0, TAU); ctx.fill();
  // Wing (flaps when dashing).
  ctx.fillStyle = '#7a4a1e';
  ctx.save();
  ctx.rotate(flap);
  ctx.beginPath(); ctx.ellipse(-2, 8, 10, 5, 0.4, 0, TAU); ctx.fill();
  ctx.restore();
  // Head + beak + wattle.
  ctx.fillStyle = '#c98a4b';
  ctx.beginPath(); ctx.arc(15, 0, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8a93d';
  ctx.beginPath(); ctx.moveTo(21, -3); ctx.lineTo(30, 0); ctx.lineTo(21, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d64541';
  ctx.beginPath(); ctx.arc(20, 5, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(17, -3, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  // Invulnerability blink ring.
  if (p.invuln > 0 && Math.floor(g.time * 8) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, TAU); ctx.stroke();
  }
  // Heat warning ring.
  if (p.heat > 30) {
    ctx.strokeStyle = `rgba(255,80,20,${0.4 + p.heat / 150})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + (p.heat / 100) * TAU); ctx.stroke();
  }
}

function drawParticles(ctx, g) {
  for (const pt of g.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, g) {
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
  for (const f of g.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, g) {
  const p = g.player;
  const st = g.stage;
  // Top bar.
  ctx.fillStyle = 'rgba(28,22,16,0.82)';
  rr(ctx, 12, 10, PLAY_W - 24, 52, 10); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`SKOR ${g.score}`, 26, 34);
  if (g.combo > 1) {
    ctx.fillStyle = PAL.gold;
    ctx.fillText(`COMBO x${g.combo}`, 190, 34);
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`${st.name} — ${st.sub}`, 380, 33);
  ctx.textAlign = 'right';
  ctx.fillText(`WAKTU ${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`, PLAY_W - 26, 33);
  // Objective line.
  ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = quotaMetText(g) ? '#7ddc7d' : '#ffd94d';
  ctx.fillText(`TUGAS: ${st.objective}  •  Jagung ${g.collected}/${st.quota}`, 26, 54);
  // Bottom-left: hearts + stamina + heat.
  let hx = 26;
  ctx.font = '22px sans-serif';
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < g.lives ? '#ff6b81' : 'rgba(255,255,255,0.25)';
    ctx.fillText('♥', hx, 700);
    hx += 26;
  }
  // Stamina bar.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, 140, 684, 150, 14, 7); ctx.fill();
  ctx.fillStyle = p.stamina > 25 ? '#7ddc7d' : '#ff9d4d';
  rr(ctx, 142, 686, 146 * (p.stamina / 100), 10, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif';
  ctx.fillText('STAMINA (Shift = dash)', 140, 676);
  // Heat bar.
  if (p.heat > 2) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, 310, 684, 120, 14, 7); ctx.fill();
    ctx.fillStyle = '#ff5722';
    rr(ctx, 312, 686, 116 * (p.heat / 100), 10, 5); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText('PANAS OVEN!', 310, 676);
  }
  // Kernels + gobble cooldown.
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`🌽 x${p.kernels} (klik = umpan)`, 460, 698);
  ctx.fillText(g.gobbleCd > 0 ? `GOBBLE… ${Math.ceil(g.gobbleCd)} dtk` : 'GOBBLE [Q] siap', 600, 698);
  // Alert meter (right side).
  const ax = PLAY_W - 230, ay = 84;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, ax - 8, ay - 8, 216, 40, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText(g.fullAlert > 0 ? '⚠ ALARM PENUH — MEREKA DATANG!' : 'ALARM', ax, ay + 10);
  ctx.fillStyle = g.alarm > 70 ? '#ff3b30' : g.alarm > 35 ? '#ff9d4d' : '#ffd94d';
  rr(ctx, ax, ay + 16, 200 * (g.alarm / 100), 10, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
  rr(ctx, ax, ay + 16, 200, 10, 5); ctx.stroke();
  // Minimap (bottom-right): walls, exit, hides, pickups, enemies, player.
  drawMinimap(ctx, g);
  // Controls hint (fades after 12s of play).
  if (g.screen === 'play' && g.time < 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, PLAY_W / 2 - 260, PLAY_H - 44, 520, 28, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('WASD/panah gerak • Shift dash • E sembunyi • klik lempar jagung • Q gobble • P jeda', PLAY_W / 2, PLAY_H - 25);
  }
}

function quotaMetText(g) { return g.collected >= g.stage.quota; }

function drawMinimap(ctx, g) {
  const st = g.stage;
  const mw = 200, mh = 112, mx = PLAY_W - mw - 16, my = PLAY_H - mh - 16;
  const sx = mw / PLAY_W, sy = mh / PLAY_H;
  ctx.fillStyle = 'rgba(20,16,12,0.78)';
  rr(ctx, mx - 6, my - 6, mw + 12, mh + 12, 8); ctx.fill();
  ctx.fillStyle = '#3a3a3a';
  for (const w of st.walls) ctx.fillRect(mx + w.x * sx, my + w.y * sy, Math.max(2, w.w * sx), Math.max(2, w.h * sy));
  ctx.fillStyle = '#7ddc7d';
  ctx.fillRect(mx + st.exit.x * sx, my + st.exit.y * sy, 8, 12);
  for (const h of st.hides) {
    ctx.fillStyle = '#e8a93d';
    ctx.beginPath(); ctx.arc(mx + h.x * sx, my + h.y * sy, 3, 0, TAU); ctx.fill();
  }
  for (const pk of st.pickups) {
    if (pk.taken) continue;
    ctx.fillStyle = pk.kind === 'corn' ? '#f2c14e' : pk.kind === 'pie' ? '#c98a4b' : '#ffd94d';
    ctx.fillRect(mx + pk.x * sx - 2, my + pk.y * sy - 2, 4, 4);
  }
  for (const e of g.enemies) {
    ctx.fillStyle = e.kind === 'dog' ? '#c98a4b' : e.kind === 'chef' ? '#fff' : '#ff6b6b';
    ctx.beginPath(); ctx.arc(mx + e.x * sx, my + e.y * sy, 4, 0, TAU); ctx.fill();
  }
  const p = g.player;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 4.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2c2118'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 4.5, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('PETA — ● kamu  ● musuh  ■ hutan', mx, my - 10);
}

function drawBanner(ctx, text) {
  ctx.fillStyle = 'rgba(28,22,16,0.85)';
  const w = ctx.measureText(text).width + 40;
  rr(ctx, PLAY_W / 2 - w / 2, 190, w, 40, 10); ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, PLAY_W / 2, 216);
}

function panel(ctx) {
  ctx.fillStyle = 'rgba(28,22,16,0.86)';
  rr(ctx, PLAY_W / 2 - 340, 130, 680, 460, 16); ctx.fill();
  ctx.strokeStyle = PAL.gold; ctx.lineWidth = 3;
  rr(ctx, PLAY_W / 2 - 340, 130, 680, 460, 16); ctx.stroke();
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(30,20,40,0.55)';
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  panel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('TURKEY TROT 2', PLAY_W / 2, 210);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Feast Night Escape', PLAY_W / 2, 248);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('Malam Thanksgiving. Petani, anjing, dan koki mengincarmu.', PLAY_W / 2, 286);
  ctx.fillStyle = '#fff';
  ctx.fillText('Kabur lewat 4 ruangan — halaman, lumbung, dapur, ruang makan —', PLAY_W / 2, 312);
  ctx.fillText('sampai gerbang hutan. Jangan sampai jadi santapan malam!', PLAY_W / 2, 334);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#7ddc7d';
  ctx.fillText('WASD / panah — gerak      Shift — dash      E — sembunyi', PLAY_W / 2, 378);
  ctx.fillText('Klik — lempar jagung (umpan)      Q — gobble      P — jeda', PLAY_W / 2, 402);
  ctx.fillStyle = '#fff';
  ctx.font = '14px sans-serif';
  ctx.fillText('Kumpulkan jagung untuk membuka gerbang tiap stage. Bulu emas = combo,', PLAY_W / 2, 442);
  ctx.fillText('pie = +100, hati = +1 nyawa. Pisau yang meleset tipis = +25!', PLAY_W / 2, 464);
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 22px sans-serif';
  const blink = Math.floor(g.time * 2) % 2 === 0;
  if (blink) ctx.fillText('Tekan ENTER untuk mulai', PLAY_W / 2, 520);
  ctx.fillStyle = '#bbb';
  ctx.font = '12px sans-serif';
  ctx.fillText('Hadiah $250 • top 20 dibayar • turkey-run-game-01', PLAY_W / 2, 560);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(20,16,12,0.6)';
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('JEDA', PLAY_W / 2, 350);
  ctx.font = '16px sans-serif';
  ctx.fillText('P — lanjut    •    R — mulai dari awal', PLAY_W / 2, 390);
}

function drawCaught(ctx, g) {
  ctx.fillStyle = 'rgba(60,10,10,0.72)';
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  panel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b6b';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('TERTANGKAP!', PLAY_W / 2, 240);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Kalkun itu jadi santapan Thanksgiving…', PLAY_W / 2, 290);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`Skor akhir: ${g.score}   •   Stage: ${g.stage.name}   •   Waktu: ${Math.floor(g.time)} dtk`, PLAY_W / 2, 340);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Tekan R / Enter untuk mencoba lagi', PLAY_W / 2, 400);
}

function drawEscaped(ctx, g) {
  ctx.fillStyle = 'rgba(10,40,20,0.65)';
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
  panel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ddc7d';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('LOLOS! 🎉', PLAY_W / 2, 230);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Kalkun itu kabur ke hutan — Thanksgiving selamat!', PLAY_W / 2, 282);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`Skor akhir: ${g.score}   •   Waktu: ${Math.floor(g.time)} dtk   •   Near-miss: ${g.nearMisses}`, PLAY_W / 2, 336);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Tekan R / Enter untuk main lagi', PLAY_W / 2, 396);
}

export { PAL };
