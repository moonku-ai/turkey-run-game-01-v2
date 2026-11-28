// sim.js — the whole game simulation: pure logic, no DOM, no Math.random.
// Deterministic: one mulberry32 stream per game; fixed 1/60 steps from boot.js.
import { mulberry32, clamp, dist, circleVsRects, pointInRects, TAU } from './util.js';
import { buildStage, STAGE_COUNT, PLAY_W, PLAY_H } from './stages.js';
import { spawnEnemy, stepEnemy, ENEMY_STATS } from './enemies.js';

export const STEP = 1 / 60;
export const WALK_SPEED = 215;
export const DASH_SPEED = 355;
// Dash is the turkey's only escape from a chase (walk 215 < chase 232),
// so the tank must last one full cross-map dash: ~3.9s of dash + fast refill.
export const STAMINA_MAX = 140;
export const DASH_DRAIN = 34;
export const STAMINA_REGEN = 30;
export const START_LIVES = 3;

export function createGame(seedStr = 'turkey') {
  const seed = typeof seedStr === 'number' ? seedStr : [...seedStr].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
  const rng = mulberry32(seed >>> 0);
  const g = {
    seed, rng,
    screen: 'title', stageIdx: 0, stage: buildStage(0, seed),
    score: 0, combo: 0, comboTimer: 0, lives: START_LIVES,
    time: 0, stageTime: 0, alarm: 0, fullAlert: 0,
    player: null, enemies: [], projectiles: [], decoy: null,
    gobbleCd: 0, particles: [], floats: [], events: [],
    message: '', messageTimer: 0, shake: 0, hitStop: 0,
    stageBonus: 0, nearMisses: 0, caughtCount: 0, hiddenTime: 0,
  };
  loadStage(g, 0);
  return g;
}

function loadStage(g, idx) {
  g.stageIdx = idx;
  g.stage = buildStage(idx, g.seed);
  const s = g.stage;
  g.player = {
    x: s.playerSpawn.x, y: s.playerSpawn.y, dir: 0,
    stamina: STAMINA_MAX, hidden: false, hideSpot: null,
    kernels: 3, invuln: 0, dashing: false, heat: 0,
    moving: false, faceX: 1, faceY: 0, gobbleAnim: 0,
  };
  g.enemies = s.enemies.map((d, i) => spawnEnemy(d, i));
  g.projectiles = [];
  g.decoy = null;
  g.stageTime = 0;
  g.combo = 0; g.comboTimer = 0;
  g.alarm = Math.max(0, g.alarm - 40);
  g.fullAlert = 0;
  g.message = s.objective;
  g.messageTimer = 3.5;
  g.collected = 0;
}

export function collectedCount(g) { return g.collected; }
export function quotaMet(g) { return g.collected >= g.stage.quota; }

// --- scoring helpers ---
function addScore(g, base, x, y, label) {
  const mult = Math.max(1, g.combo);
  const pts = base * mult;
  g.score += pts;
  g.floats.push({ x, y, text: `+${pts}${label ? ' ' + label : ''}`, life: 1.1, color: '#ffd94d' });
  return pts;
}

function chainCombo(g) {
  g.combo = g.comboTimer > 0 ? Math.min(5, g.combo + 1) : 1;
  g.comboTimer = 5;
}

function burst(g, x, y, color, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = g.rng() * TAU;
    const sp = 40 + g.rng() * 120;
    g.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + g.rng() * 0.4, max: 0.9, color, r: 2 + g.rng() * 2.5 });
  }
}

