// poses.js — deterministic ?shot= poses for screenshots.
// Each pose builds a fresh game from the seed, drives it with scripted input,
// and leaves a readable mid-action frame: cover = chase, never the title.
import { createGame, step, autopilotInput } from './sim.js';
import { dist } from './util.js';

function runSteps(g, n, inputFn) {
  for (let i = 0; i < n; i++) {
    const input = inputFn ? inputFn(g, i) : autopilotInput(g);
    step(g, input);
    if (g.screen === 'escaped' || g.screen === 'caught') break;
  }
  return g;
}

// Stage a chase: turkey near the farmer, farmer already chasing, knife mid-flight.
function stageChase(g) {
  const p = g.player;
  p.hidden = false; p.hideSpot = null;
  const e = g.enemies[0];
  p.x = e.x - 150; p.y = e.y + 40;
  p.dir = 0; p.faceX = 1; p.faceY = 0;
  e.state = 'chase';
  e.lastSeen = { x: p.x, y: p.y };
  e.canSee = true;
  e.dir = Math.atan2(p.y - e.y, p.x - e.x);
  // A knife already flying past the turkey (near-miss drama).
  g.projectiles.push({
    kind: e.kind === 'chef' ? 'cleaver' : 'knife',
    x: p.x - 60, y: p.y - 30, vx: 520, vy: 60, spin: 1.2, minD: 60, life: 2,
  });
  g.alarm = 72;
  g.score = 239;
  g.collected = 3;
  return g;
}

export function poseGame(shot, seed) {
  const g = createGame(seed || 'turkey-shot');
  g.screen = 'play';
  g.message = '';
  g.messageTimer = 0;
  if (shot === 'title') {
    g.screen = 'title';
    return g;
  }
  if (shot === 'play') {
    // Stage 2 (Barn): dog + farmer chase, full HUD visible.
    runSteps(g, 60 * 9, (gg) => autopilotInput(gg));
    // Force into stage 2 if autopilot has not cleared stage 1 yet.
    if (g.stageIdx === 0) {
      g.collected = g.stage.quota;
      g.player.x = g.stage.exit.x + 5;
      g.player.y = g.stage.exit.y + 60;
      // Park the enemies far away for this one step: the farmer's patrol
      // leg runs 112px from the exit and would otherwise catch the turkey
      // mid-step before the exit check runs (the pose is a screenshot
      // setup, not a gameplay test).
      for (const e of g.enemies) { e.x = 100; e.y = 100; e.state = 'patrol'; }
      step(g, autopilotInput(g));
    }
    runSteps(g, 60 * 4, (gg) => autopilotInput(gg));
    stageChase(g);
    // Flee AWAY from the farmer (left), never into him: dashing right used
    // to collide with the farmer, respawn, and reset every enemy to patrol.
    runSteps(g, 20, () => ({ up: false, down: false, left: true, right: false, dash: false, hidePressed: false, gobblePressed: false, click: null, pause: false, restart: false, start: false }));
    // Re-assert the staged chase: the turkey may have broken line of sight
    // during those steps, but the cover frame must show a chase.
    const e0 = g.enemies[0];
    e0.state = 'chase';
    e0.canSee = true;
    e0.lastSeen = { x: g.player.x, y: g.player.y };
    e0.dir = Math.atan2(g.player.y - e0.y, g.player.x - e0.x);
    return g;
  }
  if (shot === 'kitchen') {
    // Stage 3 (Kitchen): chef winding up a cleaver by the glowing oven.
    runSteps(g, 60 * 9, (gg) => autopilotInput(gg));
    while (g.stageIdx < 2 && g.screen === 'play') {
      g.collected = g.stage.quota;
      g.player.x = g.stage.exit.x + 5;
      g.player.y = g.stage.exit.y + 60;
      step(g, autopilotInput(g));
      runSteps(g, 30, (gg) => autopilotInput(gg));
      if (g.time > 200) break;
    }
    const chef = g.enemies.find((e) => e.kind === 'chef');
    const p = g.player;
    p.hidden = false; p.hideSpot = null;
    if (chef) {
      p.x = chef.x - 170; p.y = chef.y + 30;
      chef.state = 'chase';
      chef.lastSeen = { x: p.x, y: p.y };
      chef.canSee = true;
      chef.winding = 0.3;
      chef.windupTarget = { x: p.x, y: p.y };
      chef.dir = Math.atan2(p.y - chef.y, p.x - chef.x);
    }
    // Stand near the oven so the heat ring shows.
    p.heat = 55;
    g.alarm = 58;
    g.score = 512;
    g.collected = 2;
    runSteps(g, 12, () => ({ up: false, down: false, left: false, right: false, dash: false, hidePressed: false, gobblePressed: false, click: null, pause: false, restart: false, start: false }));
    return g;
  }
  if (shot === 'end') {
    // Escaped screen with a real final score.
    g.screen = 'escaped';
    g.score = 1847;
    g.time = 214;
    g.nearMisses = 3;
    return g;
  }
  return g;
}

export { dist };