function loseLife(g, why) {
  if (g.player.invuln > 0) return false;
  g.lives -= 1;
  g.caughtCount += 1;
  g.player.invuln = 3;
  g.player.heat = 0;
  g.shake = 1;
  g.hitStop = 0.12;
  g.combo = 0; g.comboTimer = 0;
  g.events.push({ type: 'lifeLost', why, lives: g.lives });
  burst(g, g.player.x, g.player.y, '#ff5a4e', 22);
  if (g.lives <= 0) {
    g.screen = 'caught';
    g.events.push({ type: 'gameOver' });
    return true;
  }
  // Fair respawn: the turkey returns to the stage spawn AND every enemy
  // walks back to its own post (no spawn-camping), blades cleared.
  g.player.x = g.stage.playerSpawn.x;
  g.player.y = g.stage.playerSpawn.y;
  g.player.hidden = false;
  g.projectiles = [];
  for (const e of g.enemies) {
    e.x = e.spawnX; e.y = e.spawnY; e.dir = e.spawnDir;
    e.state = 'patrol'; e.wpIdx = 0; e.lastSeen = null;
    e.throwCd = 1.5; e.winding = 0; e.searchTimer = 0;
  }
  return false;
}

// --- one fixed step ---
export function step(g, input) {
  g.events = [];
  if (g.screen === 'title') {
    if (input.start) { g.screen = 'play'; g.events.push({ type: 'start' }); }
    tickAmbient(g, STEP);
    return;
  }
  if (g.screen === 'pause') {
    if (input.pause) { g.screen = 'play'; }
    if (input.restart) { resetGame(g); }
    return;
  }
  if (g.screen === 'caught' || g.screen === 'escaped') {
    if (input.restart) resetGame(g);
    tickAmbient(g, STEP);
    return;
  }
  // play
  if (input.pause) { g.screen = 'pause'; return; }
  if (g.hitStop > 0) { g.hitStop -= STEP; return; }
  const dt = STEP;
  g.time += dt;
  g.stageTime += dt;
  tickAmbient(g, dt);
  if (g.messageTimer > 0) g.messageTimer -= dt;
  if (g.gobbleCd > 0) g.gobbleCd -= dt;
  if (g.comboTimer > 0) { g.comboTimer -= dt; if (g.comboTimer <= 0) g.combo = 0; }
  if (g.fullAlert > 0) g.fullAlert -= dt;
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 1.8);
  if (g.player.invuln > 0) g.player.invuln -= dt;
  if (g.player.gobbleAnim > 0) g.player.gobbleAnim -= dt;

  const p = g.player;
  const st = g.stage;

  // --- hide / unhide ---
  if (input.hidePressed) {
    if (p.hidden) {
      p.hidden = false; p.hideSpot = null;
    } else {
      const spot = st.hides.find((h) => dist(p.x, p.y, h.x, h.y) < h.r + 16);
      if (spot) { p.hidden = true; p.hideSpot = spot; g.events.push({ type: 'hide' }); }
    }
  }
  if (p.hidden) {
    g.hiddenTime += dt;
    g.alarm = Math.max(0, g.alarm - 30 * dt);
  }

  // --- gobble (Q): scares the dog, but every farmer nearby investigates you ---
  if (input.gobblePressed && g.gobbleCd <= 0 && !p.hidden) {
    g.gobbleCd = 6;
    p.gobbleAnim = 0.6;
    g.alarm = Math.min(100, g.alarm + 15);
    for (const e of g.enemies) {
      if (e.kind === 'dog') e.fleeTimer = 3;
      else if (dist(e.x, e.y, p.x, p.y) < 500) {
        e.state = 'suspicious'; e.investigateAt = { x: p.x, y: p.y }; e.searchTimer = 3;
      }
    }
    g.events.push({ type: 'gobble' });
    burst(g, p.x, p.y, '#ffd94d', 8);
  }

  // --- corn decoy (mouse click) ---
  if (input.click && p.kernels > 0 && !g.decoy && !p.hidden) {
    const cx = clamp(input.click.x, 30, PLAY_W - 30);
    const cy = clamp(input.click.y, 30, PLAY_H - 30);
    p.kernels -= 1;
    g.decoy = { x: cx, y: cy, timer: 3 };
    g.events.push({ type: 'decoy', x: cx, y: cy });
    burst(g, cx, cy, '#f2c14e', 8);
  }
  if (g.decoy) {
    g.decoy.timer -= dt;
    if (g.decoy.timer <= 0) g.decoy = null;
  }

  // --- movement ---
  let mx = 0, my = 0;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  const moving = (mx !== 0 || my !== 0) && !p.hidden;
  p.moving = moving;
  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len; my /= len;
    p.faceX = mx; p.faceY = my;
    p.dir = Math.atan2(my, mx);
    const inGravy = !!pointInRects(p.x, p.y, st.gravy);
    const wantDash = input.dash && p.stamina > 8;
    p.dashing = wantDash;
    let speed = wantDash ? DASH_SPEED : WALK_SPEED;
    if (inGravy) speed *= 0.55;
    if (wantDash) p.stamina = Math.max(0, p.stamina - DASH_DRAIN * dt);
    else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
    const nx = p.x + mx * speed * dt;
    const ny = p.y + my * speed * dt;
    const [cx, cy] = circleVsRects(nx, ny, 15, st.walls);
    p.x = clamp(cx, 20, PLAY_W - 20);
    p.y = clamp(cy, 20, PLAY_H - 20);
  } else {
    p.dashing = false;
    p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
  }

  // --- oven heat ---
  let nearOven = false;
  for (const ov of st.ovens) {
    const cx = ov.x + ov.w / 2, cy = ov.y + ov.h / 2;
    if (dist(p.x, p.y, cx, cy) < 120) { nearOven = true; break; }
  }
  if (nearOven && !p.hidden) {
    p.heat = Math.min(100, p.heat + 55 * dt);
    if (p.heat >= 100) {
      g.events.push({ type: 'ovenBurn' });
      loseLife(g, 'oven');
    }
  } else {
    p.heat = Math.max(0, p.heat - 40 * dt);
  }

  // --- pickups ---
  for (const pk of st.pickups) {
    if (pk.taken) continue;
    if (dist(p.x, p.y, pk.x, pk.y) < 28) {
      pk.taken = true;
      if (pk.kind === 'corn') {
        g.collected += 1;
        chainCombo(g);
        p.kernels += 1;
        addScore(g, 10, pk.x, pk.y, 'CORN');
        g.events.push({ type: 'pickup', kind: 'corn' });
        burst(g, pk.x, pk.y, '#f2c14e', 8);
      } else if (pk.kind === 'feather') {
        chainCombo(g);
        addScore(g, 50, pk.x, pk.y, 'FEATHER');
        g.events.push({ type: 'pickup', kind: 'feather' });
        burst(g, pk.x, pk.y, '#ffd94d', 14);
      } else if (pk.kind === 'heart') {
        g.lives = Math.min(4, g.lives + 1);
        g.floats.push({ x: pk.x, y: pk.y, text: '+1 LIFE', life: 1.2, color: '#ff6b81' });
        g.events.push({ type: 'pickup', kind: 'heart' });
        burst(g, pk.x, pk.y, '#ff6b81', 12);
      } else if (pk.kind === 'pie') {
        chainCombo(g);
        addScore(g, 100, pk.x, pk.y, 'PIE!');
        g.events.push({ type: 'pickup', kind: 'pie' });
        burst(g, pk.x, pk.y, '#c98a4b', 16);
      }
    }
  }

  // --- enemies ---
  let anyChase = false;
  for (const e of g.enemies) {
    const evs = stepEnemy(e, p, st, dt, g);
    for (const ev of evs) {
      if (ev.type === 'spotted') {
        g.alarm = Math.min(100, g.alarm + 15);
        g.shake = Math.max(g.shake, 0.35);
        g.events.push(ev);
      } else if (ev.type === 'throw') {
        const stt = ENEMY_STATS[ev.enemy.kind];
        const a = Math.atan2(ev.target.y - ev.enemy.y, ev.target.x - ev.enemy.x);
        g.projectiles.push({
          kind: stt.throwKind, x: ev.enemy.x, y: ev.enemy.y,
          vx: Math.cos(a) * stt.throwSpeed, vy: Math.sin(a) * stt.throwSpeed,
          spin: 0, minD: Infinity, life: 2.2,
        });
        g.events.push(ev);
      } else if (ev.type === 'caught') {
        loseLife(g, ev.enemy.kind);
      } else if (ev.type === 'foundHiding') {
        p.hidden = false; p.hideSpot = null;
        g.events.push(ev);
      } else {
        g.events.push(ev);
      }
    }
    if (e.state === 'chase' || e.state === 'converge') anyChase = true;
  }
  if (anyChase && !p.hidden) g.alarm = Math.min(100, g.alarm + 6 * dt);
  else if (!p.hidden) g.alarm = Math.max(0, g.alarm - 8 * dt);
  if (g.alarm >= 100 && g.fullAlert <= 0) {
    g.fullAlert = 4;
    g.alarm = 55;
    g.events.push({ type: 'fullAlert' });
  }

  // --- projectiles ---
  for (let i = g.projectiles.length - 1; i >= 0; i--) {
    const pr = g.projectiles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.spin += dt * 14;
    pr.life -= dt;
    const d = dist(pr.x, pr.y, p.x, p.y);
    if (d < pr.minD) pr.minD = d;
    let dead = pr.life <= 0 || pr.x < 10 || pr.x > PLAY_W - 10 || pr.y < 10 || pr.y > PLAY_H - 10;
    if (!dead && pointInRects(pr.x, pr.y, st.walls)) dead = true;
    if (!dead && !p.hidden && d < 19) {
      dead = true;
      // The blade dies on contact even while invulnerable: a knife thrown
      // during the 3s respawn shield must not linger and hit after it ends.
      if (p.invuln <= 0) {
        g.events.push({ type: 'hitByBlade', kind: pr.kind });
        loseLife(g, pr.kind);
      }
    }
    if (dead) {
      // Near miss: the blade passed close but never touched the turkey.
      if (pr.minD < 48 && pr.minD >= 19 && p.invuln <= 0) {
        g.nearMisses += 1;
        g.score += 25;
        g.floats.push({ x: p.x, y: p.y - 24, text: '+25 NEAR MISS!', life: 1.1, color: '#8fd3ff' });
        g.events.push({ type: 'nearMiss' });
      }
      g.projectiles.splice(i, 1);
    }
  }

  // --- exit gate ---
  const ex = st.exit;
  const inExit = p.x > ex.x - 10 && p.x < ex.x + ex.w + 10 && p.y > ex.y && p.y < ex.y + ex.h;
  if (inExit) {
    if (quotaMet(g)) {
      const timeBonus = Math.max(0, 300 - Math.floor(g.stageTime) * 2);
      g.score += 200 + timeBonus;
      g.stageBonus = 200 + timeBonus;
      g.lives = Math.min(4, g.lives + 1); // stage clear restores one life
      g.events.push({ type: 'stageClear', stage: g.stageIdx, bonus: g.stageBonus });
      burst(g, p.x, p.y, '#7ddc7d', 24);
      if (g.stageIdx + 1 >= STAGE_COUNT) {
        g.score += 500;
        g.screen = 'escaped';
        g.events.push({ type: 'escaped' });
      } else {
        loadStage(g, g.stageIdx + 1);
      }
    } else if (g.messageTimer <= 0) {
      g.message = `Gerbang terkunci — kumpulkan ${g.stage.quota - g.collected} jagung lagi!`;
      g.messageTimer = 2;
    }
  }

  // --- particles & floats ---
  for (let i = g.particles.length - 1; i >= 0; i--) {
    const pt = g.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) g.particles.splice(i, 1);
  }
  for (let i = g.floats.length - 1; i >= 0; i--) {
    const f = g.floats[i];
    f.y -= 30 * dt; f.life -= dt;
    if (f.life <= 0) g.floats.splice(i, 1);
  }
}

function tickAmbient(g, dt) {
  // Falling autumn leaves drift forever (visual, seeded, deterministic).
  for (const lf of g.stage.leaves) {
    lf.y += lf.v * dt;
    lf.x += lf.drift * dt + Math.sin(g.time * 1.5 + lf.ph) * 8 * dt;
    if (lf.y > PLAY_H + 6) { lf.y = -6; lf.x = g.rng() * PLAY_W; }
    if (lf.x < -6) lf.x = PLAY_W + 6;
    if (lf.x > PLAY_W + 6) lf.x = -6;
  }
}

function resetGame(g) {
  const seed = g.seed;
  const fresh = createGame(seed);
  Object.keys(g).forEach((k) => delete g[k]);
  Object.assign(g, fresh);
}

// --- grid BFS pathfinding (autopilot + poses only; the game itself is free-roam) ---
const CELL = 40, COLS = 32, ROWS = 18;

function cellBlocked(g, cx, cy) {
  const x = cx * CELL + CELL / 2, y = cy * CELL + CELL / 2;
  if (x < 34 || x > PLAY_W - 34 || y < 34 || y > PLAY_H - 34) return true;
  for (const w of g.stage.walls) {
    if (x > w.x - 16 && x < w.x + w.w + 16 && y > w.y - 16 && y < w.y + w.h + 16) return true;
  }
  for (const ov of g.stage.ovens) {
    if (x > ov.x - 10 && x < ov.x + ov.w + 10 && y > ov.y - 10 && y < ov.y + ov.h + 10) return true;
  }
  return false;
}

export function findPath(g, tx, ty) {
  const scx = clamp(Math.floor(g.player.x / CELL), 0, COLS - 1);
  const scy = clamp(Math.floor(g.player.y / CELL), 0, ROWS - 1);
  let tcx = clamp(Math.floor(tx / CELL), 0, COLS - 1);
  let tcy = clamp(Math.floor(ty / CELL), 0, ROWS - 1);
  // If the target cell itself is blocked, take the nearest free cell to it.
  if (cellBlocked(g, tcx, tcy)) {
    let found = false;
    for (let r = 1; r < 8 && !found; r++) {
      for (let dx = -r; dx <= r && !found; dx++) {
        for (let dy = -r; dy <= r && !found; dy++) {
          const nx = tcx + dx, ny = tcy + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          if (!cellBlocked(g, nx, ny)) { tcx = nx; tcy = ny; found = true; }
        }
      }
    }
    if (!found) return null;
  }
  const key = (x, y) => `${x},${y}`;
  const prev = new Map([[key(scx, scy), null]]);
  const queue = [[scx, scy]];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift();
    if (cx === tcx && cy === tcy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (prev.has(key(nx, ny)) || cellBlocked(g, nx, ny)) continue;
      prev.set(key(nx, ny), key(cx, cy));
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(key(tcx, tcy))) return null;
  const cells = [];
  let k = key(tcx, tcy);
  while (k) {
    const [cx, cy] = k.split(',').map(Number);
    cells.unshift({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 });
    k = prev.get(k);
  }
  return cells;
}

// --- autopilot: drives the turkey toward corn, then the exit (tests + shots) ---
// Includes a deterministic unstick: if the turkey makes no progress for 1.2s
// (pressed against a wall corner), it detours vertically around the obstacle.
export function autopilotInput(g) {
  const input = { up: false, down: false, left: false, right: false, dash: false, hidePressed: false, gobblePressed: false, click: null, pause: false, restart: false, start: true };
  if (g.screen !== 'play') return input;
  const p = g.player;
  const st = g.stage;
  if (!g._auto) g._auto = { lx: p.x, ly: p.y, still: 0, detour: null, detourT: 0, hiddenT: 0 };
  const a = g._auto;
  if (Math.hypot(p.x - a.lx, p.y - a.ly) < 1.5) a.still += STEP; else a.still = 0;
  a.lx = p.x; a.ly = p.y;
  if (a.detour) {
    a.detourT -= STEP;
    if (dist(p.x, p.y, a.detour.x, a.detour.y) < 24 || a.detourT <= 0) a.detour = null;
  }
  if (!a.detour && a.still > 1.2) {
    const dy = p.y < PLAY_H / 2 ? 170 : -170;
    a.detour = { x: p.x, y: clamp(p.y + dy, 60, PLAY_H - 60) };
    a.detourT = 5;
    a.still = 0;
  }
  const chasing = g.enemies.some((e) => e.state === 'chase' || e.state === 'converge');
  let nearChaserD = Infinity;
  for (const e of g.enemies) {
    if (e.state === 'chase' || e.state === 'converge') nearChaserD = Math.min(nearChaserD, dist(e.x, e.y, p.x, p.y));
  }
  const dogClose = g.enemies.some((e) => e.kind === 'dog' && (e.state === 'chase' || e.state === 'converge') && dist(e.x, e.y, p.x, p.y) < 280);
  // While hidden, stay put until no hunter is near, then slip out.
  if (p.hidden) {
    a.hiddenT += STEP;
    // A searching/converging hunter is actively closing in (420px), while
    // a patroller is only dangerous inside vision range (~270px). Popping
    // out while the searcher is still sweeping the area gets the turkey
    // re-spotted within a second.
    const threatNear = g.enemies.some((e) => {
      const d = dist(e.x, e.y, p.x, p.y);
      if (['chase', 'search', 'converge', 'suspicious'].includes(e.state)) return d < 420;
      return d < 300;
    });
    if ((!threatNear && a.hiddenT > 1) || a.hiddenT > 8) {
      input.hidePressed = true;
      a.hiddenT = 0;
    }
    return input;
  }
  a.hiddenT = 0;
  // Pick the target: heart when low on lives, hide spot when chased,
  // else nearest corn, else the exit gate.
  let target = null;
  if (g.lives <= 1) {
    const heart = st.pickups.find((pk) => !pk.taken && pk.kind === 'heart');
    if (heart) target = heart;
  }
  if (!target && chasing) {
    // Hide ONLY in a spot far from every enemy: a searcher sweeps the
    // last-seen point and checks hide spots near it, so the nearest spot
    // to the turkey is usually the first one found. Pick the spot whose
    // nearest enemy is farthest away; if none is safe, flee instead.
    let best = null, bestSafe = -1;
    for (const h of st.hides) {
      let nd = Infinity;
      for (const e of g.enemies) nd = Math.min(nd, dist(e.x, e.y, h.x, h.y));
      if (nd > bestSafe) { bestSafe = nd; best = h; }
    }
    if (best && bestSafe > 180) {
      const bd = dist(p.x, p.y, best.x, best.y);
      if (bd < best.r + 12) { input.hidePressed = true; return input; }
      target = best;
    } else {
      // No safe cover nearby: flee directly away from the nearest chaser
      // (the BFS path routes around walls, breaking line of sight).
      let ne = null, nd = Infinity;
      for (const e of g.enemies) {
        if (e.state !== 'chase' && e.state !== 'converge') continue;
        const d = dist(e.x, e.y, p.x, p.y);
        if (d < nd) { nd = d; ne = e; }
      }
      if (ne) {
        const a2 = Math.atan2(p.y - ne.y, p.x - ne.x);
        target = {
          x: clamp(p.x + Math.cos(a2) * 230, 60, PLAY_W - 60),
          y: clamp(p.y + Math.sin(a2) * 230, 60, PLAY_H - 60),
        };
      }
    }
  }
  if (!target && !quotaMet(g)) {
    // Prefer corn far from every enemy: corn inside a patrol route is a
    // trap — the turkey gets spotted collecting it. Only fall back to the
    // nearest corn when every remaining corn is guarded.
    let bd = Infinity;
    for (const pk of st.pickups) {
      if (pk.taken || pk.kind !== 'corn') continue;
      let nd = Infinity;
      for (const e of g.enemies) nd = Math.min(nd, dist(e.x, e.y, pk.x, pk.y));
      if (nd < 200) continue;
      const d = dist(p.x, p.y, pk.x, pk.y);
      if (d < bd) { bd = d; target = pk; }
    }
    if (!target) {
      bd = Infinity;
      for (const pk of st.pickups) {
        if (pk.taken || pk.kind !== 'corn') continue;
        const d = dist(p.x, p.y, pk.x, pk.y);
        if (d < bd) { bd = d; target = pk; }
      }
    }
  }
  if (!target) target = { x: st.exit.x + 10, y: st.exit.y + st.exit.h / 2 };
  if (a.detour) target = a.detour;
  // Corn decoy: if the target corn is guarded by a patrolling enemy, throw
  // a decoy past the guard (away from the corn) to pull it off, then grab
  // the corn while it investigates (3s). Only when not chased — a decoy
  // never distracts an enemy that is already chasing.
  if (target && target.kind === 'corn' && !g.decoy && p.kernels > 0 && !chasing) {
    let guard = null, gd = Infinity;
    for (const e of g.enemies) {
      if (e.state !== 'patrol') continue;
      const d = dist(e.x, e.y, target.x, target.y);
      if (d < gd) { gd = d; guard = e; }
    }
    const dTarget = dist(p.x, p.y, target.x, target.y);
    if (guard && gd < 230 && dTarget > 150) {
      const dx = guard.x - target.x, dy = guard.y - target.y;
      const len = Math.hypot(dx, dy) || 1;
      input.click = {
        x: clamp(guard.x + (dx / len) * 260, 50, PLAY_W - 50),
        y: clamp(guard.y + (dy / len) * 260, 50, PLAY_H - 50),
      };
    }
  }
  // Dodge incoming blades: strafe perpendicular to the flight path.
  // A knife covers 170px in ~0.33s; walking 70px sideways clears its 19px hit radius.
  let dodgeDest = null;
  for (const pr of g.projectiles) {
    const dxp = p.x - pr.x, dyp = p.y - pr.y;
    const d = Math.hypot(dxp, dyp);
    if (d > 170 || d < 1) continue;
    const sp = Math.hypot(pr.vx, pr.vy) || 1;
    const toward = (dxp * pr.vx + dyp * pr.vy) / (d * sp);
    if (toward < 0.55) continue;
    const px = -pr.vy / sp, py = pr.vx / sp;
    dodgeDest = { x: clamp(p.x + px * 130, 40, PLAY_W - 40), y: clamp(p.y + py * 130, 40, PLAY_H - 40) };
    break;
  }
  // Follow a BFS grid path to the target (walls block the beeline).
  const key = `${g.stageIdx}:${Math.round(target.x)},${Math.round(target.y)}`;
  if (!a.path || a.pathKey !== key) {
    a.path = findPath(g, target.x, target.y);
    a.pathKey = key;
    a.pathIdx = 0;
  }
  let dest = target;
  if (dodgeDest) dest = dodgeDest;
  else if (a.path && a.path.length > 0) {
    while (a.pathIdx < a.path.length && dist(p.x, p.y, a.path[a.pathIdx].x, a.path[a.pathIdx].y) < 16) a.pathIdx += 1;
    if (a.pathIdx < a.path.length) dest = a.path[a.pathIdx];
  }
  const dx = dest.x - p.x, dy = dest.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 12) {
    if (dx > 8) input.right = true;
    if (dx < -8) input.left = true;
    if (dy > 8) input.down = true;
    if (dy < -8) input.up = true;
  }
  // Dash whenever chased: 355 outruns every chaser (232/272), and the dog
  // only hears a dash it cannot see — while visible it is already chasing.
  if (chasing && p.stamina > 12) input.dash = true;
  // The dog is faster than a walk: gobble to scare it off when it closes in.
  if (dogClose && g.gobbleCd <= 0) input.gobblePressed = true;
  return input;
}

// Compact snapshot for determinism tests.
export function snapshot(g) {
  return JSON.stringify({
    screen: g.screen, stage: g.stageIdx, score: g.score, lives: g.lives,
    px: Math.round(g.player.x), py: Math.round(g.player.y),
    collected: g.collected, alarm: Math.round(g.alarm),
    enemies: g.enemies.map((e) => [e.kind, e.state, Math.round(e.x), Math.round(e.y)]),
    proj: g.projectiles.length, time: Math.round(g.time * 100) / 100,
  });
}
